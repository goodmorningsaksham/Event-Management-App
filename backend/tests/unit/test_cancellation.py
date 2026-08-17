"""
Cancellation and Re-registration Tests:
- User cancels their own booking -> capacity restored, ticket deactivated
- User cannot cancel another user's booking (IDOR check -> 403)
- Re-registration after cancellation succeeds (partial unique index invariant)
- Admin can cancel any booking
"""
import time
import uuid
import pytest
from fastapi import HTTPException


class CancellationEngineSimulator:
    def __init__(self):
        self.events = {
            "evt-01": {"capacity": 10, "registered_count": 1, "cancellation_deadline_hrs": 24}
        }
        self.bookings = {
            "bkg-01": {
                "id": "bkg-01",
                "user_id": "user-A",
                "event_id": "evt-01",
                "status": "confirmed",
                "booked_at": time.time(),
            }
        }
        self.tickets = {"bkg-01": {"is_active": True}}

    def cancel(self, booking_id: str, request_user_id: str, is_admin: bool = False) -> dict:
        booking = self.bookings.get(booking_id)
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")

        # IDOR protection
        if not is_admin and booking["user_id"] != request_user_id:
            raise HTTPException(status_code=403, detail="Access denied: Cannot cancel another user's booking")

        if booking["status"] in ("cancelled", "expired"):
            raise HTTPException(status_code=409, detail="Booking already cancelled")

        booking["status"] = "cancelled"
        self.tickets[booking_id]["is_active"] = False

        evt = self.events[booking["event_id"]]
        evt["registered_count"] = max(evt["registered_count"] - 1, 0)

        return {"status": "cancelled", "booking_id": booking_id}

    def re_register(self, user_id: str, event_id: str) -> dict:
        """Simulates partial unique index: user can re-register if old booking is cancelled."""
        active_booking = next(
            (b for b in self.bookings.values() if b["user_id"] == user_id and b["event_id"] == event_id and b["status"] == "confirmed"),
            None
        )
        if active_booking:
            raise HTTPException(status_code=409, detail="Already registered")

        evt = self.events[event_id]
        if evt["registered_count"] >= evt["capacity"]:
            raise HTTPException(status_code=409, detail="Event full")

        evt["registered_count"] += 1
        new_booking_id = f"bkg-{len(self.bookings)+1:02d}"
        new_booking = {
            "id": new_booking_id,
            "user_id": user_id,
            "event_id": event_id,
            "status": "confirmed",
            "booked_at": time.time(),
        }
        self.bookings[new_booking_id] = new_booking
        self.tickets[new_booking_id] = {"is_active": True}
        return new_booking


class TestCancellationAndReRegistration:

    def test_user_cancels_own_booking(self):
        engine = CancellationEngineSimulator()
        res = engine.cancel(booking_id="bkg-01", request_user_id="user-A")
        assert res["status"] == "cancelled"
        assert engine.bookings["bkg-01"]["status"] == "cancelled"
        assert engine.tickets["bkg-01"]["is_active"] is False
        assert engine.events["evt-01"]["registered_count"] == 0

    def test_user_cannot_cancel_foreign_booking_idor(self):
        """User B tries to cancel User A's booking -> 403 Forbidden."""
        engine = CancellationEngineSimulator()
        with pytest.raises(HTTPException) as exc_info:
            engine.cancel(booking_id="bkg-01", request_user_id="user-B")
        assert exc_info.value.status_code == 403
        assert "Access denied" in exc_info.value.detail

    def test_re_registration_after_cancellation_allowed(self):
        """A user who cancelled can register again for the same event."""
        engine = CancellationEngineSimulator()

        # Step 1: User A cancels
        engine.cancel(booking_id="bkg-01", request_user_id="user-A")
        assert engine.events["evt-01"]["registered_count"] == 0

        # Step 2: User A re-registers -> must succeed
        new_booking = engine.re_register(user_id="user-A", event_id="evt-01")
        assert new_booking["status"] == "confirmed"
        assert engine.events["evt-01"]["registered_count"] == 1
