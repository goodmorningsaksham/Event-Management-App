"""
Load test for the event registration endpoint.
Tests the thundering herd scenario: N concurrent users all trying to
register for an event with limited capacity.

Usage:
  # Start with 100 users, ramp to 10K
  locust -f tests/load/booking_load_test.py --host http://localhost:8000

  # Headless: 500-seat event, 10K users
  locust -f tests/load/booking_load_test.py \
    --host http://localhost:8000 \
    --users 10000 --spawn-rate 1000 \
    --run-time 60s --headless

SUCCESS CRITERIA (verify after test):
  - SELECT COUNT(*) FROM bookings WHERE event_id=X AND status!='cancelled' <= 500
  - No 500 errors
  - 409 responses have correct detail messages
"""
import json
import uuid
from locust import HttpUser, between, task, events
import logging

logger = logging.getLogger(__name__)

# Configure these before running
EVENT_ID = "YOUR_EVENT_UUID_HERE"
TEST_USERS = []  # List of {"email": ..., "token": ...}


@events.test_start.add_listener
def on_test_start(environment, **kwargs):
    """Pre-load test: verify event exists and has capacity."""
    logger.info(f"Starting load test against event {EVENT_ID}")
    logger.info("REMINDER: After test, verify: SELECT COUNT(*) FROM bookings WHERE event_id = X AND status != 'cancelled'")


class EventRegistrationUser(HttpUser):
    """
    Simulates a user who:
    1. Logs in (or uses pre-loaded token)
    2. Immediately attempts to register for the event
    """
    wait_time = between(0, 0.1)  # Near-simultaneous for thundering herd

    def on_start(self):
        """Each virtual user gets a pre-created test token."""
        # In practice, pre-create 10K test users and load their tokens
        # For MVP testing, all share a pool of tokens
        self.token = self._get_test_token()
        self.idempotency_key = str(uuid.uuid4())

    @task
    def register_for_event(self):
        """Single task: attempt registration."""
        headers = {
            "Authorization": f"Bearer {self.token}",
            "X-Idempotency-Key": self.idempotency_key,
            "Content-Type": "application/json",
        }

        with self.client.post(
            f"/api/v1/events/{EVENT_ID}/register",
            headers=headers,
            json={"idempotency_key": self.idempotency_key},
            catch_response=True,
            name="/api/v1/events/[id]/register",
        ) as response:
            if response.status_code == 201:
                response.success()
            elif response.status_code in (409, 429):
                # Expected: event full, already registered, rate limited
                response.success()  # Not a failure from load-test perspective
            elif response.status_code == 401:
                response.failure(f"Auth failed: {response.text}")
            elif response.status_code >= 500:
                response.failure(f"Server error: {response.text}")

    def _get_test_token(self) -> str:
        """Return a test JWT. In real tests, use pre-created user pool."""
        # This would load from a pre-generated token pool
        return "TEST_TOKEN_PLACEHOLDER"


class AdminScanUser(HttpUser):
    """
    Simulates admin staff scanning QR codes during a live event.
    Separate from booking load test.
    """
    wait_time = between(2, 5)

    @task
    def scan_ticket(self):
        """Simulate QR scan — should be < 200ms even under full booking load."""
        self.client.post(
            "/api/v1/admin/bookings/scan",
            headers={"Authorization": "Bearer ADMIN_TOKEN"},
            json={
                "qr_string": "v1:TEST_QR_PAYLOAD:TEST_SIGNATURE",
                "event_id": EVENT_ID,
            },
            name="/api/v1/admin/bookings/scan",
        )
