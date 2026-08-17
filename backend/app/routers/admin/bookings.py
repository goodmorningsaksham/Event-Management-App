"""
Admin bookings router — ticket management, QR scanning, check-in, and ticket reissuance.
All endpoints require verified admin or super_admin role.
"""
import time
import uuid

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel

from app.config import settings
from app.db.connection import db_pool
from app.dependencies import AdminUser
from app.services.booking_service import BookingError, booking_service
from app.utils.security import generate_qr_payload

router = APIRouter()


class ScanRequest(BaseModel):
    qr_string: str
    event_id: str


class CancelTicketRequest(BaseModel):
    reason: str | None = None


class ReissueTicketRequest(BaseModel):
    reason: str = "Ticket reissued by observatory staff"


@router.post("/scan", summary="Scan QR ticket for check-in")
async def scan_ticket(body: ScanRequest, admin: AdminUser):
    """
    Scan a QR code and atomically check in the ticket.
    - Verifies HMAC signature
    - Verifies event match
    - Atomically marks as checked_in
    - Prevents replay attacks
    """
    result = await booking_service.scan_ticket(
        qr_string=body.qr_string,
        admin_id=admin["id"],
        event_id=body.event_id,
    )
    return result


@router.get("/events/{event_id}/bookings", summary="List all bookings for an event")
async def list_event_bookings(
    event_id: str,
    admin: AdminUser,
    status: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
):
    """Get paginated, filterable attendee list for an event."""
    try:
        uuid.UUID(event_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Event not found")

    offset = (page - 1) * page_size
    params = [uuid.UUID(event_id)]
    where_clauses = ["b.event_id = $1"]

    if status:
        params.append(status)
        where_clauses.append(f"b.status = ${len(params)}")

    if search:
        params.append(f"%{search}%")
        where_clauses.append(
            f"(p.full_name ILIKE ${len(params)} OR p.email ILIKE ${len(params)} OR b.ticket_number ILIKE ${len(params)})"
        )

    where_sql = " AND ".join(where_clauses)

    rows = await db_pool.fetch(
        f"""
        SELECT b.id, b.status, b.ticket_number, b.booked_at, b.cancelled_at,
               b.checked_in_at,
               p.id as user_id, p.full_name, p.email, p.student_id, p.department
        FROM public.bookings b
        JOIN public.profiles p ON p.id = b.user_id
        WHERE {where_sql}
        ORDER BY b.booked_at ASC
        LIMIT ${len(params)+1} OFFSET ${len(params)+2}
        """,
        *params, page_size, offset,
    )

    total = await db_pool.fetchval(
        f"SELECT COUNT(*) FROM public.bookings b JOIN public.profiles p ON p.id = b.user_id WHERE {where_sql}",
        *params,
    )

    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": (total + page_size - 1) // page_size,
    }


@router.patch("/{booking_id}/cancel", summary="Admin cancel a ticket")
async def admin_cancel_booking(booking_id: str, body: CancelTicketRequest, admin: AdminUser):
    """Admin can cancel any booking regardless of cancellation deadline."""
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Booking not found")

    try:
        result = await booking_service.cancel_booking(
            booking_id=booking_id,
            user_id=admin["id"],
            reason=body.reason,
            admin_id=admin["id"],
        )
        # Log audit
        await db_pool.execute(
            """
            INSERT INTO public.audit_log (actor_id, action, resource, resource_id, new_data)
            VALUES ($1, 'ticket.cancelled', 'booking', $2, $3::jsonb)
            """,
            uuid.UUID(admin["id"]), booking_id, f'{{"reason": "{body.reason}"}}',
        )
        return result
    except BookingError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)


