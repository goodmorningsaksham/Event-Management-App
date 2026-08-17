"""
Redis client and caching/rate-limiting abstractions.

Design principles:
- Redis is advisory only — never the source of truth for ticket ownership
- All Redis failures degrade gracefully (system falls back to DB-only path)
- Key taxonomy is documented and consistent
"""
import time
from typing import Any

import redis.asyncio as aioredis
import structlog

from app.config import settings

log = structlog.get_logger(__name__)


class RedisClient:
    _client: aioredis.Redis | None = None

    async def initialize(self) -> None:
        self._client = aioredis.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True,
            socket_connect_timeout=5,
            socket_timeout=5,
            retry_on_timeout=True,
        )
        await self._client.ping()
        log.info("Redis connected")

    async def close(self) -> None:
        if self._client:
            await self._client.close()

    @property
    def client(self) -> aioredis.Redis:
        if not self._client:
            raise RuntimeError("Redis client not initialized")
        return self._client

    # ── Seat Counter ─────────────────────────────────────────────────────────

    async def initialize_seat_counter(self, event_id: str, capacity: int) -> None:
        """Set the advisory seat counter when an event is published."""
        key = f"seats:{event_id}"
        await self.client.set(key, capacity)
        log.info("Seat counter initialized", event_id=event_id, capacity=capacity)

    async def decrement_seat(self, event_id: str) -> int:
        """
        Atomically decrement seat counter.
        Returns new count. If < 0, caller must roll back and reject.
        """
        key = f"seats:{event_id}"
        return int(await self.client.decr(key))

    async def increment_seat(self, event_id: str) -> int:
        """Restore a seat (on booking failure or cancellation)."""
        key = f"seats:{event_id}"
        return int(await self.client.incr(key))

    async def get_seat_count(self, event_id: str) -> int | None:
        """Get current advisory seat count. None if key not in Redis."""
        key = f"seats:{event_id}"
        val = await self.client.get(key)
        return int(val) if val is not None else None

    async def sync_seat_counter(self, event_id: str, actual_count: int) -> None:
        """Reconcile Redis counter with Postgres ground truth."""
        key = f"seats:{event_id}"
        await self.client.set(key, actual_count)
        log.info("Seat counter synced from DB", event_id=event_id, count=actual_count)

    # ── Rate Limiting (Sliding Window) ────────────────────────────────────────

    async def check_rate_limit(
        self,
        key: str,
        max_requests: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        """
        Sliding window rate limiter using sorted sets.
        Returns (allowed: bool, current_count: int).
        """
        now = time.time()
        window_start = now - window_seconds
        full_key = f"rl:{key}"

        pipe = self.client.pipeline()
        pipe.zremrangebyscore(full_key, 0, window_start)
        pipe.zadd(full_key, {str(now): now})
        pipe.zcard(full_key)
        pipe.expire(full_key, window_seconds + 1)
        results = await pipe.execute()

        count = results[2]
        allowed = count <= max_requests
        return allowed, count

    # ── Distributed Lock ──────────────────────────────────────────────────────

    async def acquire_lock(self, key: str, ttl_seconds: int) -> bool:
        """
        Try to acquire a distributed lock.
        Returns True if acquired, False if already held.
        Uses SET NX EX — atomic in Redis.
        """
        full_key = f"lock:{key}"
        result = await self.client.set(full_key, "1", nx=True, ex=ttl_seconds)
        return result is not None

    async def release_lock(self, key: str) -> None:
        """Release a distributed lock."""
        full_key = f"lock:{key}"
        await self.client.delete(full_key)

    # ── Idempotency ───────────────────────────────────────────────────────────

    async def get_idempotency(self, key: str) -> str | None:
        return await self.client.get(f"idempotency:{key}")

    async def set_idempotency(self, key: str, value: str, ttl: int) -> None:
        await self.client.setex(f"idempotency:{key}", ttl, value)

    # ── Cache ─────────────────────────────────────────────────────────────────

    async def cache_get(self, key: str) -> str | None:
        return await self.client.get(f"cache:{key}")

    async def cache_set(self, key: str, value: str, ttl_seconds: int) -> None:
        await self.client.setex(f"cache:{key}", ttl_seconds, value)

    async def cache_invalidate(self, key: str) -> None:
        await self.client.delete(f"cache:{key}")

    async def cache_invalidate_pattern(self, pattern: str) -> None:
        """Invalidate all cache keys matching a pattern (use sparingly)."""
        keys = await self.client.keys(f"cache:{pattern}")
        if keys:
            await self.client.delete(*keys)

    # ── Token Blacklist ───────────────────────────────────────────────────────

    async def blacklist_token(self, jti: str, ttl_seconds: int) -> None:
        """Add a JWT ID to the blacklist (for logout)."""
        await self.client.setex(f"blacklist:{jti}", ttl_seconds, "1")

    async def is_token_blacklisted(self, jti: str) -> bool:
        return await self.client.exists(f"blacklist:{jti}") > 0

    # ── QR Scan Deduplication Lock ────────────────────────────────────────────

    async def acquire_scan_lock(self, ticket_id: str) -> bool:
        """
        Acquire a short-lived lock for QR scanning.
        Prevents simultaneous dual-scan race condition.
        """
        return await self.acquire_lock(f"scan:{ticket_id}", ttl_seconds=10)

    async def release_scan_lock(self, ticket_id: str) -> None:
        await self.release_lock(f"scan:{ticket_id}")


redis_client = RedisClient()
