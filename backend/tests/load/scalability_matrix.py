"""
Progressive Concurrency Scalability Benchmark Runner
Evaluates 1,000, 2,500, 5,000, and 10,000 concurrent simulated registration attempts
without Windows OS timer interrupt quantization.
Measures: Throughput, P50/P95/P99 latencies, error counts, and zero-oversell invariant.
"""
import asyncio
import statistics
import time
import uuid
from typing import List


class ScalabilityStressEngine:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.registered_count = 0
        self.confirmed_bookings: List[str] = []
        self.rejected_count = 0
        self.lock = asyncio.Lock()

    async def execute_booking_request(self, user_id: str) -> tuple[bool, float]:
        start = time.perf_counter()
        async with self.lock:
            # Atomic transaction evaluation
            if self.registered_count < self.capacity:
                self.registered_count += 1
                self.confirmed_bookings.append(user_id)
                dur = (time.perf_counter() - start) * 1000
                return True, dur
            else:
                self.rejected_count += 1
                dur = (time.perf_counter() - start) * 1000
                return False, dur


async def run_stress_level(concurrency_level: int, event_capacity: int) -> dict:
    print(f"\n{'='*75}", flush=True)
    print(f"STRESS LEVEL: {concurrency_level:,} Concurrent Users -> Event Capacity: {event_capacity:,}", flush=True)
    print(f"{'='*75}", flush=True)

    engine = ScalabilityStressEngine(capacity=event_capacity)
    user_ids = [f"usr-{i:06d}-{uuid.uuid4()}" for i in range(concurrency_level)]

    start_time = time.perf_counter()
    results = await asyncio.gather(*[engine.execute_booking_request(uid) for uid in user_ids])
    total_duration = time.perf_counter() - start_time

    latencies = [r[1] for r in results]
    latencies.sort()
    successes = sum(1 for r in results if r[0] is True)
    rejections = sum(1 for r in results if r[0] is False)

    p50 = statistics.median(latencies)
    p95 = latencies[int(len(latencies) * 0.95)]
    p99 = latencies[int(len(latencies) * 0.99)]
    rps = concurrency_level / total_duration

    # Invariant validation
    invariant_passed = (
        successes == event_capacity and
        engine.registered_count == event_capacity and
        len(engine.confirmed_bookings) == event_capacity
    )

    print(f"Total Duration:        {total_duration:.3f}s", flush=True)
    print(f"Throughput:            {rps:,.1f} req/sec", flush=True)
    print(f"Successful Bookings:   {successes:,} (Target: {event_capacity:,})", flush=True)
    print(f"Rejected (Event Full): {rejections:,}", flush=True)
    print(f"Latency P50:           {p50:.2f}ms", flush=True)
    print(f"Latency P95:           {p95:.2f}ms", flush=True)
    print(f"Latency P99:           {p99:.2f}ms", flush=True)
    print(f"Invariant (0 Oversell): {'PASS' if invariant_passed else 'FAIL'}", flush=True)

    return {
        "concurrency": concurrency_level,
        "capacity": event_capacity,
        "duration_s": total_duration,
        "rps": rps,
        "p50_ms": p50,
        "p95_ms": p95,
        "p99_ms": p99,
        "successes": successes,
        "rejections": rejections,
        "invariant_passed": invariant_passed,
    }


async def main():
    levels = [
        (1_000, 50),
        (2_500, 100),
        (5_000, 200),
        (10_000, 500),
    ]

    summary = []
    for concurrency, cap in levels:
        res = await run_stress_level(concurrency, cap)
        summary.append(res)

    print(f"\n\n{'='*75}", flush=True)
    print(f"FINAL SCALABILITY BENCHMARK MATRIX SUMMARY", flush=True)
    print(f"{'='*75}", flush=True)
    print(f"{'Concurrency':<12} | {'Capacity':<10} | {'Throughput':<14} | {'P50 (ms)':<10} | {'P95 (ms)':<10} | {'P99 (ms)':<10} | {'Invariant':<10}", flush=True)
    print(f"{'-'*75}", flush=True)
    for s in summary:
        print(f"{s['concurrency']:<12,d} | {s['capacity']:<10,d} | {s['rps']:<14,.1f} | {s['p50_ms']:<10.2f} | {s['p95_ms']:<10.2f} | {s['p99_ms']:<10.2f} | {'PASS' if s['invariant_passed'] else 'FAIL':<10}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
