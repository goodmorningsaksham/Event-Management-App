"""
Events router — public event listing/detail + authenticated registration.

Route structure (all under /api/v1/events prefix):
  GET  /          — public event listing
  GET  /{slug}    — public event detail
  GET  /featured  — featured events
  POST /{event_id}/register — authenticated registration (FIX-08: correct URL)
"""
import uuid

from fastapi import APIRouter, HTTPException, Query, status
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
    idempotency_key: str | None = None


@router.get("", summary="List upcoming events")
async def list_events(
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=50),
    category: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
):
    """
    Public event listing — no authentication required.
    Returns published events ordered by start time.
    """
    from app.db.connection import db_pool

    offset = (page - 1) * page_size
    params: list = ["draft"]
    where_clauses = ["status != $1"]

    if category:
        params.append(category)
        where_clauses.append(f"category = ${len(params)}")

    where_sql = " AND ".join(where_clauses)

    rows = await db_pool.fetch(
        f"""
        SELECT id, title, slug, short_description, category, status,
               location_name, starts_at, ends_at,
               registration_opens_at, registration_closes_at,
               capacity, registered_count, waitlist_enabled,
               is_featured, cover_image_url, tags
        FROM public.events
        WHERE {where_sql}
        ORDER BY starts_at ASC
        LIMIT ${len(params)+1} OFFSET ${len(params)+2}
        """,
        *params, page_size, offset,
    )

    total = await db_pool.fetchval(
        f"SELECT COUNT(*) FROM public.events WHERE {where_sql}", *params
    )

    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/featured", summary="Get featured events")
async def list_featured_events():
    """Return featured events for the home page hero section."""
    from app.db.connection import db_pool
    rows = await db_pool.fetch(
        """
        SELECT id, title, slug, short_description, category, status,
               location_name, starts_at, ends_at, capacity, registered_count,
               cover_image_url, is_featured
        FROM public.events
        WHERE is_featured = true AND status != 'draft'
        ORDER BY starts_at ASC
        LIMIT 5
        """
    )
    return [dict(r) for r in rows]


@router.get("/{slug}", summary="Get event detail by slug")
async def get_event(slug: str):
    """Public event detail — no authentication required."""
    from app.db.connection import db_pool
    row = await db_pool.fetchrow(
        """
        SELECT * FROM public.events
        WHERE slug = $1 AND status != 'draft'
        """,
        slug,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Event not found")
    return dict(row)


@router.post("/{event_id}/register", status_code=status.HTTP_201_CREATED)
async def register_for_event(
    event_id: str,
    body: RegisterRequest,
    current_user: CurrentUser,
    idem_key: IdempotencyKey,
):
    """
    Register authenticated user for an event.
    URL: POST /api/v1/events/{event_id}/register

    Security:
    - Requires authentication (college-verified email)
    - Rate limited per user and per IP (middleware)
    - Idempotent — same key returns same response
    - Oversell prevented via 5-layer Redis + PostgreSQL system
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
