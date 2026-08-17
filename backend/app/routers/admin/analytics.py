"""
Admin Analytics router — operational metrics derived from authoritative DB state.
"""
import uuid
from fastapi import APIRouter, HTTPException
from app.db.connection import db_pool
from app.dependencies import AdminUser

router = APIRouter()


@router.get("/overview", summary="Get overall society operational analytics")
async def get_analytics_overview(admin: AdminUser):
    """Aggregated society attendance, capacity utilization, and event counts."""
    stats = await db_pool.fetchrow(
        """
        SELECT
            (SELECT COUNT(*) FROM public.events WHERE status != 'draft') AS total_published_events,
            (SELECT COALESCE(SUM(capacity), 0) FROM public.events WHERE status != 'draft') AS total_capacity,
            (SELECT COUNT(*) FROM public.bookings WHERE status = 'confirmed') AS active_confirmed_bookings,
            (SELECT COUNT(*) FROM public.bookings WHERE status = 'checked_in') AS total_checked_in,
            (SELECT COUNT(*) FROM public.bookings WHERE status = 'cancelled') AS total_cancellations,
            (SELECT COUNT(*) FROM public.profiles WHERE is_active = true) AS registered_members
        """
    )

    total_capacity = stats["total_capacity"]
    active_confirmed = stats["active_confirmed_bookings"]
    checked_in = stats["total_checked_in"]
    total_attended_and_active = active_confirmed + checked_in

    utilization_rate = (
        round((total_attended_and_active / total_capacity) * 100, 1)
        if total_capacity > 0
        else 0.0
    )
    attendance_rate = (
        round((checked_in / total_attended_and_active) * 100, 1)
        if total_attended_and_active > 0
        else 0.0
    )

    return {
        "total_events": stats["total_published_events"],
        "total_capacity": total_capacity,
        "active_bookings": active_confirmed,
        "total_admitted": checked_in,
        "total_cancellations": stats["total_cancellations"],
        "registered_members": stats["registered_members"],
        "capacity_utilization_percent": utilization_rate,
        "attendance_rate_percent": attendance_rate,
    }


@router.get("/events/{event_id}", summary="Get operational metrics for a specific event")
async def get_event_analytics(event_id: str, admin: AdminUser):
    """Real-time event operations data: checked in, active, waitlisted, remaining capacity."""
    try:
        e_uuid = uuid.UUID(event_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Event not found")

    event = await db_pool.fetchrow(
        """
        SELECT id, title, capacity, registered_count, waitlist_count, status
        FROM public.events
        WHERE id = $1
        """,
        e_uuid,
    )
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    counts = await db_pool.fetchrow(
        """
        SELECT
            COUNT(*) FILTER (WHERE status = 'confirmed') AS confirmed_count,
            COUNT(*) FILTER (WHERE status = 'checked_in') AS checked_in_count,
            COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_count
        FROM public.bookings
        WHERE event_id = $1
        """,
        e_uuid,
    )

    capacity = event["capacity"]
    checked_in = counts["checked_in_count"]
    confirmed = counts["confirmed_count"]
    remaining_seats = max(capacity - event["registered_count"], 0)
    attendance_rate = round((checked_in / (confirmed + checked_in)) * 100, 1) if (confirmed + checked_in) > 0 else 0.0

    return {
        "event_id": str(event["id"]),
        "title": event["title"],
        "status": event["status"],
        "capacity": capacity,
        "registered_count": event["registered_count"],
        "remaining_seats": remaining_seats,
        "checked_in_count": checked_in,
        "active_confirmed": confirmed,
        "cancelled_count": counts["cancelled_count"],
        "waitlist_count": event["waitlist_count"],
        "attendance_rate_percent": attendance_rate,
    }
