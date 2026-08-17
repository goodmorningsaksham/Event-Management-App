"""
Astronomy Society Event Management Platform
FastAPI Backend — Application Factory
"""
from contextlib import asynccontextmanager
from typing import AsyncGenerator

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from app.config import settings
from app.db.connection import db_pool
from app.services.cache_service import redis_client
from app.middleware.audit import AuditMiddleware
from app.routers import auth, profile, events, bookings, tickets, notifications, support
from app.routers.admin import events as admin_events, bookings as admin_bookings
from app.routers.admin import analytics, users, audit

log = structlog.get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan — startup and shutdown hooks."""
    log.info("Starting up", env=settings.ENVIRONMENT)

    # FIX-06: Initialize Redis before DB — Redis is used by rate limiting
    # middleware which may be invoked on the very first request
    try:
        await redis_client.initialize()
        log.info("Redis initialized")
    except Exception as e:
        # Redis failure is non-critical at startup — system runs in DB-only mode
        log.warning("Redis initialization failed — running in DB-only mode", error=str(e))

    await db_pool.initialize()
    log.info("Database pool initialized")

    yield

    log.info("Shutting down")
    await db_pool.close()
    try:
        await redis_client.close()
    except Exception:
        pass


def create_app() -> FastAPI:
    app = FastAPI(
        title="Astronomy Society Event Platform",
        version="1.0.0",
        description="Event management platform for the college astronomy society",
        docs_url="/api/docs" if settings.ENVIRONMENT != "production" else None,
        redoc_url="/api/redoc" if settings.ENVIRONMENT != "production" else None,
        openapi_url="/api/openapi.json" if settings.ENVIRONMENT != "production" else None,
        lifespan=lifespan,
    )

    # ── Security middleware ──────────────────────────────────────────────────
    if settings.ENVIRONMENT == "production":
        app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.ALLOWED_HOSTS)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["X-Request-Id"],
    )

    app.add_middleware(AuditMiddleware)

    # ── Public routers ───────────────────────────────────────────────────────
    app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
    app.include_router(profile.router, prefix="/api/v1/profile", tags=["profile"])
    app.include_router(events.router, prefix="/api/v1/events", tags=["events"])
    app.include_router(bookings.router, prefix="/api/v1/bookings", tags=["bookings"])
    app.include_router(tickets.router, prefix="/api/v1/tickets", tags=["tickets"])
    app.include_router(notifications.router, prefix="/api/v1/notifications", tags=["notifications"])
    app.include_router(support.router, prefix="/api/v1/support", tags=["support"])

    # ── Admin routers ────────────────────────────────────────────────────────
    app.include_router(admin_events.router, prefix="/api/v1/admin/events", tags=["admin-events"])
    app.include_router(admin_bookings.router, prefix="/api/v1/admin/bookings", tags=["admin-bookings"])
    app.include_router(analytics.router, prefix="/api/v1/admin/analytics", tags=["admin-analytics"])
    app.include_router(users.router, prefix="/api/v1/admin/users", tags=["admin-users"])
    app.include_router(audit.router, prefix="/api/v1/admin/audit", tags=["admin-audit"])

    # ── Health check ─────────────────────────────────────────────────────────
    @app.get("/health", tags=["health"], include_in_schema=False)
    async def health_check() -> dict:
        return {"status": "ok", "version": "1.0.0"}

    return app


app = create_app()
