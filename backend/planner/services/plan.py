"""The plan pipeline: routes → checkpoints + ETAs → weather → risk → ranking → heatmap."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from zoneinfo import ZoneInfo

from timezonefinder import TimezoneFinder

from ..domain import eta, geo, sampling
from ..domain.departure import departure_reason, pick_departure
from ..domain.recommend import RouteScore, explain, rank, score_route
from ..domain.risk import Assessment, Level, assess, level_only
from ..domain.weather_lookup import HOUR, Conditions, HourlySeries, conditions_at
from . import alternatives, heatmap, weather

ROUTE_IDS = "ABC"
LOCATION_BUDGET = 300          # Open-Meteo locations per plan (free tier: 600/min)
HEATMAP_MAX_CELLS = 160
CHECKPOINT_SNAP_DEG = (0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5)
FORECAST_HORIZON_S = 15 * 24 * HOUR  # stay inside Open-Meteo's 16-day horizon
TRACK_STEP_MI = 2.0
MAX_DEPARTURE_DAYS = 7
ADVICE_HOURS = 24              # later departures considered for the suggestion
DAY = 24 * HOUR


@dataclass
class PlanRequest:
    origin: geo.LatLon
    origin_label: str
    destination: geo.LatLon
    destination_label: str
    departure_local: datetime  # naive, origin-local wall clock
    weight_lb: float
    interval_mi: int
    hos: bool


@lru_cache(maxsize=1)
def _tzf() -> TimezoneFinder:
    return TimezoneFinder()


def tz_at(point: geo.LatLon) -> str:
    return _tzf().timezone_at(lat=point[0], lng=point[1]) or "UTC"


def _snap(p: geo.LatLon, size: float) -> geo.LatLon:
    return (round(round(p[0] / size) * size, 4), round(round(p[1] / size) * size, 4))


def _iso(epoch: float) -> str:
    return datetime.fromtimestamp(round(epoch), tz=timezone.utc).isoformat().replace("+00:00", "Z")


def _local(epoch: float, tz: str, prefix: str) -> dict:
    dt = datetime.fromtimestamp(epoch, tz=ZoneInfo(tz))
    return {f"{prefix}_local": dt.strftime("%a %d %b %H:%M"), f"{prefix}_tz": dt.strftime("%Z")}


def _r(v, nd=2):
    return None if v is None else round(v, nd)


@dataclass
class RouteAssessment:
    score: RouteScore
    checkpoints: list[tuple[Conditions | None, Assessment | None]]  # per checkpoint; None = no forecast
    segments: list[dict]


def assess_route(route: dict, offset_s: float, series: dict[geo.LatLon, HourlySeries],
                 snap_deg: float, weight_lb: float) -> RouteAssessment:
    """Risk along one route (as built in step 2 of `build_plan`) for a departure
    `offset_s` seconds after the requested one. Routes don't depend on departure
    time, so only the checkpoint times shift; elapsed times stay the same."""
    checkpoints: list[tuple[Conditions | None, Assessment | None]] = []
    levels: list[Level | None] = []
    for cp in route["cps"]:
        cond = conditions_at(series[_snap(cp["point"], snap_deg)], cp["epoch"] + offset_s)
        a = None if cond is None else assess(cond.wind_mph, cond.rain_in_hr, cond.snow_in_hr, weight_lb)
        checkpoints.append((cond, a))
        levels.append(a.level if a else None)
    seg_levels = []
    segments = []
    for seg in sampling.segments(route["miles"]):
        ends = [lv for lv in (levels[seg.start_index], levels[seg.start_index + 1]) if lv is not None]
        lv = max(ends) if ends else None
        seg_levels.append((seg.length_mi, lv))
        segments.append({"from_mile": round(seg.from_mile, 2), "to_mile": round(seg.to_mile, 2),
                         "level": lv.name if lv is not None else "UNKNOWN"})
    return RouteAssessment(score_route(route["id"], route["elapsed_s"], seg_levels), checkpoints, segments)


def score_at(routes: list[dict], offset_s: float, series: dict[geo.LatLon, HourlySeries],
             snap_deg: float, weight_lb: float) -> list[RouteScore]:
    """Scores of every route for a departure `offset_s` seconds after the requested one."""
    return [assess_route(r, offset_s, series, snap_deg, weight_lb).score for r in routes]


def build_plan(req: PlanRequest) -> dict:
    origin_tz = tz_at(req.origin)
    departure = req.departure_local.replace(tzinfo=ZoneInfo(origin_tz))
    dep_epoch = departure.timestamp()

    # 1. Routes (provider alternatives + generated via-point detours).
    candidates, warnings = alternatives.get_routes(req.origin, req.destination, req.weight_lb)

    # 2. Checkpoints and ETAs for each route.
    routes = []
    for rid, cand in zip(ROUTE_IDS, candidates):
        r = cand.route
        miles = sampling.checkpoint_miles(r.distance_mi, req.interval_mi)
        cps = []
        for m in miles:
            drive = r.profile.drive_seconds_at(m)
            cps.append({
                "mile": m,
                "point": geo.point_at_mile(r.coords, r.cum_mi, m),
                "epoch": dep_epoch + eta.elapsed_seconds(drive, req.hos),
            })
        total_elapsed = eta.elapsed_seconds(r.drive_s, req.hos)
        routes.append({"id": rid, "cand": cand, "miles": miles, "cps": cps,
                       "elapsed_s": total_elapsed, "arrival": dep_epoch + total_elapsed})

    # 3. Weather locations within budget: heatmap corridor + snapped checkpoints.
    hm_cells, cell_deg = heatmap.corridor_cells([r["cand"].route.coords for r in routes], HEATMAP_MAX_CELLS)
    snap_deg = CHECKPOINT_SNAP_DEG[-1]
    for snap_deg in CHECKPOINT_SNAP_DEG:
        cp_cells = {_snap(cp["point"], snap_deg) for r in routes for cp in r["cps"]}
        if len(cp_cells) + len(hm_cells) <= LOCATION_BUDGET:
            break
    if snap_deg > CHECKPOINT_SNAP_DEG[0]:
        warnings.append(f"Long trip: checkpoint weather is read from a {snap_deg}° grid to stay within "
                        f"the weather API quota.")

    # Fetch whole UTC days so plans with different departure times reuse the cache.
    # The window also covers departures up to ADVICE_HOURS later (same locations,
    # so no extra weather calls) for the departure-time suggestion.
    latest = max(max(r["arrival"] for r in routes) + ADVICE_HOURS * HOUR, dep_epoch + heatmap.HOURS * HOUR) + HOUR
    start = int((dep_epoch - HOUR) // DAY) * DAY
    end = int(math.ceil(latest / DAY)) * DAY - HOUR
    end = min(end, int(datetime.now(timezone.utc).timestamp() // DAY) * DAY + FORECAST_HORIZON_S - HOUR)
    series = weather.fetch(sorted(cp_cells | set(hm_cells)), start, end)

    # 4. Risk at each checkpoint, segment levels, scores.
    scores = []
    unknown_count = 0
    for r in routes:
        a = assess_route(r, 0, series, snap_deg, req.weight_lb)
        for cp, (cond, assessment) in zip(r["cps"], a.checkpoints):
            cp["cond"], cp["assessment"] = cond, assessment
            unknown_count += cond is None
        r["segments"] = a.segments
        r["score"] = a.score
        scores.append(a.score)
    if unknown_count:
        warnings.append(f"{unknown_count} checkpoint(s) fall outside the available forecast and are "
                        f"shown as Unknown (not counted as Low).")

    # 5. Rank and explain.
    ranked = rank(scores)
    rank_of = {s.route_id: i + 1 for i, s in enumerate(ranked)}
    names = {r["id"]: f"Route {r['id']}" for r in routes}
    best_id = ranked[0].route_id

    # 5b. If the recommended route still carries risk, would leaving later be safer?
    best = ranked[0]
    advice = None
    if best.no_travel_mi > 0 or best.severe_mi > 0 or best.high_mi > 0:
        advice = _departure_advice(routes, dep_epoch, origin_tz, series, snap_deg, req.weight_lb, best, names)

    # 6. Heatmap values: hours 0..48 from departure.
    hm = []
    for cell in hm_cells:
        s = series.get(cell)
        rr, ww, pp, ss = [], [], [], []
        for h in range(heatmap.HOURS + 1):
            c = conditions_at(s, dep_epoch + h * HOUR) if s else None
            if c is None:
                rr.append(-1); ww.append(None); pp.append(None); ss.append(None)
            else:
                rr.append(int(level_only(c.wind_mph, c.rain_in_hr, c.snow_in_hr, req.weight_lb)))
                ww.append(round(c.wind_mph, 1)); pp.append(round(c.rain_in_hr, 3)); ss.append(round(c.snow_in_hr, 3))
        hm.append({"lat": cell[0], "lon": cell[1], "r": rr, "w": ww, "p": pp, "s": ss})

    # 7. Response.
    out_routes = []
    fastest = min(r["elapsed_s"] for r in routes)
    for r in routes:
        raw = r["cand"].route
        score = r["score"]
        tags = []
        if r["elapsed_s"] == fastest:
            tags.append("Fastest")
        if r["cand"].source == "generated":
            tags.append("Generated alternative")
        track = []
        for m in [i * TRACK_STEP_MI for i in range(int(raw.distance_mi // TRACK_STEP_MI) + 1)] + [raw.distance_mi]:
            lat, lon = geo.point_at_mile(raw.coords, raw.cum_mi, m)
            track.append([round(lon, 5), round(lat, 5),
                          round(eta.elapsed_seconds(raw.profile.drive_seconds_at(m), req.hos)), round(m, 1)])
        checkpoints = []
        for cp in r["cps"]:
            tz = tz_at(cp["point"])
            c, a = cp["cond"], cp["assessment"]
            checkpoints.append({
                "mile": round(cp["mile"], 1),
                "lat": round(cp["point"][0], 5), "lon": round(cp["point"][1], 5),
                "eta_utc": _iso(cp["epoch"]),
                "hours_from_departure": round((cp["epoch"] - dep_epoch) / HOUR, 2),
                **_local(cp["epoch"], tz, "eta"),
                "wind_mph": _r(c and c.wind_mph, 1), "gust_mph": _r(c and c.gust_mph, 1),
                "rain_in_hr": _r(c and c.rain_in_hr, 3), "snow_in_hr": _r(c and c.snow_in_hr, 3),
                "level": a.level.name if a else "UNKNOWN",
                "reasons": a.reasons if a else ["No forecast available for this time"],
            })
        out_routes.append({
            "id": r["id"],
            "name": names[r["id"]],
            "source": r["cand"].source,
            "tags": tags,
            "geometry": [[round(lon, 5), round(lat, 5)] for lat, lon in geo.simplify(raw.coords)],
            "distance_mi": round(raw.distance_mi, 1),
            "drive_s": round(raw.drive_s),
            "elapsed_s": round(r["elapsed_s"]),
            "arrival_utc": _iso(r["arrival"]),
            **_local(r["arrival"], tz_at(req.destination), "arrival"),
            "summary": {
                "miles_by_level": {k: round(v, 1) for k, v in score.miles_by_level.items()},
                "avg_risk": round(score.avg_risk, 2),
                "max_level": max((s["level"] for s in r["segments"] if s["level"] != "UNKNOWN"),
                                 key=lambda n: Level[n], default="UNKNOWN"),
            },
            "rank": rank_of[r["id"]],
            "recommended": r["id"] == best_id,
            "checkpoints": checkpoints,
            "segments": r["segments"],
            "track": track,
        })
    out_routes.sort(key=lambda x: x["rank"])

    return {
        "request": {
            "origin": {"lat": req.origin[0], "lon": req.origin[1], "label": req.origin_label},
            "destination": {"lat": req.destination[0], "lon": req.destination[1], "label": req.destination_label},
            "weight_lb": req.weight_lb, "interval_mi": req.interval_mi, "hos": req.hos,
        },
        "departure_utc": _iso(dep_epoch),
        "departure_local_iso": req.departure_local.strftime("%Y-%m-%dT%H:%M"),
        "origin_tz": origin_tz,
        **_local(dep_epoch, origin_tz, "departure"),
        "recommended_route_id": best_id,
        "all_no_travel": ranked[0].no_travel_mi > 0,
        "explanation": explain(ranked, names),
        "departure_advice": advice,
        "routes": out_routes,
        "heatmap": {"start_utc": _iso(dep_epoch), "hours": heatmap.HOURS, "cell_deg": cell_deg, "cells": hm},
        "warnings": warnings,
        "meta": {"weather_locations": len(cp_cells | set(hm_cells)),
                 "sources": {"routing": "Valhalla (truck costing)", "weather": "Open-Meteo",
                             "geocoding": "Photon / OpenStreetMap"}},
    }


def _worst_level(score: RouteScore) -> str:
    known = [lv for lv in Level if score.miles_by_level[lv.name] > 0]
    return max(known).name if known else "UNKNOWN"


def _departure_advice(routes: list[dict], dep_epoch: float, origin_tz: str,
                      series: dict[geo.LatLon, HourlySeries], snap_deg: float, weight_lb: float,
                      base: RouteScore, names: dict[str, str]) -> dict:
    """Re-score every route for departures 1..ADVICE_HOURS h later, using the
    forecast already in memory, and suggest the earliest safest one."""
    tz = ZoneInfo(origin_tz)
    limit = datetime.now(timezone.utc).timestamp() + MAX_DEPARTURE_DAYS * DAY
    by_hour, candidates = [], []
    for h in range(ADVICE_HOURS + 1):
        epoch = dep_epoch + h * HOUR
        if epoch > limit:
            break
        best = base if h == 0 else rank(score_at(routes, h * HOUR, series, snap_deg, weight_lb))[0]
        by_hour.append({"delay_h": h, "route_id": best.route_id, "worst_level": _worst_level(best),
                        "no_travel_mi": best.no_travel_mi, "unknown_mi": best.unknown_mi,
                        "severe_mi": best.severe_mi, "high_mi": best.high_mi})
        # Skip the repeated hour when clocks fall back: its wall-clock time is ambiguous.
        local = datetime.fromtimestamp(epoch, tz).replace(tzinfo=None)
        if h > 0 and local.replace(tzinfo=tz).timestamp() == epoch:
            candidates.append((h, best))

    suggested = None
    pick = pick_departure(base, candidates)
    if pick:
        h, best = pick
        epoch = dep_epoch + h * HOUR
        suggested = {
            "delay_h": h,
            "departure_local_iso": datetime.fromtimestamp(epoch, tz).strftime("%Y-%m-%dT%H:%M"),
            **_local(epoch, origin_tz, "departure"),
            "route_id": best.route_id,
            "miles_by_level": {k: round(v, 1) for k, v in best.miles_by_level.items()},
            "reason": departure_reason(h, best, base, names),
        }
    return {"suggested": suggested, "by_hour": by_hour}


def departure_now(origin: geo.LatLon) -> datetime:
    """'Leave now': the next 5-minute mark on the origin's wall clock."""
    now = datetime.now(ZoneInfo(tz_at(origin))).replace(second=0, microsecond=0, tzinfo=None)
    return now + timedelta(minutes=5 - now.minute % 5)


def validate_departure(departure_local: datetime, origin: geo.LatLon) -> str | None:
    tz = ZoneInfo(tz_at(origin))
    dep = departure_local.replace(tzinfo=tz)
    now = datetime.now(tz)
    if dep < now - timedelta(minutes=15):
        return "Departure time is in the past."
    if dep > now + timedelta(days=MAX_DEPARTURE_DAYS):
        return f"Departure must be within the next {MAX_DEPARTURE_DAYS} days (reliable forecast range)."
    roundtrip = dep.astimezone(timezone.utc).astimezone(tz).replace(tzinfo=None)
    if roundtrip != departure_local:
        return "That local time does not exist at the origin (clocks spring forward). Pick another time."
    return None
