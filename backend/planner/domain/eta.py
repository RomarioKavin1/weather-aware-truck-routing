"""Time along a route.

The routing engine gives per-maneuver durations (truck speeds). We turn those
into breakpoints (mile, driving seconds) and interpolate linearly between
them, so a checkpoint's driving time reflects the actual road speeds rather
than a single average.

Optionally, driving time is converted to elapsed time with simplified US
hours-of-service rules (FMCSA property-carrying):
  * a 30-minute break after 8 hours of driving,
  * a 10-hour off-duty rest after 11 hours of driving (resets both clocks).
"""

from __future__ import annotations

from bisect import bisect_right
from dataclasses import dataclass

BREAK_AFTER_DRIVE_S = 8 * 3600
BREAK_S = 30 * 60
REST_AFTER_DRIVE_S = 11 * 3600
REST_S = 10 * 3600


@dataclass(frozen=True)
class TimeProfile:
    miles: list[float]    # increasing
    seconds: list[float]  # cumulative driving seconds at each mile

    @property
    def total_drive_s(self) -> float:
        return self.seconds[-1]

    def drive_seconds_at(self, mile: float) -> float:
        if mile <= self.miles[0]:
            return self.seconds[0]
        if mile >= self.miles[-1]:
            return self.seconds[-1]
        i = bisect_right(self.miles, mile) - 1
        span = self.miles[i + 1] - self.miles[i]
        f = 0.0 if span == 0 else (mile - self.miles[i]) / span
        return self.seconds[i] + (self.seconds[i + 1] - self.seconds[i]) * f


def build_profile(breakpoints: list[tuple[float, float]], total_mi: float, total_s: float) -> TimeProfile:
    """`breakpoints` are (mile, cumulative driving seconds) at maneuver starts.

    Ensures the profile starts at (0, 0), ends at (total_mi, total_s) and is
    monotonic. Falls back to a constant average speed if there are no usable
    breakpoints.
    """
    pts = sorted({(round(m, 6), s) for m, s in breakpoints if 0 <= m <= total_mi})
    miles, secs = [0.0], [0.0]
    for m, s in pts:
        if m <= miles[-1] or s < secs[-1]:
            continue
        miles.append(m)
        secs.append(s)
    if miles[-1] < total_mi:
        miles.append(total_mi)
        secs.append(max(total_s, secs[-1]))
    return TimeProfile(miles, secs)


def elapsed_with_hos(drive_s: float) -> float:
    """Elapsed seconds (driving + mandated breaks) to accumulate `drive_s` of driving."""
    elapsed = 0.0
    remaining = drive_s
    while True:
        # One duty period: up to 11h driving, with a 30-min break after 8h.
        if remaining <= BREAK_AFTER_DRIVE_S:
            return elapsed + remaining
        elapsed += BREAK_AFTER_DRIVE_S + BREAK_S
        remaining -= BREAK_AFTER_DRIVE_S
        rest_of_shift = REST_AFTER_DRIVE_S - BREAK_AFTER_DRIVE_S
        if remaining <= rest_of_shift:
            return elapsed + remaining
        elapsed += rest_of_shift + REST_S
        remaining -= rest_of_shift


def elapsed_seconds(drive_s: float, hos: bool) -> float:
    return elapsed_with_hos(drive_s) if hos else drive_s
