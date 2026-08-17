"""
Admin Events router — creation, updates, capacity management, status transitions, and CSV exports.
All endpoints require verified admin or super_admin role.
"""
import csv
import datetime
import io
import uuid
from typing import List

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from slugify import slugify

from app.db.connection import db_pool
from app.dependencies import AdminUser

router = APIRouter()


class CreateEventRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    short_description: str | None = Field(None, max_length=300)
    description: str | None = None
    category: str = "observation"
    location_name: str = Field(..., min_length=2, max_length=200)
    location_address: str | None = None
    starts_at: datetime.datetime
    ends_at: datetime.datetime
    registration_opens_at: datetime.datetime
    registration_closes_at: datetime.datetime
    capacity: int = Field(..., gt=0)
    waitlist_enabled: bool = True
    is_featured: bool = False
    cover_image_url: str | None = None
    tags: List[str] = []


class UpdateEventRequest(BaseModel):
    title: str | None = None
    short_description: str | None = None
    description: str | None = None
    category: str | None = None
    location_name: str | None = None
    location_address: str | None = None
    starts_at: datetime.datetime | None = None
    ends_at: datetime.datetime | None = None
    registration_opens_at: datetime.datetime | None = None
    registration_closes_at: datetime.datetime | None = None
    capacity: int | None = Field(None, gt=0)
    waitlist_enabled: bool | None = None
    is_featured: bool | None = None
    cover_image_url: str | None = None
    tags: List[str] | None = None


class CancelEventRequest(BaseModel):
    reason: str = Field(..., min_length=5, max_length=500)


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create new event")
async def create_event(body: CreateEventRequest, admin: AdminUser):
    """Create new event in draft status."""
    if body.ends_at <= body.starts_at:
        raise HTTPException(status_code=422, detail="Event end time must be after start time")
    if body.registration_closes_at <= body.registration_opens_at:
        raise HTTPException(status_code=422, detail="Registration close time must be after open time")

    base_slug = slugify(body.title)
    unique_slug = f"{base_slug}-{uuid.uuid4().hex[:6]}"

    event_id = uuid.uuid4()
    admin_id = uuid.UUID(admin["id"])

    row = await db_pool.fetchrow(
        """
        INSERT INTO public.events (
            id, title, slug, short_description, description, category, tags, status,
            location_name, location_address, starts_at, ends_at,
            registration_opens_at, registration_closes_at, capacity, registered_count,
            waitlist_enabled, is_featured, cover_image_url, created_by
        ) VALUES (
            $1, $2, $3, $4, $5, $6::event_category, $7, 'draft',
            $8, $9, $10, $11, $12, $13, $14, 0, $15, $16, $17, $18
        )
        RETURNING *
        """,
        event_id, body.title, unique_slug, body.short_description, body.description,
        body.category, body.tags, body.location_name, body.location_address,
        body.starts_at, body.ends_at, body.registration_opens_at, body.registration_closes_at,
        body.capacity, body.waitlist_enabled, body.is_featured, body.cover_image_url, admin_id,
    )

    # Log audit
    await db_pool.execute(
        """
        INSERT INTO public.audit_log (actor_id, action, resource, resource_id, new_data)
        VALUES ($1, 'event.created', 'event', $2, $3::jsonb)
        """,
        admin_id, str(event_id), f'{{"title": "{body.title}", "capacity": {body.capacity}}}',
    )

    return dict(row)


@router.get("", summary="List all events for admin")
async def list_admin_events(
    admin: AdminUser,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: str | None = Query(None),
):
    """List all events including drafts and cancelled sessions."""
    offset = (page - 1) * page_size
    params = []
    where_clauses = []

    if status:
        params.append(status)
        where_clauses.append(f"status = ${len(params)}")

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    rows = await db_pool.fetch(
        f"""
        SELECT id, title, slug, category, status, starts_at, ends_at,
               capacity, registered_count, waitlist_count, is_featured, created_at
        FROM public.events
        {where_sql}
        ORDER BY created_at DESC
        LIMIT ${len(params)+1} OFFSET ${len(params)+2}
        """,
        *params, page_size, offset,
    )

    total = await db_pool.fetchval(
        f"SELECT COUNT(*) FROM public.events {where_sql}", *params
    )

    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.patch("/{event_id}", summary="Edit event details & capacity")
