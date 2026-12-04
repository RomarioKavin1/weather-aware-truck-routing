"""Choosing a later departure that makes the trip safer.

Each candidate departure (1, 2, … h after the requested one) is represented by
the best route at that time, as ranked by `recommend.rank`. Candidates are
compared on the safety part of the ranking key only; travel time is ignored,
because the question is "is it safer to wait?", not "which route is faster?".

A candidate is suggested only when it is strictly safer than leaving as
planned. Average-risk differences under `AVG_RISK_TOLERANCE` are treated as
noise, so the driver is never told to wait for a marginal change. Among
candidates that are equally safe, the earliest one wins.
"""

from __future__ import annotations

from .recommend import RouteScore

AVG_RISK_TOLERANCE = 0.05


def safety_key(s: RouteScore) -> tuple:
    return (s.no_travel_mi, s.unknown_mi, s.severe_mi, s.high_mi, round(s.avg_risk, 2))


def safer(a: RouteScore, b: RouteScore) -> bool:
    """True if `a` is strictly safer than `b`."""
    ka, kb = safety_key(a), safety_key(b)
    if ka[:4] != kb[:4]:
        return ka[:4] < kb[:4]
    return round(kb[4] - ka[4], 2) >= AVG_RISK_TOLERANCE


def pick_departure(base: RouteScore, candidates: list[tuple[int, RouteScore]]) -> tuple[int, RouteScore] | None:
    """`candidates`: (delay_h, best route at that departure). Returns the earliest
    of the safest candidates, or None if none is strictly safer than `base`."""
    better = [c for c in candidates if safer(c[1], base)]
    if not better:
        return None
    safest = min(better, key=lambda c: safety_key(c[1]))[1]
    return min((c for c in better if not safer(safest, c[1])), key=lambda c: c[0])


def _cut(label: str, before: float, after: float) -> str:
    if after == 0:
        return f"avoids {before:g} {label} miles"
    return f"cuts {label} miles from {before:g} to {after:g}"


def departure_reason(delay_h: int, cand: RouteScore, base: RouteScore, names: dict[str, str]) -> str:
    """Why waiting `delay_h` hours is safer, on the first criterion that differs."""
    lead = f"Leaving {delay_h} h later on {names[cand.route_id]}"
    if cand.no_travel_mi != base.no_travel_mi:
        return f"{lead} {_cut('No Travel', base.no_travel_mi, cand.no_travel_mi)}."
    if cand.unknown_mi != base.unknown_mi:
        return (f"{lead} has more of the trip covered by the forecast "
                f"({cand.unknown_mi:g} vs {base.unknown_mi:g} unassessed miles).")
    if cand.severe_mi != base.severe_mi:
        return f"{lead} {_cut('Severe', base.severe_mi, cand.severe_mi)}."
    if cand.high_mi != base.high_mi:
        return f"{lead} {_cut('High', base.high_mi, cand.high_mi)}."
    return f"{lead} lowers the average risk from {base.avg_risk:.2f} to {cand.avg_risk:.2f}."
