# Astronomy Society Event Management Platform

A production-quality event management platform for a college astronomy society, built with Next.js, FastAPI, PostgreSQL, and Redis.

## Architecture

```
frontend/    — Next.js 14 (App Router, TypeScript)
backend/     — FastAPI (Python 3.11+)
database/    — PostgreSQL migrations, seeds
tests/e2e/   — Playwright end-to-end tests
docs/        — Architecture, API, deployment documentation
```

## Prerequisites

- Node.js 18+
- Python 3.11+
- Docker & Docker Compose

## Quick Start (Local Development)

### 1. Clone and navigate
```bash
git clone <repo-url>
cd astronomy-event-app
```

### 2. Configure environment
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
# Edit both files with your Supabase, Redis, and email credentials
```

### 3. Start infrastructure
```bash
docker compose up -d postgres redis
```

### 4. Start backend
```bash
cd backend
pip install -e ".[dev]"
uvicorn app.main:app --reload --port 8000
```

### 5. Start frontend
```bash
cd frontend
npm install
npm run dev
```

Visit: http://localhost:3000 | API docs: http://localhost:8000/api/docs

## Key Design Decisions

### Concurrency-Safe Booking
The booking system uses a 5-layer defense against oversell:
1. Redis sliding-window rate limiter
2. Request idempotency (prevents duplicate submissions)
3. Redis advisory seat counter (fast-path rejection)
4. Distributed lock (prevents same-user concurrent requests)
5. PostgreSQL SERIALIZABLE transaction (authoritative safety net)

PostgreSQL is always the source of truth. Redis is advisory.

### QR Ticket Security
Every ticket QR code is an HMAC-SHA256 signed opaque string. The signing key lives only in the server environment — never in the database. Check-in is an atomic PostgreSQL UPDATE with conditional WHERE that prevents replay attacks.

### College Email Enforcement
Email domain validation happens server-side at three layers:
- FastAPI request validation (exact domain match)
- Supabase Auth pre-hook
- PostgreSQL RLS policies

### Authentication
Roles are always fetched from the database on admin requests — never trusted from JWT claims.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router), TypeScript |
| Backend | FastAPI, Python 3.11 |
| Database | PostgreSQL (Supabase Cloud) |
| Auth | Supabase Auth |
| Cache / Locks | Redis (Upstash) |
| Task Queue | ARQ |
| Email | Resend |
| Hosting | Vercel (frontend) + Railway (backend) |

## Security

See [docs/architecture/SECURITY.md](docs/architecture/SECURITY.md) for the full security model.

**Never commit secrets. Never expose the service-role key to the browser.**

## Contributing

1. Create a feature branch from `main`
2. Make changes with tests
3. Ensure `ruff`, `mypy`, `pytest`, and `tsc` all pass
4. Open a pull request

## License

Private — Astronomy Society internal platform.