async def update_event(event_id: str, body: UpdateEventRequest, admin: AdminUser):
    """
    Update event metadata.
    Capacity Guard: Strictly rejects reducing capacity below active registered_count
    to prevent registered_count > capacity corruption.
    """
    try:
        e_uuid = uuid.UUID(event_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Event not found")

    current = await db_pool.fetchrow("SELECT * FROM public.events WHERE id = $1", e_uuid)
    if not current:
        raise HTTPException(status_code=404, detail="Event not found")

    # ── Safe Capacity Reduction Rule ──────────────────────────────────────────
    if body.capacity is not None:
        if body.capacity < current["registered_count"]:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Cannot decrease capacity to {body.capacity} below current active registrations ({current['registered_count']}). "
                       f"Please cancel or reassign existing bookings first.",
            )

    updates = []
    params = []

    field_map = [
        ("title", body.title),
        ("short_description", body.short_description),
        ("description", body.description),
        ("location_name", body.location_name),
        ("location_address", body.location_address),
        ("starts_at", body.starts_at),
        ("ends_at", body.ends_at),
        ("registration_opens_at", body.registration_opens_at),
        ("registration_closes_at", body.registration_closes_at),
        ("capacity", body.capacity),
        ("waitlist_enabled", body.waitlist_enabled),
        ("is_featured", body.is_featured),
        ("cover_image_url", body.cover_image_url),
        ("tags", body.tags),
    ]

    for col, val in field_map:
        if val is not None:
            params.append(val)
            updates.append(f"{col} = ${len(params)}")

    if not updates:
        return dict(current)

    params.append(e_uuid)
    query = f"""
        UPDATE public.events
        SET {', '.join(updates)}, updated_at = now()
        WHERE id = ${len(params)}
        RETURNING *
    """

    row = await db_pool.fetchrow(query, *params)
    return dict(row)


