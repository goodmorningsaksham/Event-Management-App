"""Audit middleware stub — records admin actions."""
from starlette.middleware.base import BaseHTTPMiddleware
from collections.abc import Callable
from fastapi import Request, Response


class AuditMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Full implementation in Phase 7
        return await call_next(request)
