"""
Core booking service — the heart of the concurrency-safe registration system.

Architecture:
  Layer 1: Rate limiting (Redis sliding window) — in middleware
  Layer 2: Idempotency check (Redis) — prevents duplicate submissions
  Layer 3: Redis DECR advisory seat check — rejects ~95% of losers instantly
  Layer 4: Distributed lock (Redis) — per user+event
  Layer 5: PostgreSQL SERIALIZABLE transaction — authoritative final check

PostgreSQL is the source of truth. Redis is advisory only.
If Redis fails, the system falls back to DB-only mode.
"""
import json
import time
import uuid
from typing import Any

import asyncpg
import structlog

from app.config import settings
from app.db.connection import db_pool
from app.services.cache_service import redis_client
from app.utils.security import generate_ticket_number, generate_qr_payload

log = structlog.get_logger(__name__)


class BookingError(Exception):
    """Base booking error."""
    def __init__(self, message: str, status_code: int = 409):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


class EventFullError(BookingError):
    def __init__(self):
        super().__init__("Event is fully booked", 409)


class AlreadyRegisteredError(BookingError):
    def __init__(self):
        super().__init__("You are already registered for this event", 409)


class RegistrationClosedError(BookingError):
    def __init__(self):
        super().__init__("Registration for this event is closed", 409)


