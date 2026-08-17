"""
Database connection pool using asyncpg.
PgBouncer sits in front of this when deployed on Supabase.
"""
import asyncpg
import structlog
from app.config import settings

log = structlog.get_logger(__name__)


class DatabasePool:
    _pool: asyncpg.Pool | None = None

    async def initialize(self) -> None:
        self._pool = await asyncpg.create_pool(
            dsn=settings.DATABASE_URL,
            min_size=settings.DATABASE_POOL_MIN,
            max_size=settings.DATABASE_POOL_MAX,
            command_timeout=60,
            # Optimize for high concurrency
            max_inactive_connection_lifetime=300,
        )
        log.info("Database pool created", min=settings.DATABASE_POOL_MIN, max=settings.DATABASE_POOL_MAX)

    async def close(self) -> None:
        if self._pool:
            await self._pool.close()

    def acquire(self):
        """Context manager: acquire a connection from the pool."""
        if not self._pool:
            raise RuntimeError("Database pool not initialized")
        return self._pool.acquire()

    async def execute(self, query: str, *args) -> str:
        async with self.acquire() as conn:
            return await conn.execute(query, *args)

    async def fetch(self, query: str, *args) -> list[asyncpg.Record]:
        async with self.acquire() as conn:
            return await conn.fetch(query, *args)

    async def fetchrow(self, query: str, *args) -> asyncpg.Record | None:
        async with self.acquire() as conn:
            return await conn.fetchrow(query, *args)

    async def fetchval(self, query: str, *args):
        async with self.acquire() as conn:
            return await conn.fetchval(query, *args)


db_pool = DatabasePool()