@router.post("/{event_id}/publish", summary="Publish draft event")
async def publish_event(event_id: str, admin: AdminUser):
    """Transitions event from draft to published / registration_open."""
    try:
        e_uuid = uuid.UUID(event_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Event not found")

    row = await db_pool.fetchrow(
        """
        UPDATE public.events
        SET status = 'published', published_at = now(), updated_at = now()
        WHERE id = $1 AND status = 'draft'
        RETURNING id, title, status, published_at
        """,
        e_uuid,
    )
    if not row:
        raise HTTPException(status_code=409, detail="Event cannot be published (must be in draft status)")

    return dict(row)


@router.post("/{event_id}/cancel", summary="Cancel event and invalidate all tickets")
async def cancel_event(event_id: str, body: CancelEventRequest, admin: AdminUser):
    """
    Atomically cancels an event:
    - Sets event status = 'cancelled'
    - Cancels all active bookings
    - Deactivates all associated tickets (QRs will be rejected at scanner)
    - Records audit log entry
    """
    try:
        e_uuid = uuid.UUID(event_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Event not found")

    admin_id = uuid.UUID(admin["id"])

    async with db_pool.acquire() as conn:
        async with conn.transaction():
            event = await conn.fetchrow(
                """
                UPDATE public.events
                SET status = 'cancelled', cancelled_at = now(), cancellation_reason = $2, updated_at = now()
                WHERE id = $1 AND status != 'cancelled'
                RETURNING id, title, status
                """,
                e_uuid, body.reason,
            )
            if not event:
                raise HTTPException(status_code=409, detail="Event is already cancelled or not found")

            # Invalidate all active bookings for this event
            await conn.execute(
                """
                UPDATE public.bookings
                SET status = 'cancelled', cancelled_at = now(), cancel_reason = $2, cancelled_by = $3
                WHERE event_id = $1 AND status NOT IN ('cancelled', 'expired')
                """,
                e_uuid, f"Event cancelled: {body.reason}", admin_id,
            )

            # Deactivate tickets
            await conn.execute(
                """
                UPDATE public.tickets
                SET is_active = false
                WHERE booking_id IN (SELECT id FROM public.bookings WHERE event_id = $1)
                """,
                e_uuid,
            )

            # Audit log
            await conn.execute(
                """
                INSERT INTO public.audit_log (actor_id, action, resource, resource_id, new_data)
                VALUES ($1, 'event.cancelled', 'event', $2, $3::jsonb)
                """,
                admin_id, str(e_uuid), f'{{"reason": "{body.reason}"}}',
            )

    return {"status": "cancelled", "event_id": event_id, "reason": body.reason}


@router.get("/{event_id}/export", summary="Export attendee roster as CSV")
async def export_attendees_csv(event_id: str, admin: AdminUser):
    """
    Generates a secure CSV export of confirmed and admitted attendees for an event.
    Only accessible by authorized admins. Audited upon invocation.
    """
    try:
        e_uuid = uuid.UUID(event_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Event not found")

    event = await db_pool.fetchrow("SELECT title FROM public.events WHERE id = $1", e_uuid)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    rows = await db_pool.fetch(
        """
        SELECT
            b.ticket_number,
            p.full_name,
            p.student_id,
            p.department,
            p.email,
            b.status,
            b.booked_at,
            b.checked_in_at
        FROM public.bookings b
        JOIN public.profiles p ON p.id = b.user_id
        WHERE b.event_id = $1
        ORDER BY b.booked_at ASC
        """,
        e_uuid,
    )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Ticket Number",
        "Attendee Name",
        "Student / Roll ID",
        "Department",
        "Institutional Email",
        "Status",
        "Booked At",
        "Checked In At",
    ])

    for r in rows:
        writer.writerow([
            r["ticket_number"],
            r["full_name"],
            r["student_id"] or "N/A",
            r["department"] or "N/A",
            r["email"],
            r["status"],
            r["booked_at"].isoformat() if r["booked_at"] else "",
            r["checked_in_at"].isoformat() if r["checked_in_at"] else "",
        ])

    csv_data = output.getvalue()
    filename = f"attendees-{slugify(event['title'])}-{datetime.date.today().isoformat()}.csv"

    # Audit export
    await db_pool.execute(
        """
        INSERT INTO public.audit_log (actor_id, action, resource, resource_id, new_data)
        VALUES ($1, 'attendees.exported', 'event', $2, $3::jsonb)
        """,
        uuid.UUID(admin["id"]), str(e_uuid), f'{{"count": {len(rows)}}}',
    )

    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/{event_id}/emergency-pause", summary="Emergency pause event registration")
async def emergency_pause_event(event_id: str, admin: AdminUser):
    """
    Operational Circuit Breaker:
    Instantly transitions an event to 'registration_closed' status.
    Freezes all incoming admission registration attempts immediately without invalidating existing confirmed passes.
    """
    try:
        e_uuid = uuid.UUID(event_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Event not found")

    admin_id = uuid.UUID(admin["id"])

    row = await db_pool.fetchrow(
        """
        UPDATE public.events
        SET status = 'registration_closed', updated_at = now()
        WHERE id = $1 AND status IN ('published', 'registration_open')
        RETURNING id, title, status
        """,
        e_uuid,
    )

    if not row:
        raise HTTPException(status_code=409, detail="Event is not currently accepting registrations")

    await db_pool.execute(
        """
        INSERT INTO public.audit_log (actor_id, action, resource, resource_id, new_data)
        VALUES ($1, 'event.emergency_paused', 'event', $2, '{"action": "emergency_circuit_breaker"}'::jsonb)
        """,
        admin_id, str(e_uuid),
    )

    return {"success": True, "event_id": event_id, "status": "registration_closed"}

