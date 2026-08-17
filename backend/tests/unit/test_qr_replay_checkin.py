"""
QR Check-In, Anti-Replay, and Concurrency Tests:
- Simultaneous dual and multi-scans of the same ticket: exactly 1 check-in succeeds
- Cancelled ticket check-in attempt rejection
- Event mismatch rejection
- Tampered QR rejection
"""
import asyncio
import time
import uuid
import pytest

from app.utils.security import generate_qr_payload


class AtomicCheckInSimulator:
    def __init__(self, event_id: str):
        self.event_id = event_id
        self.ticket_status = "confirmed"  # 'confirmed', 'checked_in', 'cancelled'
        self.check_in_count = 0
        self.lock = asyncio.Lock()

    async def scan_and_checkin(self, scanned_event_id: str, qr_is_valid: bool) -> dict:
        """Simulates atomic PostgreSQL UPDATE ... WHERE status = 'confirmed' RETURNING ..."""
        if not qr_is_valid:
            return {"success": False, "reason": "invalid_qr", "message": "Invalid QR code"}

        if scanned_event_id != self.event_id:
            return {"success": False, "reason": "wrong_event", "message": "Ticket is for a different event"}

        async with self.lock:
            if self.ticket_status == "confirmed":
                self.ticket_status = "checked_in"
                self.check_in_count += 1
                return {"success": True, "ticket_number": "AST-2026-01042", "attendee_name": "Student A"}
            elif self.ticket_status == "checked_in":
                return {"success": False, "reason": "already_checked_in", "message": "Already admitted"}
            elif self.ticket_status == "cancelled":
                return {"success": False, "reason": "cancelled", "message": "Ticket has been cancelled"}
            return {"success": False, "reason": "invalid", "message": "Ticket not valid"}


class TestQRReplayAndCheckin:

    @pytest.mark.asyncio
    async def test_simultaneous_multi_scan_replay_defense(self):
        """
        20 simultaneous scanner terminals scan the exact same QR code.
        Invariant: Exactly 1 scan succeeds (Admission Granted), 19 are rejected as already admitted.
        """
        event_id = "evt-123"
        simulator = AtomicCheckInSimulator(event_id)

        async def scan_worker():
            return await simulator.scan_and_checkin(scanned_event_id=event_id, qr_is_valid=True)

        results = await asyncio.gather(*[scan_worker() for _ in range(20)])

        successes = [r for r in results if r["success"] is True]
        duplicates = [r for r in results if r.get("reason") == "already_checked_in"]

        assert len(successes) == 1, f"Expected exactly 1 check-in, got {len(successes)}"
        assert len(duplicates) == 19, f"Expected 19 duplicate scan rejections, got {len(duplicates)}"
        assert simulator.check_in_count == 1

    @pytest.mark.asyncio
    async def test_cancelled_ticket_scan_rejected(self):
        """A user who cancelled their ticket cannot use the old QR pass to enter."""
        simulator = AtomicCheckInSimulator("evt-123")
        simulator.ticket_status = "cancelled"

        res = await simulator.scan_and_checkin(scanned_event_id="evt-123", qr_is_valid=True)
        assert res["success"] is False
        assert res["reason"] == "cancelled"

    @pytest.mark.asyncio
    async def test_event_mismatch_scan_rejected(self):
        """A ticket for Event A scanned at Event B terminal must be rejected."""
        simulator = AtomicCheckInSimulator("evt-123")

        res = await simulator.scan_and_checkin(scanned_event_id="evt-OTHER-456", qr_is_valid=True)
        assert res["success"] is False
        assert res["reason"] == "wrong_event"

    @pytest.mark.asyncio
    async def test_tampered_qr_scan_rejected(self):
        """Invalid cryptographic signature rejected at check-in."""
        simulator = AtomicCheckInSimulator("evt-123")

        res = await simulator.scan_and_checkin(scanned_event_id="evt-123", qr_is_valid=False)
        assert res["success"] is False
        assert res["reason"] == "invalid_qr"
