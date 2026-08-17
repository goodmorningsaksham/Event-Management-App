"""
Bookings router — register and cancel bookings.
The actual concurrency logic lives in BookingService.
"""
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel

from app.dependencies import CurrentUser, IdempotencyKey
from app.services.booking_service import (
    AlreadyRegisteredError,
    BookingError,
    EventFullError,
    RegistrationClosedError,
    booking_service,
)

router = APIRouter()


class RegisterRequest(BaseModel):
    # Idempotency key can also be in body (alternative to header)
    idempotency_key: str | None = None


class CancelRequest(BaseModel):
    reason: str | None = None


@router.post("/events/{event_id}/register", status_code=status.HTTP_201_CREATED)
async def register_for_event(
    event_id: str,
    body: RegisterRequest,
    current_user: CurrentUser,
    idem_key: IdempotencyKey,
):
    """
    Register authenticated user for an event.

    Security:
    - Requires authentication (college-verified email)
    - Rate limited per user and per IP (middleware)
    - Idempotent — same key returns same response
    - Oversell prevented via Redis + PostgreSQL transaction
    """
    try:
        uuid.UUID(event_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Event not found")

    # Prefer header key over body key
    key = idem_key or body.idempotency_key

    try:
        result = await booking_service.register(
            user_id=current_user["id"],
            event_id=event_id,
            idempotency_key=key,
        )
        return result

    except EventFullError as e:
        raise HTTPException(status_code=409, detail=e.message)
    except AlreadyRegisteredError as e:
        raise HTTPException(status_code=409, detail=e.message)
    except RegistrationClosedError as e:
        raise HTTPException(status_code=409, detail=e.message)
    except BookingError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)


@router.delete("/bookings/{booking_id}", status_code=status.HTTP_200_OK)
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


@router.get("/bookings/mine")
async def my_bookings(current_user: CurrentUser):
    """Return all bookings for the current user."""
    from app.db.connection import db_pool
    rows = await db_pool.fetch(
        """
        SELECT b.id, b.status, b.ticket_number, b.booked_at, b.cancelled_at,
               b.checked_in_at,
               e.id as event_id, e.title, e.slug, e.starts_at, e.ends_at,
               e.location_name, e.cover_image_url,
               t.id as ticket_id, t.qr_payload, t.is_active
        FROM public.bookings b
        JOIN public.events e ON e.id = b.event_id
        LEFT JOIN public.tickets t ON t.booking_id = b.id
        WHERE b.user_id = $1
        ORDER BY b.booked_at DESC
        """,
        uuid.UUID(current_user["id"]),
    )
    return [dict(r) for r in rows]
