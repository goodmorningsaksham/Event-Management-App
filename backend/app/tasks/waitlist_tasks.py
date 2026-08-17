"""
Automated FIFO Waitlist Promotion Engine
Promotes the earliest waitlisted member to confirmed when a seat becomes available.
Enforces:
- FIFO queue ordering (ORDER BY created_at ASC FOR UPDATE SKIP LOCKED)
- registered_count <= capacity invariant
- Atomic ticket generation with signed HMAC QR
"""
import time
import uuid
import structlog
from app.config import settings
from app.db.connection import db_pool
from app.utils.security import generate_qr_payload, generate_ticket_number

logger = structlog.get_logger(__name__)


async def promote_next_waitlisted_user(event_id: str | uuid.UUID) -> dict | None:
    """
    Checks if an event has available capacity and promotes the next eligible waitlisted attendee.
    Returns details of promoted booking, or None if no waitlisted users exist or event is full.
    """
    e_uuid = uuid.UUID(str(event_id))

    async with db_pool.acquire() as conn:
        async with conn.transaction():
            # 1. Lock event and check capacity
            event = await conn.fetchrow(
                """
                SELECT id, title, capacity, registered_count, ends_at
                FROM public.events
                WHERE id = $1
                FOR UPDATE
                """,
                e_uuid,
            )

            if not event:
                logger.warning("waitlist_promote.event_not_found", event_id=str(e_uuid))
                return None

            if event["registered_count"] >= event["capacity"]:
                logger.info("waitlist_promote.event_still_full", event_id=str(e_uuid))
                return None

            # 2. Select next waitlisted attendee (FIFO)
            waitlisted_entry = await conn.fetchrow(
                """
                SELECT id, user_id, event_id, created_at
                FROM public.waitlist
                WHERE event_id = $1 AND status = 'waitlisted'
                ORDER BY created_at ASC
                LIMIT 1
                FOR UPDATE SKIP LOCKED
                """,
                e_uuid,
            )

            if not waitlisted_entry:
                logger.info("waitlist_promote.no_waitlisted_users", event_id=str(e_uuid))
                return None

            # 3. Create confirmed booking for the waitlisted user
            booking_id = uuid.uuid4()
            user_id = waitlisted_entry["user_id"]

            ticket_number = await conn.fetchval(
                "SELECT public.generate_ticket_number($1)", e_uuid
            ) or generate_ticket_number("AST")

            booking = await conn.fetchrow(
                """
                INSERT INTO public.bookings
                    (id, user_id, event_id, status, ticket_number, booked_at)
                VALUES ($1, $2, $3, 'confirmed', $4, now())
                RETURNING *
                """,
                booking_id, user_id, e_uuid, ticket_number,
            )

            # 4. Generate active ticket with HMAC QR
            ticket_id = uuid.uuid4()
            qr_expires = int(event["ends_at"].timestamp()) + 86400

            qr_payload = generate_qr_payload(
                ticket_id=str(ticket_id),
                booking_id=str(booking_id),
                event_id=str(e_uuid),
                user_id=str(user_id),
                issued_at=int(time.time()),
                expires_at=qr_expires,
            )

            await conn.execute(
                """
                INSERT INTO public.tickets
                    (id, booking_id, qr_payload, qr_secret_ver, issued_at, expires_at, is_active)
                VALUES ($1, $2, $3, $4, now(), to_timestamp($5), true)
                """,
                ticket_id, booking_id, qr_payload, settings.QR_SECRET_VERSION, qr_expires,
            )

            # 5. Update waitlist entry to promoted
            await conn.execute(
                """
                UPDATE public.waitlist
                SET status = 'promoted', promoted_at = now()
                WHERE id = $1
                """,
                waitlisted_entry["id"],
            )

            # 6. Increment registered count and decrement waitlist count
            await conn.execute(
                """
                UPDATE public.events
                SET registered_count = registered_count + 1,
                    waitlist_count = GREATEST(waitlist_count - 1, 0),
                    updated_at = now()
                WHERE id = $1
                """,
                e_uuid,
            )

            # 7. Audit log
            await conn.execute(
                """
                INSERT INTO public.audit_log (actor_id, action, resource, resource_id, new_data)
                VALUES ($1, 'waitlist.promoted', 'booking', $2, $3::jsonb)
                """,
                user_id, str(booking_id),
                f'{{"event_id": "{e_uuid}", "ticket_number": "{ticket_number}", "waitlist_id": "{waitlisted_entry["id"]}"}}',
            )

            logger.info(
                "waitlist_promote.success",
                event_id=str(e_uuid),
                user_id=str(user_id),
                booking_id=str(booking_id),
                ticket_number=ticket_number,
            )

            return {
                "booking_id": str(booking_id),
                "user_id": str(user_id),
                "event_id": str(e_uuid),
                "ticket_number": ticket_number,
                "status": "promoted_and_confirmed",
            }
