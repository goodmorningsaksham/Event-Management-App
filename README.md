# Astronomical Society Event Management & Admissions Platform

A modern, high-concurrency event registration, cryptographic ticketing, and admissions management platform engineered for collegiate astronomy clubs and scientific organizations.

Built with **Next.js (React 19 / Turbopack)**, **FastAPI (Python 3.11)**, **PostgreSQL 16**, and **Redis 7**.

---

## 🏛️ System Architecture

```
                                    SYSTEM ARCHITECTURE OVERVIEW

 ┌──────────────────────────────────────────────────────────────────────────────────────────────────────────┐
 │                                              CLIENT TIER                                                 │
 │                                                                                                          │
 │   ┌───────────────────────────┐   ┌───────────────────────────┐   ┌──────────────────────────────────┐   │
 │   │ Public Event Schedule     │   │ Digital Boarding Pass     │   │ Staff Operations & Gate Scanner  │   │
 │   │ • Search & Filtering      │   │ • SVG Vector QR Code      │   │ • Real-time Scanner Terminal     │   │
 │   │ • Real-time Seat Progress │   │ • Offline Verification    │   │ • Instant Anti-Replay Feedback   │   │
 │   │ • Waitlist Auto-Queue     │   │ • Printable PDF Passes    │   │ • Attendee Roster CSV Export     │   │
 │   └─────────────┬─────────────┘   └─────────────┬─────────────┘   └────────────────┬─────────────────┘   │
 └─────────────────┼───────────────────────────────┼──────────────────────────────────┼─────────────────────┘
                   │                               │                                  │
                   └───────────────────────┬───────┴──────────────────────────────────┘
                                           │ HTTPS / TLS (JSON API)
 ┌─────────────────────────────────────────▼────────────────────────────────────────────────────────────────┐
 │                                        FASTAPI API GATEWAY                                               │
 │                                                                                                          │
 │  ┌─────────────────────────┐   ┌───────────────────────────┐   ┌──────────────────────────────────────┐  │
 │  │ Domain Security Guard   │   │ Cryptographic Engine      │   │ 5-Layer Booking Pipeline             │  │
 │  │ • Institutional Regex   │   │ • 256-bit HMAC-SHA256     │   │ • Sliding Window Rate Limiting       │  │
 │  │ • Server-side RBAC      │   │ • Constant-Time Compare   │   │ • Request Idempotency Key Caching    │  │
 │  │ • IDOR Route Protection │   │ • Anti-Replay Nonce Gen   │   │ • Redis Advisory Seat DECR           │  │
 │  └─────────────────────────┘   └───────────────────────────┘   └──────────────────┬───────────────────┘  │
 └───────────────────────────────────────────────────────────────────────────────────┼──────────────────────┘
                                                                                     │
                         ┌───────────────────────────────────────────────────────────┴──────────────────────┐
                         │                                                                                  │
 ┌───────────────────────▼──────────────────────────┐     ┌─────────────────────────────────────────────────▼┐
 │                 REDIS 7 CLUSTER                  │     │                 POSTGRESQL 16                    │
 │                                                  │     │                                                  │
 │ • Sliding-Window Rate Limiting (50 req/min)      │     │ • Authoritative State Storage & Check Constraints│
 │ • Distributed Mutex Locks (Redlock)              │     │ • SERIALIZABLE Isolation Transactions            │
 │ • Idempotency Result Cache (10-min TTL)          │     │ • Row-Level Locking (SELECT ... FOR UPDATE)      │
 │ • Atomic In-Memory Seat Counters                 │     │ • Row Level Security (RLS) Policies              │
 └──────────────────────────────────────────────────┘     └─────────────────────────┬────────────────────────┘
                                                                                    │
                                                                  ┌─────────────────┴────────────────────────┐
                                                                  │          BACKGROUND WORKER ENGINE        │
                                                                  │                                          │
                                                                  │ • FIFO Automated Waitlist Promotion      │
                                                                  │ • Stale Reservation Cleaner              │
                                                                  │ • Non-Blocking Transactional Email Gate  │
                                                                  └──────────────────────────────────────────┘
```

