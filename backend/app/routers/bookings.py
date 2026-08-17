"""
Bookings router — cancel and list bookings for the current user.

Note on route placement:
  POST /api/v1/events/{event_id}/register is on the EVENTS router (events.py),
  not here, so the URL is clean and RESTful.
  This router handles booking management: cancellation and listing.
"""
import uuid

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.dependencies import CurrentUser
from app.services.booking_service import (
    BookingError,
    booking_service,
)

router = APIRouter()


class CancelRequest(BaseModel):
    reason: str | None = None


@router.delete("/{booking_id}", status_code=status.HTTP_200_OK)
async def cancel_booking(
    booking_id: str,
    body: CancelRequest,
    current_user: CurrentUser,
):
    """
    Cancel a booking.
    User can only cancel their own booking.
    Subject to the event's cancellation deadline.
    """
    try:
        uuid.UUID(booking_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Booking not found")

    try:
        result = await booking_service.cancel_booking(
            booking_id=booking_id,
            user_id=current_user["id"],
            reason=body.reason,
        )
        return result
    except BookingError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)


@router.get("/mine")
async def my_bookings(current_user: CurrentUser):
    """Return all bookings for the current user, ordered by most recent."""
    from app.db.connection import db_pool
    rows = await db_pool.fetch(
        """
        SELECT
            b.id, b.status, b.ticket_number, b.booked_at,
            b.cancelled_at, b.checked_in_at,
            e.id as event_id, e.title, e.slug, e.starts_at, e.ends_at,
            e.location_name, e.cover_image_url,
            t.id as ticket_id, t.qr_payload, t.is_active, t.pdf_url
        FROM public.bookings b
        JOIN public.events e ON e.id = b.event_id
        LEFT JOIN public.tickets t ON t.booking_id = b.id
        WHERE b.user_id = $1
        ORDER BY b.booked_at DESC
        """,
        uuid.UUID(current_user["id"]),
    )
    return [dict(r) for r in rows]