@router.post("/{booking_id}/reissue", summary="Reissue a fresh ticket & invalidate old QR")
async def reissue_ticket(booking_id: str, body: ReissueTicketRequest, admin: AdminUser):
    """
    Reissues a ticket for an active booking:
    1. Sets the existing ticket's is_active = false (old QR immediately rejected).
    2. Generates a fresh unique ticket UUID and new HMAC-SHA256 signed QR.
    3. Preserves audit trail linking the reissued ticket.
    """
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Booking not found")

    admin_id = uuid.UUID(admin["id"])

    async with db_pool.acquire() as conn:
        async with conn.transaction():
            booking = await conn.fetchrow(
                """
                SELECT b.id, b.user_id, b.event_id, b.status, b.ticket_number, e.ends_at
                FROM public.bookings b
                JOIN public.events e ON e.id = b.event_id
                WHERE b.id = $1
                FOR UPDATE OF b
                """,
                b_uuid,
            )

            if not booking:
                raise HTTPException(status_code=404, detail="Booking not found")

            if booking["status"] in ("cancelled", "expired"):
                raise HTTPException(status_code=409, detail="Cannot reissue a cancelled or expired booking")

            # 1. Invalidate current active ticket
            old_ticket = await conn.fetchrow(
                """
                UPDATE public.tickets
                SET is_active = false
                WHERE booking_id = $1 AND is_active = true
                RETURNING id
                """,
                b_uuid,
            )

            # 2. Generate new ticket with new HMAC QR
            new_ticket_id = uuid.uuid4()
            qr_expires = int(booking["ends_at"].timestamp()) + 86400

            new_qr_payload = generate_qr_payload(
                ticket_id=str(new_ticket_id),
                booking_id=str(b_uuid),
                event_id=str(booking["event_id"]),
                user_id=str(booking["user_id"]),
                issued_at=int(time.time()),
                expires_at=qr_expires,
            )

            new_ticket = await conn.fetchrow(
                """
                INSERT INTO public.tickets
                    (id, booking_id, qr_payload, qr_secret_ver, issued_at, expires_at, is_active)
                VALUES ($1, $2, $3, $4, now(), to_timestamp($5), true)
                RETURNING *
                """,
                new_ticket_id, b_uuid, new_qr_payload, settings.QR_SECRET_VERSION, qr_expires,
            )

            # 3. Log audit event
            await conn.execute(
                """
                INSERT INTO public.audit_log (actor_id, action, resource, resource_id, old_data, new_data)
                VALUES ($1, 'ticket.reissued', 'ticket', $2, $3::jsonb, $4::jsonb)
                """,
                admin_id, str(new_ticket_id),
                f'{{"old_ticket_id": "{old_ticket["id"] if old_ticket else None}"}}',
                f'{{"reason": "{body.reason}", "booking_id": "{booking_id}"}}',
            )

    return {
        "success": True,
        "booking_id": booking_id,
        "new_ticket_id": str(new_ticket_id),
        "ticket_number": booking["ticket_number"],
        "qr_payload": new_qr_payload,
    }


@router.post("/{booking_id}/checkin", summary="Manual check-in by booking ID")
async def manual_checkin(booking_id: str, admin: AdminUser):
    """Manual check-in — executed with the same atomic constraint as QR checkin."""
    try:
        b_uuid = uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Booking not found")

    admin_id = uuid.UUID(admin["id"])

    result = await db_pool.fetchrow(
        """
        UPDATE public.bookings
        SET status = 'checked_in', checked_in_at = now(), check_in_by = $2
        WHERE id = $1 AND status = 'confirmed'
        RETURNING id, ticket_number, user_id, (SELECT full_name FROM public.profiles WHERE id = bookings.user_id) AS full_name
        """,
        b_uuid, admin_id,
    )

    if not result:
        # Check why it failed
        current = await db_pool.fetchrow("SELECT status FROM public.bookings WHERE id = $1", b_uuid)
        if not current:
            raise HTTPException(status_code=404, detail="Booking not found")
        if current["status"] == "checked_in":
            raise HTTPException(status_code=409, detail="Attendee is already checked in")
        raise HTTPException(status_code=409, detail=f"Booking is in '{current['status']}' state and cannot be checked in")

    # Audit manual checkin
    await db_pool.execute(
        """
        INSERT INTO public.audit_log (actor_id, action, resource, resource_id, new_data)
        VALUES ($1, 'ticket.manual_checkin', 'booking', $2, $3::jsonb)
        """,
        admin_id, str(b_uuid), f'{{"ticket_number": "{result["ticket_number"]}"}}',
    )

    return {
        "success": True,
        "ticket_number": result["ticket_number"],
        "attendee_name": result["full_name"],
    }
