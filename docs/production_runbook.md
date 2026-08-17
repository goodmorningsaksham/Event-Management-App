# PARALLAX Platform — Staging Deployment & Production Operations Runbook

## 1. Environment Architecture & Secret Isolation

| Environment | Frontend URL | API Gateway URL | Database | Redis Cluster | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **LOCAL** | `http://localhost:3000` | `http://localhost:8000` | Local PostgreSQL 16 | Local Redis 7 | Developer iteration |
| **STAGING** | `https://staging.observatory.thapar.edu` | `https://staging-api.observatory.thapar.edu` | Staging Supabase DB (`staging-ref`) | Upstash Staging Redis (TLS) | Pre-production validation, load testing, disaster rehearsal |
| **PRODUCTION** | `https://observatory.thapar.edu` | `https://api.observatory.thapar.edu` | Production Supabase DB (`prod-ref`) | Upstash Production Redis (TLS) | Live student admissions |

> [!IMPORTANT]
> **Zero Credential Sharing:** Staging and Production databases, JWT secrets, and QR cryptographic signing keys use completely distinct, independently rotated 256-bit keys.

---

## 2. Staging Database & Connection Pool Management

### Connection Pool Configuration
* **Staging Database:** Managed PostgreSQL 16 on Supabase (`db.staging-ref.supabase.co`).
* **Connection Pooling:** Supavisor Transaction Pooler (`port 6543`) with `DATABASE_POOL_MIN_SIZE=5` and `DATABASE_POOL_MAX_SIZE=25`.
* **Database Invariant Check Query:**
  ```sql
  -- Run after every load test to prove zero oversell:
  SELECT
      e.id,
      e.title,
      e.capacity,
      e.registered_count,
      COUNT(b.id) FILTER (WHERE b.status = 'confirmed') AS active_confirmed_bookings,
      CASE
          WHEN e.registered_count <= e.capacity AND COUNT(b.id) FILTER (WHERE b.status = 'confirmed') <= e.capacity
          THEN 'INVARIANT PASSED (0 OVERSELL)'
          ELSE 'CRITICAL: OVERSELL DETECTED'
      END AS status
  FROM public.events e
  LEFT JOIN public.bookings b ON b.event_id = e.id
  GROUP BY e.id, e.title, e.capacity, e.registered_count;
  ```

---

## 3. Transactional Email Provider Architecture

* **Provider Support:** Resend API, AWS SES, or institutional SMTP via TLS.
* **Failure Isolation:**
  * Implemented in [`app/services/email_service.py`](file:///c:/Users/saksh/Downloads/astronomy-event-app/backend/app/services/email_service.py).
  * **Core Invariant:** Email delivery failures are captured, logged, and queued for retry. **An email failure never aborts or rolls back a confirmed booking transaction.**

---

## 4. Staging Cloud Load Testing Procedure (k6)

To execute a realistic registration rush against Staging:

1. **Install k6**: `winget install k6` or `brew install k6`
2. **Execute Peak Rush Script**:
   ```bash
   k6 run -e TARGET_URL=https://staging-api.observatory.thapar.edu \
          -e EVENT_ID=<STAGING_EVENT_UUID> \
          -e EVENT_SLUG=messier-marathon-2026 \
          backend/tests/load/k6_registration_spike.js
   ```
3. **Verify Metrics**:
   - Assert `http_req_duration` P95 < 2,000ms.
   - Assert `http_req_failed` < 5%.
   - Execute database invariant check query in PostgreSQL.

---

## 5. Managed PostgreSQL Backup & PITR (Point-in-Time Recovery)

* **Daily Snapshot Backups:** Automated nightly dumps retained for 30 days.
* **Continuous WAL Archiving:** Enables Point-in-Time Recovery (PITR) down to the exact second of any incident.
* **Restoration Procedure:**
  1. Navigate to Supabase Dashboard -> **Database** -> **Backups**.
  2. Select **Point in Time Recovery (PITR)**.
  3. Specify the target timestamp before incident occurrence (e.g. `2026-08-18 20:00:00 UTC`).
  4. Initiate restore to staging instance.
  5. Verify table checksums and invariant query before pointing DNS.

---

## 6. Observability & Actionable Alert Thresholds

| Metric | Alert Threshold | Severity | Automated Action |
| :--- | :--- | :--- | :--- |
| **API Error Rate (5xx)** | `> 1.0%` over 3 consecutive minutes | **P1 (Critical)** | Page on-call engineer, trigger error triage |
| **API Latency (P95)** | `> 2,500ms` over 5 minutes | **P2 (High)** | Scale FastAPI container instances |
| **PostgreSQL Connection Pool** | `> 85%` utilization | **P1 (Critical)** | Increase pool bounds, verify connection leaks |
| **Redis Memory Utilization** | `> 80%` of max memory | **P2 (High)** | Purge expired cache keys |
| **Oversell Guard Trigger** | `> 0` occurrences (`rows_updated == 0`) | **P1 (Critical)** | Notify operations lead immediately |

---

## 7. Emergency Incident Response: Registration Circuit Breaker

If an unforeseen anomaly occurs during a high-profile admission rush, operations staff can freeze incoming registrations in sub-second time without cancelling existing confirmed passes:

```bash
curl -X POST https://api.observatory.thapar.edu/api/v1/admin/events/<EVENT_ID>/emergency-pause \
     -H "Authorization: Bearer <ADMIN_JWT>"
```
* **Effect:** Sets event status to `registration_closed` instantly. All subsequent registration attempts receive HTTP `409 Registration Closed`. All existing confirmed passes remain valid.

---

## 8. Deployment & Zero-Downtime Rollback Procedure

### Standard Staging Deployment:
```bash
# 1. Run CI/CD automated validation
git push origin main

# 2. Deploy Backend Container
docker compose -f docker-compose.staging.yml up -d --build backend

# 3. Deploy Frontend Static/SSR
docker compose -f docker-compose.staging.yml up -d --build frontend
```

### Emergency Rollback:
1. **Container Rollback:** Re-deploy previous stable image tag (`docker compose pull backend:previous_sha && docker compose up -d`).
2. **Database Rollback:** Apply down-migration SQL script if DDL changes were introduced.
3. **Cache Invalidation:** Flush Redis staging keys (`redis-cli flushdb`).
