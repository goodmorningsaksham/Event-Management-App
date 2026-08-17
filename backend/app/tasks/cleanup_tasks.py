"""
Stale Reservation Cleanup Task
Sweeps reservations in 'reserved' state that have exceeded the 10-minute hold window.
Releases capacity back to the event and triggers waitlist promotion if applicable.
"""
import uuid
import structlog
from app.db.connection import db_pool
from app.tasks.waitlist_tasks import promote_next_waitlisted_user

logger = structlog.get_logger(__name__)


async def sweep_expired_reservations(expiration_minutes: int = 10) -> int:
    """
    Finds bookings stuck in 'reserved' status past the timeout threshold,
    marks them 'expired', decrements registered_count, and attempts waitlist promotion.
    Returns count of expired bookings cleaned up.
    """
    async with db_pool.acquire() as conn:
        expired_rows = await conn.fetch(
            f"""
            UPDATE public.bookings
            SET status = 'expired', cancelled_at = now(), cancel_reason = 'Reservation hold window expired'
            WHERE status = 'reserved'
              AND booked_at < now() - interval '{expiration_minutes} minutes'
            RETURNING id, event_id, user_id
            """
        )

        if not expired_rows:
            return 0

        # Group by event_id to decrement counts and trigger waitlist
        event_counts: dict[uuid.UUID, int] = {}
        for r in expired_rows:
            eid = r["event_id"]
            event_counts[eid] = event_counts.get(eid, 0) + 1

        for eid, count in event_counts.items():
            await conn.execute(
                """
                UPDATE public.events
                SET registered_count = GREATEST(registered_count - $2, 0),
                    updated_at = now()
                WHERE id = $1
                """,
                eid, count,
            )

    # For each affected event, attempt waitlist promotion
    for eid in event_counts.keys():
        try:
            await promote_next_waitlisted_user(eid)
        except Exception as err:
            logger.error("sweep_cleanup.promotion_error", event_id=str(eid), error=str(err))

    logger.info("sweep_cleanup.completed", expired_count=len(expired_rows))
    return len(expired_rows)
