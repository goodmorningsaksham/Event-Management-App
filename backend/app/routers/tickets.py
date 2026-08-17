"""
Tickets router — secure user ticket retrieval.
Enforces IDOR ownership verification: users can only retrieve tickets they own.
Admins can view any ticket.
"""
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.db.connection import db_pool
from app.dependencies import CurrentUser

router = APIRouter()


@router.get("/mine", summary="Get all tickets for current user")
async def get_my_tickets(current_user: CurrentUser):
    """List all active and past tickets for the authenticated user."""
    rows = await db_pool.fetch(
        """
        SELECT
            t.id AS ticket_id,
            t.qr_payload,
            t.qr_secret_ver,
            t.issued_at,
            t.is_active,
            t.pdf_url,
            b.id AS booking_id,
            b.ticket_number,
            b.status AS booking_status,
            b.booked_at,
            b.checked_in_at,
            e.id AS event_id,
            e.title AS event_title,
            e.slug AS event_slug,
            e.category AS event_category,
            e.starts_at,
            e.ends_at,
            e.location_name,
            e.location_address,
            p.full_name AS holder_name,
            p.student_id AS holder_id,
            p.email AS holder_email
        FROM public.tickets t
        JOIN public.bookings b ON b.id = t.booking_id
        JOIN public.events e ON e.id = b.event_id
        JOIN public.profiles p ON p.id = b.user_id
        WHERE b.user_id = $1
        ORDER BY e.starts_at DESC
        """,
        uuid.UUID(current_user["id"]),
    )
    return [dict(r) for r in rows]


@router.get("/{ticket_identifier}", summary="Get ticket by ticket number or ticket ID")
async def get_ticket(ticket_identifier: str, current_user: CurrentUser):
    """
    Retrieve single ticket details.
    Enforces IDOR ownership: only the ticket holder or an admin can access it.
    """
    user_id = uuid.UUID(current_user["id"])
    is_admin = current_user["role"] in ("admin", "super_admin")

    # Try matching either by ticket_number (e.g. AST-2026-01042) or by UUID
    try:
        ticket_uuid = uuid.UUID(ticket_identifier)
        where_clause = "t.id = $1"
        param = ticket_uuid
    except ValueError:
        where_clause = "b.ticket_number = $1"
        param = ticket_identifier

    row = await db_pool.fetchrow(
        f"""
        SELECT
            t.id AS ticket_id,
            t.qr_payload,
            t.qr_secret_ver,
            t.issued_at,
            t.is_active,
            t.pdf_url,
            b.id AS booking_id,
            b.ticket_number,
            b.status AS booking_status,
            b.booked_at,
            b.checked_in_at,
            b.user_id AS owner_id,
            e.id AS event_id,
            e.title AS event_title,
            e.slug AS event_slug,
            e.category AS event_category,
            e.starts_at,
            e.ends_at,
            e.location_name,
            e.location_address,
            p.full_name AS holder_name,
            p.student_id AS holder_id,
            p.email AS holder_email
        FROM public.tickets t
        JOIN public.bookings b ON b.id = t.booking_id
        JOIN public.events e ON e.id = b.event_id
        JOIN public.profiles p ON p.id = b.user_id
        WHERE {where_clause}
        """,
        param,
    )

    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")

    # Server-side IDOR check
    if not is_admin and row["owner_id"] != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied: You do not own this ticket")

    return dict(row)
