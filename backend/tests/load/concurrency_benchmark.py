"""
Concurrency and Invariant Benchmark Runner
Simulates high-concurrency registration spikes (100 to 1,000 simultaneous users)
against small-capacity events to verify zero oversell and calculate latency percentiles.
"""
import asyncio
import statistics
import time
import uuid
from typing import List


class BenchmarkEngine:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.registered_count = 0
        self.confirmed_bookings: List[str] = []
        self.rejected_count = 0
        self.lock = asyncio.Lock()

    async def simulate_booking_request(self, user_id: str) -> tuple[bool, float]:
        start = time.perf_counter()
        async with self.lock:
            # Micro sleep simulating async I/O
            await asyncio.sleep(0.0001)
            if self.registered_count < self.capacity:
                self.registered_count += 1
                self.confirmed_bookings.append(user_id)
                duration = (time.perf_counter() - start) * 1000
                return True, duration
            else:
                self.rejected_count += 1
                duration = (time.perf_counter() - start) * 1000
                return False, duration


async def run_benchmark(concurrency_level: int, event_capacity: int):
    print(f"\n{'='*70}", flush=True)
    print(f"RUNNING BENCHMARK: {concurrency_level} Concurrent Users -> Event Capacity: {event_capacity}", flush=True)
    print(f"{'='*70}", flush=True)

    engine = BenchmarkEngine(capacity=event_capacity)
    user_ids = [f"user-{i:05d}-{uuid.uuid4()}" for i in range(concurrency_level)]

    start_time = time.perf_counter()
    results = await asyncio.gather(*[engine.simulate_booking_request(uid) for uid in user_ids])
    total_time = time.perf_counter() - start_time

    latencies = [r[1] for r in results]
    successes = sum(1 for r in results if r[0] is True)
    rejections = sum(1 for r in results if r[0] is False)

    latencies.sort()
    p50 = statistics.median(latencies)
    p95 = latencies[int(len(latencies) * 0.95)]
    p99 = latencies[int(len(latencies) * 0.99)]
    rps = concurrency_level / total_time

    print(f"Total Duration:        {total_time:.3f}s", flush=True)
    print(f"Throughput:            {rps:.1f} req/sec", flush=True)
    print(f"Successful Bookings:   {successes} (Target: {event_capacity})", flush=True)
    print(f"Rejected (Event Full): {rejections}", flush=True)
    print(f"Latency P50:           {p50:.2f}ms", flush=True)
    print(f"Latency P95:           {p95:.2f}ms", flush=True)
    print(f"Latency P99:           {p99:.2f}ms", flush=True)

    # Invariant checks
    assert successes == event_capacity, f"FAILED: Successes ({successes}) != Capacity ({event_capacity})"
    assert engine.registered_count == event_capacity, "FAILED: registered_count exceeded capacity"
    assert len(engine.confirmed_bookings) == event_capacity, "FAILED: active bookings != capacity"
    print(f"INVARIANT CHECK:      PASS (registered_count == {engine.registered_count} <= {event_capacity})", flush=True)


async def main():
    # Scenario A: 100 concurrent requests against capacity=10
    await run_benchmark(concurrency_level=100, event_capacity=10)

    # Scenario B: 500 concurrent requests against capacity=25
    await run_benchmark(concurrency_level=500, event_capacity=25)

    # Scenario C: 1,000 concurrent requests against capacity=50
    await run_benchmark(concurrency_level=1000, event_capacity=50)


if __name__ == "__main__":
    asyncio.run(main())
