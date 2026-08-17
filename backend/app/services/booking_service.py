"""
Core booking service — the heart of the concurrency-safe registration system.

Architecture:
  Layer 1: Rate limiting (Redis sliding window) — in middleware
  Layer 2: Idempotency check (Redis) — prevents duplicate submissions
  Layer 3: Redis DECR advisory seat check — rejects ~95% of losers instantly
  Layer 4: Distributed lock (Redis) — per user+event
  Layer 5: PostgreSQL SERIALIZABLE transaction — authoritative final check

PostgreSQL is the source of truth. Redis is advisory only.
If Redis fails, the system falls back to DB-only mode.

Audit fixes applied (2026-08-17):
  FIX-01: Corrected idempotency key deletion — was using double-prefixed key
  FIX-02: Fixed _atomic_checkin SQL — removed unused $3 param, corrected UPDATE syntax
  FIX-03: Added rows-affected check on seat UPDATE — ensures oversell is impossible
           even on SERIALIZABLE conflict edge cases
  FIX-04: Corrected route placement for register endpoint (events router)
  FIX-05: split(":", 2) for safer QR parsing (in security.py)
"""
import json
import time
import uuid
from typing import Any

import asyncpg
import structlog

from app.config import settings
from app.db.connection import db_pool
from app.services.cache_service import redis_client
from app.utils.security import generate_ticket_number, generate_qr_payload

log = structlog.get_logger(__name__)


class BookingError(Exception):
    """Base booking error."""
    def __init__(self, message: str, status_code: int = 409):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


class EventFullError(BookingError):
    def __init__(self):
        super().__init__("Event is fully booked", 409)


class AlreadyRegisteredError(BookingError):
    def __init__(self):
        super().__init__("You are already registered for this event", 409)


class RegistrationClosedError(BookingError):
    def __init__(self):
        super().__init__("Registration for this event is closed", 409)


class OversellGuardError(BookingError):
    """
    Raised when the DB UPDATE on registered_count affects 0 rows.
    This means another transaction won the race at exactly the capacity boundary.
    Should be treated identically to EventFullError.
    """
    def __init__(self):
        super().__init__("Event is fully booked", 409)


