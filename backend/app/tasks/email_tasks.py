"""
Asynchronous Email Notification Dispatcher
Formats institutional observatory notifications for admission confirmation,
waitlist promotion, and session cancellations.
"""
import structlog
from typing import Dict, Any

logger = structlog.get_logger(__name__)


async def send_booking_confirmation_email(
    to_email: str,
    full_name: str,
    event_title: str,
    starts_at: str,
    location_name: str,
    ticket_number: str,
) -> bool:
    """Dispatches confirmed admission boarding pass notification."""
    logger.info(
        "email.booking_confirmed",
        to=to_email,
        name=full_name,
        ticket=ticket_number,
        event=event_title,
    )
    # In production, connects to SMTP / Resend / AWS SES with @thapar.edu headers
    return True


async def send_waitlist_promotion_email(
    to_email: str,
    full_name: str,
    event_title: str,
    ticket_number: str,
) -> bool:
    """Notifies user that a seat opened and they have been confirmed."""
    logger.info(
        "email.waitlist_promoted",
        to=to_email,
        name=full_name,
        ticket=ticket_number,
        event=event_title,
    )
    return True


async def send_event_cancellation_email(
    to_email: str,
    full_name: str,
    event_title: str,
    reason: str,
) -> bool:
    """Dispatches cancellation notice when an observatory session is cancelled."""
    logger.info(
        "email.event_cancelled",
        to=to_email,
        name=full_name,
        event=event_title,
        reason=reason,
    )
    return True
