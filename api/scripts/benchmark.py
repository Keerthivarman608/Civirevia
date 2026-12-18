"""Measure local triage over the fixed fictional desk. No resident data or network I/O."""

import statistics
import tempfile
from time import perf_counter

from civirevia.model import Model
from civirevia.store import Store
from scripts.evaluate import load


def benchmark():
    samples = load("holdout.csv")
    with tempfile.TemporaryDirectory() as path:
        start = perf_counter()
        desk = Store(path, Model())
        init_ms = (perf_counter() - start) * 1000
        durations = []
        # Repeat the same mix after a warm-up pass, including the journal read each time.
        for cycle in range(4):
            for sample in samples:
                payload = dict(
                    report=dict(text=sample["text"], ward="W07", landmark="Lotus School Gate A")
                )
                start = perf_counter()
                rows, _ = desk.snapshot()
                desk.insight(rows, payload)
                if cycle:
                    durations.append(1000 * (perf_counter() - start))
    print(f"Initialise desk and model: {init_ms:.2f} ms")
    print(f"{len(durations)} warm calls on {len(rows)} synthetic reports, one process")
    print(f"Median: {statistics.median(durations):.2f} ms")
    print(f"95th percentile: {statistics.quantiles(durations, n=100)[94]:.2f} ms")
    print("Excludes HTTP, browser rendering and disk writes.")


if __name__ == "__main__":
    benchmark()