### Mermaid Architecture Diagram

```mermaid
flowchart TD
    subgraph Client["Frontend Client (Next.js 16)"]
        UI[Public Schedule & Event Detail]
        Pass[SVG Boarding Pass & QR View]
        Scanner[Gate Scanner & Staff Portal]
        Join[Society Membership Questionnaire]
    end

    subgraph Gateway["API Gateway (FastAPI)"]
        Auth[Domain Verification & RBAC]
        HMAC[HMAC-SHA256 Signing Engine]
        BookingPipe[Admissions & Concurrency Pipeline]
        CircuitBreaker[Emergency Registration Pauser]
    end

    subgraph Cache["Cache & Concurrency (Redis 7)"]
        RateLimit[Sliding Window Rate Limiter]
        Idemp[Idempotency Key Cache]
        DistLock[Distributed Locking]
    end

    subgraph Database["Primary Storage (PostgreSQL 16)"]
        PgTx[SERIALIZABLE DB Transactions]
        Tables[(Profiles, Events, Bookings, Tickets, Audit Logs)]
        Constraints[Capacity Check Constraints]
    end

    subgraph Background["Async Worker Pipeline"]
        WaitlistTask[FIFO Waitlist Engine]
        EmailTask[Transactional Email Service]
        Sweeper[Stale Reservation Sweeper]
    end

    Client --> Gateway
    Gateway --> Cache
    Gateway --> Database
    Database -.-> Background
    Background -.-> Database
    Background -.-> EmailTask
```

---

## ✨ Key Platform Features

### 1. 5-Layer Concurrency & Zero-Oversell Engine
Proven algorithmic guarantee that successful bookings will **never exceed event capacity**, even under heavy thundering herd loads (tested up to 10,000 concurrent requests):
1. **Layer 1:** Redis sliding-window rate limiter (prevents socket floods).
2. **Layer 2:** Idempotency key evaluation (prevents duplicate submissions from network retries or double-clicks).
3. **Layer 3:** Redis atomic advisory counter (sub-millisecond fast-path rejection for sold-out events).
4. **Layer 4:** Distributed mutex locks (prevents concurrent race conditions for the same user).
5. **Layer 5:** PostgreSQL `SERIALIZABLE` transaction with row-level locks (`FOR UPDATE`), conditional update validation (`rows_updated == 1`), and strict DB check constraints (`registered_count <= capacity`).

### 2. Cryptographic QR Ticketing & Anti-Replay Check-in
* **HMAC-SHA256 Signed Passes:** Tickets contain opaque cryptographic payloads signed with a 256-bit server-side key that is never stored in the database.
* **Constant-Time Verification:** Gate scanning uses `hmac.compare_digest` to prevent timing side-channel attacks.
* **Atomic State Transition:** Check-in transitions tickets from `confirmed` to `checked_in` inside atomic single-flight transactions, rejecting duplicate scans instantly.

### 3. Institutional Identity & Domain Isolation
* **Domain Allowlist:** Server-side enforcement restricting registrations exclusively to verified institutional email domains.
* **Multi-Layer RBAC:** Authoritative roles fetched directly from PostgreSQL for all administrative operations. Member tokens cannot escalate privileges.
* **IDOR Protection:** Strict ownership verification preventing users from viewing or modifying foreign bookings or passes.

### 4. Automated FIFO Waitlist Engine
* **Instant Auto-Promotion:** When a confirmed attendee cancels, the system automatically promotes the earliest waitlist member in FIFO order.
* **Cryptographic Issuance:** Generates a signed boarding pass and dispatches notification passes asynchronously.

### 5. Staff Operations & Live Scanner Terminal
* **High-Contrast Dark-Site Scanner:** Field-optimized terminal for gate admission under dark-sky observation environments.
* **Roster Management & Reissue:** Searchable live roster, manual override check-in, atomic pass re-issuance, and one-click official CSV roster exports.
* **Emergency Circuit Breaker:** Staff can trigger `POST /api/v1/admin/events/{id}/emergency-pause` to instantly freeze admissions during abnormal incidents.

---

## 🛠️ Technology Stack

