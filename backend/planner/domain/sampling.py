"""Checkpoint placement along a route.

Checkpoints sit at mile 0, N, 2N, ... and always at the destination. The
stretch of road between two consecutive checkpoints is a *segment*; segment
lengths add up exactly to the route length.
"""

from __future__ import annotations

from dataclasses import dataclass

ALLOWED_INTERVALS_MI = (10, 25, 50)

# If the last regular checkpoint is this close to the destination, the
# destination replaces it instead of creating a sliver segment.
MERGE_TOLERANCE_MI = 1.0


@dataclass(frozen=True)
class Segment:
    start_index: int  # checkpoint index at the start of the segment
    from_mile: float
    to_mile: float

    @property
    def length_mi(self) -> float:
        return self.to_mile - self.from_mile


def checkpoint_miles(total_mi: float, interval_mi: float) -> list[float]:
    if interval_mi <= 0:
        raise ValueError("interval must be positive")
    if total_mi <= 0:
        return [0.0]
    miles: list[float] = []
    m = 0.0
    while m < total_mi - MERGE_TOLERANCE_MI:
        miles.append(m)
        m += interval_mi
    if not miles:
        miles.append(0.0)
    miles.append(total_mi)
    return miles


def segments(miles: list[float]) -> list[Segment]:
    return [Segment(i, miles[i], miles[i + 1]) for i in range(len(miles) - 1)]
