"""
Periodic background worker runner.
Executes scheduled maintenance loops:
- Expired reservation sweeper (every 60s)
"""
import asyncio
import structlog
from app.tasks.cleanup_tasks import sweep_expired_reservations

logger = structlog.get_logger(__name__)


class BackgroundWorker:
    def __init__(self):
        self._running = False
        self._task: asyncio.Task | None = None

    async def _loop(self):
        logger.info("background_worker.started")
        while self._running:
            try:
                await sweep_expired_reservations(expiration_minutes=10)
            except Exception as e:
                logger.error("background_worker.sweep_failed", error=str(e))
            await asyncio.sleep(60)

    def start(self):
        if not self._running:
            self._running = True
            self._task = asyncio.create_task(self._loop())

    async def stop(self):
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        logger.info("background_worker.stopped")


worker = BackgroundWorker()
