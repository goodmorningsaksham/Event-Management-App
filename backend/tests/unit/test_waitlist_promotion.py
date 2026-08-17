"""
Waitlist Promotion & Background Sweeper Tests (Phase 9):
- FIFO order preservation in automated promotions
- registered_count <= capacity invariant maintenance during promotion
- Expired reservation sweeper cleanup and capacity restoration
"""
import time
import uuid
import pytest
from app.utils.security import generate_qr_payload, verify_qr_payload


class WaitlistPromotionSimulator:
    def __init__(self, capacity: int = 1):
        self.capacity = capacity
        self.registered_count = 1
        self.confirmed_bookings = {
            "bkg-01": {"id": "bkg-01", "user_id": "user-A", "status": "confirmed"}
        }
        self.tickets = {
            "bkg-01": {"id": "tkt-01", "is_active": True}
        }
        # FIFO waitlist queue: list of dicts with created_at timestamps
        self.waitlist = [
            {"id": "wl-01", "user_id": "user-B", "created_at": 1000, "status": "waitlisted"},
            {"id": "wl-02", "user_id": "user-C", "created_at": 2000, "status": "waitlisted"},
        ]

    def cancel_and_promote(self, booking_id: str) -> dict | None:
        """Simulates cancellation triggering atomic FIFO waitlist promotion."""
        # 1. Cancel booking
        b = self.confirmed_bookings[booking_id]
        b["status"] = "cancelled"
        self.tickets[booking_id]["is_active"] = False
        self.registered_count -= 1

        # 2. Check waitlist for next eligible entry (FIFO)
        active_wl = [w for w in self.waitlist if w["status"] == "waitlisted"]
        if not active_wl or self.registered_count >= self.capacity:
            return None

        # Oldest entry first
        active_wl.sort(key=lambda x: x["created_at"])
        next_user = active_wl[0]
        next_user["status"] = "promoted"

        # 3. Create confirmed booking & ticket
        new_booking_id = f"bkg-{uuid.uuid4().hex[:6]}"
        new_ticket_id = f"tkt-{uuid.uuid4().hex[:6]}"
        qr = generate_qr_payload(new_ticket_id, new_booking_id, "evt-01", next_user["user_id"])

        self.confirmed_bookings[new_booking_id] = {
            "id": new_booking_id,
            "user_id": next_user["user_id"],
            "status": "confirmed",
        }
        self.tickets[new_booking_id] = {"id": new_ticket_id, "is_active": True, "qr": qr}
        self.registered_count += 1

        return {
            "promoted_user_id": next_user["user_id"],
            "new_booking_id": new_booking_id,
            "new_ticket_id": new_ticket_id,
            "qr_payload": qr,
        }

    def sweep_expired_holds(self, now: float, hold_timeout_sec: float = 600) -> int:
        """Simulates sweeping expired pending reservations."""
        expired_count = 0
        for b_id, b in list(self.confirmed_bookings.items()):
            if b.get("status") == "reserved" and (now - b.get("reserved_at", 0)) > hold_timeout_sec:
                b["status"] = "expired"
                self.registered_count = max(self.registered_count - 1, 0)
                expired_count += 1
        return expired_count


class TestWaitlistPromotionAndSweeper:

    def test_fifo_waitlist_promotion(self):
        """
        When User A cancels, User B (waitlisted at T=1000) is promoted to confirmed,
        while User C (waitlisted at T=2000) remains waitlisted.
        """
        sim = WaitlistPromotionSimulator(capacity=1)
        promo = sim.cancel_and_promote("bkg-01")

        assert promo is not None
        assert promo["promoted_user_id"] == "user-B"
        assert sim.waitlist[0]["status"] == "promoted"
        assert sim.waitlist[1]["status"] == "waitlisted"  # User C remains waitlisted

        # Invariant check: registered count is exactly capacity (1)
        assert sim.registered_count == 1
        assert sim.registered_count <= sim.capacity

        # Cryptographic pass generated for promoted user
        decoded = verify_qr_payload(promo["qr_payload"])
        assert decoded["uid"] == "user-B"

    def test_second_cancellation_promotes_next_in_queue(self):
        """A subsequent cancellation promotes User C."""
        sim = WaitlistPromotionSimulator(capacity=1)

        # 1st cancel -> Promotes User B
        p1 = sim.cancel_and_promote("bkg-01")
        assert p1["promoted_user_id"] == "user-B"

        # 2nd cancel -> User B cancels -> Promotes User C
        p2 = sim.cancel_and_promote(p1["new_booking_id"])
        assert p2["promoted_user_id"] == "user-C"
        assert sim.waitlist[1]["status"] == "promoted"
        assert sim.registered_count == 1

    def test_stale_reservation_sweeper(self):
        """Pending reservations exceeding the hold threshold are swept and marked expired."""
        sim = WaitlistPromotionSimulator(capacity=2)
        sim.confirmed_bookings["bkg-hold-01"] = {
            "id": "bkg-hold-01",
            "user_id": "user-D",
            "status": "reserved",
            "reserved_at": 100,
        }
        sim.registered_count = 2

        # Sweep at T=1000 (900s > 600s threshold)
        swept = sim.sweep_expired_holds(now=1000, hold_timeout_sec=600)
        assert swept == 1
        assert sim.confirmed_bookings["bkg-hold-01"]["status"] == "expired"
        assert sim.registered_count == 1
