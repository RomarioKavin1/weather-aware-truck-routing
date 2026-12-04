"""Route scoring, ranking and the human-readable "why".

Ranking order (spec): fewest Severe miles, fewest High miles, lowest average
risk, shortest travel time. Two checks come first:
  * No Travel miles, so any route that passes through No Travel conditions
    ranks below every route that does not;
  * Unknown miles (no forecast at the time the truck gets there), so a route
    cannot win just because part of it could not be assessed.
Travel time is the trip's elapsed time (including rest breaks when enabled).

Miles are rounded to 0.1 mi and average risk to 0.01 before comparing, so
floating-point noise never decides a ranking.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .risk import Level

UNKNOWN = "UNKNOWN"
LEVEL_KEYS = [lvl.name for lvl in Level] + [UNKNOWN]


@dataclass
class RouteScore:
    route_id: str
    duration_s: float
    miles_by_level: dict[str, float] = field(default_factory=lambda: {k: 0.0 for k in LEVEL_KEYS})
    avg_risk: float = 0.0

    @property
    def no_travel_mi(self) -> float:
        return round(self.miles_by_level["NO_TRAVEL"], 1)

    @property
    def unknown_mi(self) -> float:
        return round(self.miles_by_level[UNKNOWN], 1)

    @property
    def severe_mi(self) -> float:
        return round(self.miles_by_level["SEVERE"], 1)

    @property
    def high_mi(self) -> float:
        return round(self.miles_by_level["HIGH"], 1)

    def key(self) -> tuple:
        return (self.no_travel_mi, self.unknown_mi, self.severe_mi, self.high_mi,
                round(self.avg_risk, 2), round(self.duration_s))


def score_route(route_id: str, duration_s: float,
                segment_levels: list[tuple[float, Level | None]]) -> RouteScore:
    """`segment_levels`: (length_mi, level or None for unknown) per segment."""
    score = RouteScore(route_id=route_id, duration_s=duration_s)
    known_mi = 0.0
    weighted = 0.0
    for length, level in segment_levels:
        key = UNKNOWN if level is None else level.name
        score.miles_by_level[key] += length
        if level is not None:
            known_mi += length
            weighted += int(level) * length
    score.avg_risk = weighted / known_mi if known_mi else 0.0
    return score


def rank(scores: list[RouteScore]) -> list[RouteScore]:
    return sorted(scores, key=lambda s: s.key())


def _fmt_duration(seconds: float) -> str:
    m = round(abs(seconds) / 60)
    return f"{m // 60} h {m % 60:02d} min" if m >= 60 else f"{m} min"


def deciding_reason(winner: RouteScore, other: RouteScore, names: dict[str, str]) -> str:
    w, o = names[winner.route_id], names[other.route_id]
    if winner.no_travel_mi != other.no_travel_mi:
        if winner.no_travel_mi == 0:
            return (f"{w} avoids No Travel conditions that {o} runs into "
                    f"({other.no_travel_mi:g} No Travel miles).")
        return (f"{w} has fewer No Travel miles than {o} "
                f"({winner.no_travel_mi:g} vs {other.no_travel_mi:g}).")
    if winner.unknown_mi != other.unknown_mi:
        return (f"{w} has more of its length covered by the forecast than {o} "
                f"({winner.unknown_mi:g} vs {other.unknown_mi:g} unassessed miles).")
    if winner.severe_mi != other.severe_mi:
        return f"{w} has fewer Severe miles than {o} ({winner.severe_mi:g} vs {other.severe_mi:g})."
    if winner.high_mi != other.high_mi:
        return (f"{w} ties {o} on Severe miles but has fewer High miles "
                f"({winner.high_mi:g} vs {other.high_mi:g}).")
    if round(winner.avg_risk, 2) != round(other.avg_risk, 2):
        return (f"{w} ties {o} on Severe and High miles but has a lower average risk "
                f"({winner.avg_risk:.2f} vs {other.avg_risk:.2f}).")
    diff = other.duration_s - winner.duration_s
    if round(diff) > 0:
        return f"{w} ties {o} on weather risk and is {_fmt_duration(diff)} faster."
    return f"{w} and {o} are equivalent on every criterion."


def explain(ranked: list[RouteScore], names: dict[str, str]) -> list[str]:
    if not ranked:
        return []
    best = ranked[0]
    lines = []
    if best.no_travel_mi > 0:
        lines.append("Every route passes through No Travel conditions at this departure time. "
                     "Consider delaying departure.")
    lines.extend(deciding_reason(best, other, names) for other in ranked[1:])
    return lines