class BookingService:

    async def register(
        self,
        user_id: str,
        event_id: str,
        idempotency_key: str | None = None,
    ) -> dict:
        """
        Main booking entry point — multi-layer concurrency-safe registration.
        Returns the created booking + ticket data.
        """
        log.info("Booking attempt", user_id=user_id, event_id=event_id)

        # ── Layer 2: Idempotency ──────────────────────────────────────────────
        if idempotency_key:
            idem_cache_key = f"booking:{user_id}:{event_id}:{idempotency_key}"
            cached = await self._get_idempotency_cache(idem_cache_key)
            if cached and cached != "processing":
                log.info("Idempotent response", key=idempotency_key)
                return json.loads(cached)
            await redis_client.set_idempotency(
                idem_cache_key, "processing", settings.BOOKING_IDEMPOTENCY_TTL_SECONDS
            )

        try:
            result = await self._execute_booking(user_id, event_id)
        except BookingError:
            # Clear idempotency on failure so user can retry
            if idempotency_key:
                await redis_client.client.delete(f"idempotency:{idem_cache_key}")
            raise

        # Cache successful result for idempotency
        if idempotency_key:
            await redis_client.set_idempotency(
                idem_cache_key,
                json.dumps(result),
                settings.BOOKING_IDEMPOTENCY_TTL_SECONDS,
            )

        return result

    async def _execute_booking(self, user_id: str, event_id: str) -> dict:
        """Inner booking logic with Redis advisory checks and DB transaction."""
        redis_available = True

        # ── Layer 3: Redis advisory seat check ────────────────────────────────
        try:
            remaining = await redis_client.decrement_seat(event_id)
            if remaining < 0:
                await redis_client.increment_seat(event_id)  # rollback
                raise EventFullError()
        except (ConnectionError, TimeoutError) as e:
            log.warning("Redis unavailable — falling back to DB-only booking", error=str(e))
            redis_available = False

        # ── Layer 4: Distributed lock ─────────────────────────────────────────
        lock_key = f"booking:{user_id}:{event_id}"
        lock_acquired = False
        if redis_available:
            try:
                lock_acquired = await redis_client.acquire_lock(
                    lock_key, settings.BOOKING_LOCK_TTL_SECONDS
                )
                if not lock_acquired:
                    if redis_available:
                        await redis_client.increment_seat(event_id)  # rollback seat
                    raise BookingError("Another booking request is in progress. Please wait.", 429)
            except (ConnectionError, TimeoutError):
                redis_available = False

        try:
            # ── Layer 5: PostgreSQL authoritative transaction ──────────────────
            result = await self._postgres_booking_transaction(user_id, event_id)

        except BookingError:
            # Rollback Redis seat count on DB failure
            if redis_available:
                await redis_client.increment_seat(event_id)
            raise
        finally:
            if lock_acquired:
                try:
                    await redis_client.release_lock(lock_key)
                except Exception:
                    pass  # Lock will expire via TTL

        return result

    async def _postgres_booking_transaction(self, user_id: str, event_id: str) -> dict:
        """
        The authoritative booking transaction.
        Uses SERIALIZABLE isolation with row-level locking.
        """
        async with db_pool.acquire() as conn:
            async with conn.transaction(isolation="serializable"):
                # Lock the event row to prevent concurrent capacity changes
                event = await conn.fetchrow(
                    """
                    SELECT id, title, capacity, registered_count,
                           status, registration_opens_at, registration_closes_at,
                           starts_at, ends_at
                    FROM public.events
                    WHERE id = $1
                    FOR UPDATE
                    """,
                    uuid.UUID(event_id),
                )

                if not event:
                    raise BookingError("Event not found", 404)

                # Verify registration is open
                now = time.time()
                if event["status"] not in ("published", "registration_open"):
                    raise RegistrationClosedError()

                # DB-level capacity check (authoritative safety net)
                if event["registered_count"] >= event["capacity"]:
                    raise EventFullError()

                # Check for duplicate booking
                existing = await conn.fetchval(
                    """
                    SELECT id FROM public.bookings
                    WHERE user_id = $1 AND event_id = $2
                    AND status NOT IN ('cancelled', 'expired')
                    """,
                    uuid.UUID(user_id),
                    uuid.UUID(event_id),
                )
                if existing:
                    raise AlreadyRegisteredError()

                # Get next sequence number for ticket number
                seq = await conn.fetchval("SELECT nextval('ticket_number_seq')")
                ticket_number = generate_ticket_number(seq)

                # Create booking
                booking_id = uuid.uuid4()
                booking = await conn.fetchrow(
                    """
                    INSERT INTO public.bookings
                        (id, user_id, event_id, status, ticket_number, booked_at)
                    VALUES ($1, $2, $3, 'confirmed', $4, now())
                    RETURNING *
                    """,
                    booking_id,
                    uuid.UUID(user_id),
                    uuid.UUID(event_id),
                    ticket_number,
                )

                # Atomically increment registered count
                await conn.execute(
                    """
                    UPDATE public.events
                    SET registered_count = registered_count + 1
                    WHERE id = $1 AND registered_count < capacity
                    """,
                    uuid.UUID(event_id),
                )

                # Create ticket with signed QR payload
                ticket_id = uuid.uuid4()
                # Event ends_at + 1 day as QR expiry
                qr_expires = int(event["ends_at"].timestamp()) + 86400

                qr_payload = generate_qr_payload(
                    ticket_id=str(ticket_id),
                    booking_id=str(booking_id),
                    event_id=event_id,
                    user_id=user_id,
                    issued_at=int(time.time()),
                    expires_at=qr_expires,
                )

                ticket = await conn.fetchrow(
                    """
                    INSERT INTO public.tickets
                        (id, booking_id, qr_payload, qr_secret_ver, issued_at, expires_at)
                    VALUES ($1, $2, $3, $4, now(), to_timestamp($5))
                    RETURNING *
                    """,
                    ticket_id,
                    booking_id,
                    qr_payload,
                    settings.QR_SECRET_VERSION,
                    qr_expires,
                )

                log.info(
                    "Booking created",
                    booking_id=str(booking_id),
                    user_id=user_id,
                    event_id=event_id,
                    ticket_number=ticket_number,
                )

                return {
                    "booking": dict(booking),
                    "ticket": dict(ticket),
                    "event": {
                        "id": event_id,
                        "title": event["title"],
                        "starts_at": event["starts_at"].isoformat(),
                    },
                }

    async def cancel_booking(
        self, booking_id: str, user_id: str, reason: str | None = None, admin_id: str | None = None
    ) -> dict:
        """
        Cancel a booking.
        - User can cancel their own booking (within deadline)
        - Admin can cancel any booking
        """
        async with db_pool.acquire() as conn:
            async with conn.transaction(isolation="read_committed"):
                booking = await conn.fetchrow(
                    """
                    SELECT b.*, e.cancellation_deadline, e.starts_at, e.capacity
                    FROM public.bookings b
                    JOIN public.events e ON e.id = b.event_id
                    WHERE b.id = $1
                    FOR UPDATE OF b
                    """,
                    uuid.UUID(booking_id),
                )

                if not booking:
                    raise BookingError("Booking not found", 404)

                # IDOR check: ensure user owns this booking (unless admin)
                if not admin_id and str(booking["user_id"]) != user_id:
                    raise BookingError("Access denied", 403)

                if booking["status"] == "checked_in":
                    raise BookingError("Cannot cancel a checked-in ticket", 409)

                if booking["status"] in ("cancelled", "expired"):
                    raise BookingError("Booking is already cancelled", 409)

                # Check cancellation deadline (user-initiated only)
                if not admin_id:
                    import datetime
                    deadline = booking["starts_at"] - booking["cancellation_deadline"]
                    if datetime.datetime.now(tz=datetime.timezone.utc) > deadline:
                        raise BookingError(
                            "Cancellation deadline has passed",
                            409,
                        )

                cancelled_by = admin_id or user_id

                # Update booking
                await conn.execute(
                    """
                    UPDATE public.bookings
                    SET status = 'cancelled',
                        cancelled_at = now(),
                        cancel_reason = $2,
                        cancelled_by = $3
                    WHERE id = $1
                    """,
                    uuid.UUID(booking_id),
                    reason,
                    uuid.UUID(cancelled_by),
                )

                # Deactivate ticket
                await conn.execute(
                    """
                    UPDATE public.tickets
                    SET is_active = false
                    WHERE booking_id = $1
                    """,
                    uuid.UUID(booking_id),
                )

                # Restore seat count
                await conn.execute(
                    """
                    UPDATE public.events
                    SET registered_count = GREATEST(registered_count - 1, 0)
                    WHERE id = $1
                    """,
                    booking["event_id"],
                )

        # Restore Redis seat counter
        try:
            await redis_client.increment_seat(str(booking["event_id"]))
        except Exception:
            pass  # Redis failure is non-critical; reconciliation job handles it

        # Trigger waitlist promotion in background
        # (enqueue via ARQ — not inline to keep this path fast)
        log.info("Booking cancelled", booking_id=booking_id)

        return {"status": "cancelled", "booking_id": booking_id}

    async def scan_ticket(self, qr_string: str, admin_id: str, event_id: str) -> dict:
        """
        Scan and verify a QR ticket.
        Atomically marks as checked_in. Prevents replay.
        """
        from app.utils.security import verify_qr_payload

        # Verify HMAC signature
        try:
            payload = verify_qr_payload(qr_string)
        except ValueError as e:
            return {"success": False, "reason": "invalid_qr", "message": str(e)}

        ticket_id = payload.get("tid")
        payload_event_id = payload.get("eid")

        # Verify event matches
        if payload_event_id != event_id:
            return {"success": False, "reason": "wrong_event", "message": "Ticket is for a different event"}

        # Acquire scan lock to prevent simultaneous dual-scan
        lock_acquired = False
        try:
            lock_acquired = await redis_client.acquire_scan_lock(ticket_id)
            if not lock_acquired:
                return {"success": False, "reason": "concurrent_scan", "message": "Ticket is being processed"}
        except Exception:
            pass  # Redis unavailable — proceed with DB-only (slightly less protection)

        try:
            return await self._atomic_checkin(ticket_id, event_id, admin_id, payload)
        finally:
            if lock_acquired:
                try:
                    await redis_client.release_scan_lock(ticket_id)
                except Exception:
                    pass

    async def _atomic_checkin(
        self, ticket_id: str, event_id: str, admin_id: str, payload: dict
    ) -> dict:
        """Atomic check-in via single UPDATE with WHERE conditions."""
        booking_id = payload.get("bid")

        result = await db_pool.fetchrow(
            """
            UPDATE public.bookings b
            SET status = 'checked_in',
                checked_in_at = now(),
                check_in_by = $4
            FROM public.tickets t
            WHERE b.id = t.booking_id
              AND t.id = $1
              AND b.event_id = $2
              AND b.status = 'confirmed'
              AND t.is_active = true
            RETURNING b.id, b.status, b.ticket_number,
                      b.user_id,
                      (SELECT full_name FROM public.profiles WHERE id = b.user_id) as full_name
            """,
            uuid.UUID(ticket_id),
            uuid.UUID(event_id),
            uuid.UUID(booking_id),
            uuid.UUID(admin_id),
        )

        if result:
            log.info("Check-in success", ticket_id=ticket_id, admin_id=admin_id)
            return {
                "success": True,
                "ticket_number": result["ticket_number"],
                "attendee_name": result["full_name"],
                "checked_in_at": time.time(),
            }

        # Determine failure reason
        booking = await db_pool.fetchrow(
            "SELECT status FROM public.bookings WHERE id = $1",
            uuid.UUID(booking_id),
        )

        if not booking:
            return {"success": False, "reason": "not_found", "message": "Ticket not found"}

        status = booking["status"]
        if status == "checked_in":
            return {"success": False, "reason": "already_checked_in", "message": "Already admitted"}
        if status == "cancelled":
            return {"success": False, "reason": "cancelled", "message": "Ticket has been cancelled"}

        return {"success": False, "reason": "invalid", "message": "Ticket is not valid"}

    async def _get_idempotency_cache(self, key: str) -> str | None:
        try:
            return await redis_client.get_idempotency(key)
        except Exception:
            return None


booking_service = BookingService()