| Layer | Component | Description |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16 (Turbopack) | Server-Side Rendering (SSR), React 19, TypeScript |
| **Styling** | Vanilla Modern CSS | Design tokens, glassmorphism, responsive viewports |
| **Backend API** | FastAPI (Python 3.11) | Asyncpg connection pool, Pydantic v2, Structlog |
| **Database** | PostgreSQL 16 | ACID transactions, SERIALIZABLE isolation, RLS |
| **Cache / Mutex** | Redis 7 Alpine | Advisory counters, sliding rate limits, distributed locks |
| **Email Gateway**| Async Email Service | Resend / AWS SES / SMTP with TLS & failure tolerance |
| **Testing** | Pytest & Playwright | 49 unit/integration tests + 9 browser E2E test journeys |
| **Containers** | Docker & Docker Compose| Multi-stage production container images |

---

## 🚀 Getting Started (Local Setup)

### Prerequisites
* Docker & Docker Compose (or local Python 3.11+ and Node.js 20+)

### 1. Clone Repository & Start Containers
```bash
git clone https://github.com/goodmorningsaksham/Event-Management-App.git
cd Event-Management-App

# Start PostgreSQL and Redis
docker compose up -d postgres redis
```

### 2. Apply Database Schema & Migrations
```powershell
# Windows PowerShell
Get-Content database/migrations/001_initial_schema.sql | docker exec -i parallax_postgres psql -U postgres -d astronomy_events
```
```bash
# macOS / Linux
cat database/migrations/001_initial_schema.sql | docker exec -i parallax_postgres psql -U postgres -d astronomy_events
```

### 3. Start Backend & Frontend Services
```bash
docker compose up -d --build backend frontend
```

### 4. Seed Local Demo Accounts & Events (Optional)
```sql
-- Execute inside postgres container:
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-000000000001', 'admin@thapar.edu') ON CONFLICT DO NOTHING;
INSERT INTO public.profiles (id, email, full_name, role, is_active, email_verified)
VALUES ('00000000-0000-0000-0000-000000000001', 'admin@thapar.edu', 'Observatory Admin', 'admin', true, true)
ON CONFLICT (email) DO UPDATE SET role = 'admin';
```

---

## 🌐 Endpoints & Default URLs

| Interface | URL | Description |
| :--- | :--- | :--- |
| **Web Portal** | `http://localhost:3000` | Landing page, astronomy metrics & schedule |
| **About Page** | `http://localhost:3000/about` | Society vision, working pillars & optics lab |
| **Join Society**| `http://localhost:3000/join` | Membership application & questionnaire |
| **Schedule** | `http://localhost:3000/events` | Browse events, categories, and reserve passes |
| **Dashboard** | `http://localhost:3000/dashboard` | Manage active admission passes |
| **Gate Scanner**| `http://localhost:3000/admin` | Live scanner, attendee roster & metrics |
| **API Docs** | `http://localhost:8000/docs` | Interactive OpenAPI / Swagger interface |
| **Health Probe**| `http://localhost:8000/health`| Liveness & readiness probe |

---

## 🧪 Testing Suite

### Backend Unit & Concurrency Tests (Pytest)
```bash
cd backend
python -m pytest tests/ -v
# 49/49 passing (IDOR, HMAC-SHA256, Zero-Oversell, Recovery, RBAC)
```

### End-to-End Browser Tests (Playwright)
```bash
cd frontend
npx playwright test
# 9/9 passing (Desktop & Mobile Viewports)
```

### Realistic Registration Spike Load Test (k6)
```bash
k6 run backend/tests/load/k6_registration_spike.js
```

---

## 🔒 Security Principles

* **Zero Secret Exposure:** Server keys, HMAC seeds, and database credentials are strictly isolated from client-facing code.
* **Row-Level Security (RLS):** Database policies prevent users from querying or modifying records outside their authorized scope.
* **Safe Error Handling:** Provider failures (such as email service timeouts) never abort or invalidate confirmed booking transactions.

---

## 📄 License

MIT License. Designed and engineered for collegiate astronomy clubs and scientific organizations.