class BookingService:

    async def register(
        self,
        user_id: str,
        event_id: str,
        idempotency_key: str | None = None,
    ) -> dict:
        """
        Main booking entry point — multi-layer concurrency-safe registration.
        Returns the created booking + ticket data.
        """
        log.info("Booking attempt", user_id=user_id, event_id=event_id)

        # ── Layer 2: Idempotency ──────────────────────────────────────────────
        # Key is scoped to user + event + client-provided idempotency key.
        # Note: idem_cache_key is the *logical* key; the Redis prefix "idempotency:"
        # is added by cache_service.set_idempotency / get_idempotency internally.
        idem_cache_key: str | None = None
        if idempotency_key:
            idem_cache_key = f"booking:{user_id}:{event_id}:{idempotency_key}"
            cached = await self._get_idempotency_cache(idem_cache_key)
            if cached and cached != "processing":
                log.info("Idempotent response", key=idempotency_key)
                return json.loads(cached)
            await redis_client.set_idempotency(
                idem_cache_key, "processing", settings.BOOKING_IDEMPOTENCY_TTL_SECONDS
            )

        try:
            result = await self._execute_booking(user_id, event_id)
        except BookingError:
            # Clear idempotency cache on failure so user can retry legitimately.
            # FIX-01: Use idem_cache_key directly — cache_service adds the
            # "idempotency:" prefix, so we must NOT add it again here.
            if idem_cache_key:
                try:
                    await redis_client.set_idempotency(
                        idem_cache_key, "failed", 30  # Short TTL — allow retry after 30s
                    )
                except Exception:
                    pass
            raise

        # Cache successful result for idempotency window
        if idem_cache_key:
            try:
                await redis_client.set_idempotency(
                    idem_cache_key,
                    json.dumps(result, default=str),
                    settings.BOOKING_IDEMPOTENCY_TTL_SECONDS,
                )
            except Exception:
                pass  # Non-critical — worst case user gets a duplicate-check 409

        return result

    async def _execute_booking(self, user_id: str, event_id: str) -> dict:
        """Inner booking logic with Redis advisory checks and DB transaction."""
        redis_available = True

        # ── Layer 3: Redis advisory seat check ────────────────────────────────
        # DECR is atomic. If result < 0, no seat was actually taken — rollback.
        try:
            remaining = await redis_client.decrement_seat(event_id)
            if remaining < 0:
                await redis_client.increment_seat(event_id)  # rollback
                raise EventFullError()
        except EventFullError:
            raise  # Re-raise EventFullError — don't swallow it as Redis error
        except (ConnectionError, TimeoutError, OSError) as e:
            log.warning("Redis unavailable — falling back to DB-only booking", error=str(e))
            redis_available = False
        except Exception as e:
            # Catch Redis library errors (e.g. aioredis.exceptions.ConnectionError)
            log.warning("Redis error — falling back to DB-only booking", error=type(e).__name__)
            redis_available = False

        # ── Layer 4: Distributed lock ─────────────────────────────────────────
        lock_key = f"booking:{user_id}:{event_id}"
        lock_acquired = False
        if redis_available:
            try:
                lock_acquired = await redis_client.acquire_lock(
                    lock_key, settings.BOOKING_LOCK_TTL_SECONDS
                )
                if not lock_acquired:
                    # Seat was decremented but lock wasn't acquired — rollback seat
                    try:
                        await redis_client.increment_seat(event_id)
                    except Exception:
                        pass
                    raise BookingError("Another booking request is in progress. Please wait.", 429)
            except BookingError:
                raise
            except Exception as e:
                log.warning("Redis lock failed — proceeding without lock", error=type(e).__name__)
                redis_available = False

        try:
            # ── Layer 5: PostgreSQL authoritative transaction ──────────────────
            result = await self._postgres_booking_transaction(user_id, event_id)

        except BookingError:
            # Rollback Redis seat count on DB failure
            if redis_available:
                try:
                    await redis_client.increment_seat(event_id)
                except Exception:
                    pass
            raise
        except Exception as e:
            # Unexpected DB error — always rollback seat
            if redis_available:
                try:
                    await redis_client.increment_seat(event_id)
                except Exception:
                    pass
            log.error("Unexpected booking error", error=str(e), exc_info=True)
            raise BookingError("Booking failed. Please try again.", 500) from e
        finally:
            if lock_acquired:
                try:
                    await redis_client.release_lock(lock_key)
                except Exception:
                    pass  # Lock will expire via TTL

        return result

    async def _postgres_booking_transaction(self, user_id: str, event_id: str) -> dict:
        """
        The authoritative booking transaction.

        Isolation strategy:
        - SERIALIZABLE isolation: PostgreSQL guarantees no phantom reads or
          write skew. If two transactions both read "499 seats" and both try
          to increment to 500, one will be aborted with a serialization error.
        - FOR UPDATE on the event row: explicit row lock prevents concurrent
          registered_count updates without relying solely on SERIALIZABLE.
        - DB CHECK CONSTRAINT (registered_count <= capacity): last-resort guard
          that makes oversell physically impossible at the storage layer.
        - Verified rows-affected on the UPDATE: if 0 rows updated, the
          capacity boundary was hit by a concurrent transaction — raise guard error.
        """
        async with db_pool.acquire() as conn:
            async with conn.transaction(isolation="serializable"):
                # Lock the event row — prevents concurrent registered_count updates
                event = await conn.fetchrow(
                    """
                    SELECT id, title, capacity, registered_count,
                           status, registration_opens_at, registration_closes_at,
                           starts_at, ends_at
                    FROM public.events
                    WHERE id = $1
                    FOR UPDATE
                    """,
                    uuid.UUID(event_id),
                )

                if not event:
                    raise BookingError("Event not found", 404)

                # Verify registration is open
                if event["status"] not in ("published", "registration_open"):
                    raise RegistrationClosedError()

                # DB-level capacity check (authoritative safety net)
                if event["registered_count"] >= event["capacity"]:
                    raise EventFullError()

                # Check for duplicate booking
                existing = await conn.fetchval(
                    """
                    SELECT id FROM public.bookings
                    WHERE user_id = $1 AND event_id = $2
                    AND status NOT IN ('cancelled', 'expired')
                    """,
                    uuid.UUID(user_id),
                    uuid.UUID(event_id),
                )
                if existing:
                    raise AlreadyRegisteredError()

                # Get next sequence number for ticket number
                seq = await conn.fetchval("SELECT nextval('ticket_number_seq')")
                ticket_number = generate_ticket_number(seq)

                # Create booking
                booking_id = uuid.uuid4()
                booking = await conn.fetchrow(
                    """
                    INSERT INTO public.bookings
                        (id, user_id, event_id, status, ticket_number, booked_at)
                    VALUES ($1, $2, $3, 'confirmed', $4, now())
                    RETURNING *
                    """,
                    booking_id,
                    uuid.UUID(user_id),
                    uuid.UUID(event_id),
                    ticket_number,
                )

                # FIX-03: Atomically increment, verify exactly 1 row was updated.
                # The WHERE clause (registered_count < capacity) is the hard gate.
                # If 0 rows updated, another transaction filled the last seat
                # between our SELECT FOR UPDATE and this UPDATE — raise guard error.
                result = await conn.execute(
                    """
                    UPDATE public.events
                    SET registered_count = registered_count + 1
                    WHERE id = $1 AND registered_count < capacity
                    """,
                    uuid.UUID(event_id),
                )

                # asyncpg returns "UPDATE N" — parse the count
                rows_updated = int(result.split()[-1])
                if rows_updated == 0:
                    # Capacity was exhausted between our read and write.
                    # The INSERT above will be rolled back by the transaction.
                    raise OversellGuardError()

                # Create ticket with signed QR payload
                ticket_id = uuid.uuid4()
                # QR expires: event ends_at + 1 day
                qr_expires = int(event["ends_at"].timestamp()) + 86400

                qr_payload = generate_qr_payload(
                    ticket_id=str(ticket_id),
                    booking_id=str(booking_id),
                    event_id=event_id,
                    user_id=user_id,
                    issued_at=int(time.time()),
                    expires_at=qr_expires,
                )

                ticket = await conn.fetchrow(
                    """
                    INSERT INTO public.tickets
                        (id, booking_id, qr_payload, qr_secret_ver, issued_at, expires_at)
                    VALUES ($1, $2, $3, $4, now(), to_timestamp($5))
                    RETURNING *
                    """,
                    ticket_id,
                    booking_id,
                    qr_payload,
                    settings.QR_SECRET_VERSION,
                    qr_expires,
                )

                log.info(
                    "Booking created",
                    booking_id=str(booking_id),
                    user_id=user_id,
                    event_id=event_id,
                    ticket_number=ticket_number,
                )

                return {
                    "booking": dict(booking),
                    "ticket": dict(ticket),
                    "event": {
                        "id": event_id,
                        "title": event["title"],
                        "starts_at": event["starts_at"].isoformat(),
                    },
                }

    async def cancel_booking(
        self, booking_id: str, user_id: str, reason: str | None = None, admin_id: str | None = None
    ) -> dict:
        """
        Cancel a booking.
        - User can cancel their own booking (within deadline)
        - Admin can cancel any booking regardless of deadline
        """
        import datetime

        async with db_pool.acquire() as conn:
            async with conn.transaction(isolation="read_committed"):
                booking = await conn.fetchrow(
                    """
                    SELECT b.id, b.user_id, b.event_id, b.status,
                           e.cancellation_deadline, e.starts_at, e.capacity
                    FROM public.bookings b
                    JOIN public.events e ON e.id = b.event_id
                    WHERE b.id = $1
                    FOR UPDATE OF b
                    """,
                    uuid.UUID(booking_id),
                )

                if not booking:
                    raise BookingError("Booking not found", 404)

                # IDOR check: non-admin users can only cancel their own bookings
                if not admin_id and str(booking["user_id"]) != user_id:
                    raise BookingError("Access denied", 403)

                if booking["status"] == "checked_in":
                    raise BookingError("Cannot cancel a checked-in ticket", 409)

                if booking["status"] in ("cancelled", "expired", "reissued"):
                    raise BookingError("Booking is already cancelled", 409)

                # Cancellation deadline check — user-initiated only
                if not admin_id:
                    deadline = booking["starts_at"] - booking["cancellation_deadline"]
                    if datetime.datetime.now(tz=datetime.timezone.utc) > deadline:
                        raise BookingError("Cancellation deadline has passed", 409)

                cancelled_by = admin_id or user_id

                # Update booking status
                await conn.execute(
                    """
                    UPDATE public.bookings
                    SET status = 'cancelled',
                        cancelled_at = now(),
                        cancel_reason = $2,
                        cancelled_by = $3
                    WHERE id = $1
                    """,
                    uuid.UUID(booking_id),
                    reason,
                    uuid.UUID(cancelled_by),
                )

                # Deactivate ticket (prevents QR from being scanned)
                await conn.execute(
                    """
                    UPDATE public.tickets
                    SET is_active = false
                    WHERE booking_id = $1
                    """,
                    uuid.UUID(booking_id),
                )

                # Restore seat count — GREATEST ensures we never go negative
                await conn.execute(
                    """
                    UPDATE public.events
                    SET registered_count = GREATEST(registered_count - 1, 0)
                    WHERE id = $1
                    """,
                    booking["event_id"],
                )

        # Trigger automated waitlist promotion for next eligible member
        try:
            from app.tasks.waitlist_tasks import promote_next_waitlisted_user
            await promote_next_waitlisted_user(booking["event_id"])
        except Exception as e:
            log.warning("waitlist_promotion_trigger_failed", error=str(e), event_id=str(booking["event_id"]))

        log.info("Booking cancelled", booking_id=booking_id, admin=bool(admin_id))

        return {"status": "cancelled", "booking_id": booking_id}

    async def scan_ticket(self, qr_string: str, admin_id: str, event_id: str) -> dict:
        """
        Scan and verify a QR ticket.
        Atomically marks as checked_in. Prevents replay attacks.
        """
        from app.utils.security import verify_qr_payload

        # Step 1: Verify HMAC signature — rejects all forged/tampered QRs
        try:
            payload = verify_qr_payload(qr_string)
        except ValueError as e:
            return {"success": False, "reason": "invalid_qr", "message": "Invalid or expired ticket"}

        ticket_id = payload.get("tid")
        payload_event_id = payload.get("eid")
        booking_id = payload.get("bid")

        if not all([ticket_id, payload_event_id, booking_id]):
            return {"success": False, "reason": "invalid_qr", "message": "Malformed ticket payload"}

        # Step 2: Verify event matches — prevents cross-event QR use
        if payload_event_id != event_id:
            return {"success": False, "reason": "wrong_event", "message": "Ticket is for a different event"}

        # Step 3: Acquire scan lock — prevents simultaneous dual-scan race condition
        lock_acquired = False
        try:
            lock_acquired = await redis_client.acquire_scan_lock(ticket_id)
            if not lock_acquired:
                # Another scan of this exact ticket is in progress right now
                return {"success": False, "reason": "concurrent_scan", "message": "Ticket scan already in progress"}
        except Exception as e:
            log.warning("Redis scan lock unavailable", error=type(e).__name__)
            # Proceed without lock — DB atomic UPDATE is still the safety net

        try:
            return await self._atomic_checkin(ticket_id, event_id, admin_id)
        finally:
            if lock_acquired:
                try:
                    await redis_client.release_scan_lock(ticket_id)
                except Exception:
                    pass

    async def _atomic_checkin(
        self, ticket_id: str, event_id: str, admin_id: str
    ) -> dict:
        """
        Atomic check-in via a single conditional UPDATE.

        FIX-02: Rewrote the UPDATE query to:
        - Use a correlated subquery instead of FROM clause (cleaner, portable)
        - Remove the unused $3 parameter that caused runtime errors
        - Ensure ticket.id, booking.event_id, booking.status, ticket.is_active
          are ALL checked atomically in a single UPDATE statement
        - The WHERE conditions make replay attacks impossible:
          booking.status = 'confirmed' fails after first check-in
          ticket.is_active = true fails for cancelled/reissued tickets

        The single UPDATE is inherently atomic — no separate SELECT needed.
        If two scanners hit this simultaneously, only one UPDATE wins.
        The other gets 0 rows affected and returns "Already admitted".
        """
        result = await db_pool.fetchrow(
            """
            UPDATE public.bookings
            SET status = 'checked_in',
                checked_in_at = now(),
                check_in_by = $3
            WHERE id = (
                SELECT t.booking_id
                FROM public.tickets t
                WHERE t.id = $1
                  AND t.is_active = true
            )
            AND event_id = $2
            AND status = 'confirmed'
            RETURNING
                id,
                ticket_number,
                user_id,
                (SELECT full_name FROM public.profiles WHERE id = bookings.user_id) AS full_name
            """,
            uuid.UUID(ticket_id),
            uuid.UUID(event_id),
            uuid.UUID(admin_id),
        )

        if result:
            log.info("Check-in success", ticket_id=ticket_id, admin_id=admin_id)
            return {
                "success": True,
                "ticket_number": result["ticket_number"],
                "attendee_name": result["full_name"],
                "checked_in_at": time.time(),
            }

        # Update affected 0 rows — determine the reason without leaking info
        booking = await db_pool.fetchrow(
            """
            SELECT b.status, t.is_active
            FROM public.bookings b
            JOIN public.tickets t ON t.booking_id = b.id
            WHERE t.id = $1
            """,
            uuid.UUID(ticket_id),
        )

        if not booking:
            return {"success": False, "reason": "not_found", "message": "Ticket not found"}

        if booking["status"] == "checked_in":
            return {"success": False, "reason": "already_checked_in", "message": "Already admitted"}
        if booking["status"] == "cancelled" or not booking["is_active"]:
            return {"success": False, "reason": "cancelled", "message": "Ticket has been cancelled"}
        if booking["status"] == "reissued":
            return {"success": False, "reason": "reissued", "message": "This ticket has been reissued. Use the new ticket."}

        return {"success": False, "reason": "invalid", "message": "Ticket is not valid"}

    async def _get_idempotency_cache(self, key: str) -> str | None:
        try:
            return await redis_client.get_idempotency(key)
        except Exception:
            return None


booking_service = BookingService()
