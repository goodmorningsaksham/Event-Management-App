import http from "k6/http";
import { check, sleep } from "k6";
import { uuidv4 } from "https://jslib.k6.io/k6-utils/1.4.0/index.js";

// ── Realistic Event Registration Rush Configuration ─────────────────────────
// Ramps from 0 to 1,000 VUs over 20s, maintains peak rush for 30s, then cools down.
export const options = {
  stages: [
    { duration: "20s", target: 1000 }, // Rapid burst as doors open
    { duration: "30s", target: 1000 }, // Sustained peak registration wave
    { duration: "10s", target: 0 },    // Cooldown
  ],
  thresholds: {
    http_req_duration: ["p(95)<2000"], // 95% of requests must complete under 2.0s
    http_req_failed: ["rate<0.05"],    // System error rate (5xx) must remain under 5%
  },
};

const BASE_URL = __ENV.TARGET_URL || "http://localhost:8000";
const EVENT_ID = __ENV.EVENT_ID || "evt-01";
const EVENT_SLUG = __ENV.EVENT_SLUG || "messier-marathon-2026";

export default function () {
  const userId = `usr-vu-${__VU}-${__ITER}`;
  const idempotencyKey = uuidv4();

  const headers = {
    "Content-Type": "application/json",
    "X-Idempotency-Key": idempotencyKey,
    "Authorization": `Bearer test-token-for-${userId}@thapar.edu`,
  };

  // 1. User loads event details page
  const pageRes = http.get(`${BASE_URL}/api/v1/events/${EVENT_SLUG}`);
  check(pageRes, {
    "event page loaded (200)": (r) => r.status === 200,
  });

  // Short user think time (50ms - 250ms)
  sleep(Math.random() * 0.2 + 0.05);

  // 2. User attempts registration
  const registerPayload = JSON.stringify({
    idempotency_key: idempotencyKey,
  });

  const regRes = http.post(
    `${BASE_URL}/api/v1/events/${EVENT_ID}/register`,
    registerPayload,
    { headers }
  );

  check(regRes, {
    "valid registration status (201, 409 EventFull, or 429 RateLimit)": (r) =>
      r.status === 201 || r.status === 409 || r.status === 429,
  });

  // 3. User double-click simulation (same idempotency key replayed immediately)
  if (Math.random() < 0.15) {
    // 15% of users double-click
    const replayRes = http.post(
      `${BASE_URL}/api/v1/events/${EVENT_ID}/register`,
      registerPayload,
      { headers }
    );
    check(replayRes, {
      "replay returns cached state or expected status": (r) =>
        r.status === 201 || r.status === 409 || r.status === 429,
    });
  }
}
