"""
Admin bookings router — ticket management, QR scanning, check-in.
All endpoints require admin or super_admin role.
"""
import uuid

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel

from app.dependencies import AdminUser
from app.db.connection import db_pool
from app.services.booking_service import BookingError, booking_service

router = APIRouter()


class ScanRequest(BaseModel):
    qr_string: str
    event_id: str


class CancelTicketRequest(BaseModel):
    reason: str | None = None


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
        uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Booking not found")

    try:
        result = await booking_service.cancel_booking(
            booking_id=booking_id,
            user_id=admin["id"],
            reason=body.reason,
            admin_id=admin["id"],  # Signals admin-initiated cancellation
        )
        return result
    except BookingError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)


@router.post("/{booking_id}/checkin", summary="Manual check-in by ticket number or QR")
async def manual_checkin(booking_id: str, admin: AdminUser):
    """Manual check-in without scanning — for accessibility or technical issues."""
    result = await db_pool.fetchrow(
        """
        UPDATE public.bookings
        SET status = 'checked_in', checked_in_at = now(), check_in_by = $2
        WHERE id = $1 AND status = 'confirmed'
        RETURNING id, ticket_number, user_id
        """,
        uuid.UUID(booking_id),
        uuid.UUID(admin["id"]),
    )
    if not result:
        raise HTTPException(status_code=409, detail="Booking not found or already checked in")
    return {"success": True, "ticket_number": result["ticket_number"]}
