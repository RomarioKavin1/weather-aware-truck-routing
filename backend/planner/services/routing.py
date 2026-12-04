"""Truck routing through Valhalla (https://valhalla.github.io/valhalla/).

Valhalla's `truck` costing takes the vehicle weight (metric tons) and a top
speed, so durations are truck durations, not car durations. Each maneuver
carries its duration and the index of the shape point where it begins; we use
those as (mile, seconds) breakpoints for checkpoint ETAs.
"""

from __future__ import annotations

import hashlib
import json
import math
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import polyline
import requests
from django.conf import settings
from django.core.cache import cache

from ..domain import geo
from ..domain.eta import TimeProfile, build_profile
from .http import UpstreamError, session

LB_PER_METRIC_TON = 2204.62
TRUCK_TOP_SPEED_KPH = 105  # ~65 mph

# The public Valhalla server rejects requests whose locations are more than
# 1,500 km (~932 mi) apart. Longer trips are routed as several legs joined
# end to end, split at points on a car route so they sit on major highways.
MAX_LEG_STRAIGHT_MI = 850
SPLIT_EVERY_ROAD_MI = 700


@dataclass
class RawRoute:
    coords: list[geo.LatLon]
    cum_mi: list[float]
    drive_s: float
    profile: TimeProfile

    @property
    def distance_mi(self) -> float:
        return self.cum_mi[-1]


def _parse_trip(trip: dict) -> RawRoute:
    coords: list[geo.LatLon] = []
    breakpoints: list[tuple[int, float]] = []  # (global shape index, cumulative seconds)
    t_offset = 0.0
    for leg in trip["legs"]:
        leg_coords = [tuple(p) for p in polyline.decode(leg["shape"], 6)]
        idx_offset = len(coords)
        if coords and leg_coords and coords[-1] == leg_coords[0]:
            leg_coords = leg_coords[1:]
            idx_offset -= 1
        coords.extend(leg_coords)
        t = t_offset
        for m in leg["maneuvers"]:
            breakpoints.append((m["begin_shape_index"] + idx_offset, t))
            t += m["time"]
        t_offset += leg["summary"]["time"]

    cum = geo.cumulative_miles(coords)
    profile = build_profile([(cum[min(i, len(cum) - 1)], s) for i, s in breakpoints],
                            total_mi=cum[-1], total_s=t_offset)
    return RawRoute(coords=coords, cum_mi=cum, drive_s=t_offset, profile=profile)


def _request(points: list[geo.LatLon], weight_lb: float, alternates: int) -> list[RawRoute]:
    """One Valhalla request. Points in between the ends are pass-through via points."""
    locations = []
    for i, (lat, lon) in enumerate(points):
        loc = {"lat": round(lat, 6), "lon": round(lon, 6)}
        if 0 < i < len(points) - 1:
            loc["type"] = "through"
        locations.append(loc)
    body = {
        "locations": locations,
        "costing": "truck",
        "costing_options": {"truck": {
            "weight": round(weight_lb / LB_PER_METRIC_TON, 2),
            "top_speed": TRUCK_TOP_SPEED_KPH,
        }},
        "units": "miles",
        "directions_type": "maneuvers",
    }
    if alternates:
        body["alternates"] = alternates

    key = "route:" + hashlib.sha1(json.dumps(body, sort_keys=True).encode()).hexdigest()
    data = cache.get(key)
    if data is None:
        try:
            resp = session.post(settings.VALHALLA_URL, json=body, timeout=30)
        except requests.RequestException as exc:
            raise UpstreamError("The routing service could not be reached. Please retry.") from exc
        if resp.status_code == 400:
            try:
                detail = resp.json().get("error", "no route found")
            except ValueError:
                detail = "no route found"
            raise UpstreamError(f"No truck route found: {detail}.", status=422)
        if resp.status_code == 429:
            raise UpstreamError("The routing service is busy. Please retry in a minute.", status=503)
        if not resp.ok:
            raise UpstreamError(f"The routing service failed (HTTP {resp.status_code}).")
        data = resp.json()
        cache.set(key, data, 60 * 60)

    trips = [data["trip"]] + [a["trip"] for a in data.get("alternates", [])]
    return [_parse_trip(t) for t in trips]


def _skeleton(a: geo.LatLon, b: geo.LatLon) -> list[geo.LatLon]:
    """A car route from the OSRM demo server, used only to place split points
    on major roads. Falls back to the straight line if OSRM is unavailable."""
    key = f"skeleton:{a[0]:.4f},{a[1]:.4f}:{b[0]:.4f},{b[1]:.4f}"
    hit = cache.get(key)
    if hit is not None:
        return hit
    url = f"{settings.OSRM_URL}/{a[1]:.5f},{a[0]:.5f};{b[1]:.5f},{b[0]:.5f}"
    try:
        resp = session.get(url, params={"overview": "simplified", "geometries": "polyline6"}, timeout=20)
        resp.raise_for_status()
        coords = [tuple(p) for p in polyline.decode(resp.json()["routes"][0]["geometry"], 6)]
    except (requests.RequestException, KeyError, IndexError, ValueError):
        total = geo.haversine_mi(a, b)
        bearing = geo.bearing_deg(a, b)
        coords = [geo.destination_point(a, bearing, total * i / 20) for i in range(20)] + [b]
    cache.set(key, coords, 24 * 60 * 60)
    return coords


def split_points(points: list[geo.LatLon]) -> list[geo.LatLon]:
    """Insert split points between any two consecutive points that are too far
    apart for one routing request."""
    out = [points[0]]
    for a, b in zip(points, points[1:]):
        if geo.haversine_mi(a, b) > MAX_LEG_STRAIGHT_MI:
            sk = _skeleton(a, b)
            cum = geo.cumulative_miles(sk)
            n = math.ceil(cum[-1] / SPLIT_EVERY_ROAD_MI)
            out.extend(geo.point_at_mile(sk, cum, cum[-1] * i / n) for i in range(1, n))
        out.append(b)
    return out


def concat(parts: list[RawRoute]) -> RawRoute:
    """Join consecutive route legs into one route."""
    coords: list[geo.LatLon] = []
    breakpoints: list[tuple[float, float]] = []
    mile_offset = time_offset = 0.0
    for part in parts:
        if coords:
            mile_offset += geo.haversine_mi(coords[-1], part.coords[0])
        coords.extend(part.coords if not coords or coords[-1] != part.coords[0] else part.coords[1:])
        breakpoints.extend((m + mile_offset, t + time_offset)
                           for m, t in zip(part.profile.miles, part.profile.seconds))
        mile_offset += part.distance_mi
        time_offset += part.drive_s
    cum = geo.cumulative_miles(coords)
    return RawRoute(coords=coords, cum_mi=cum, drive_s=time_offset,
                    profile=build_profile(breakpoints, total_mi=cum[-1], total_s=time_offset))


def fetch_routes(points: list[geo.LatLon], weight_lb: float, alternates: int = 0) -> list[RawRoute]:
    """Truck routes through `points` (first = origin, last = destination, any
    in between are pass-through via points), best first. With `alternates`,
    up to that many alternatives are returned as well."""
    expanded = split_points(points)
    if len(expanded) == len(points):
        return _request(points, weight_lb, alternates)

    pairs = list(zip(expanded, expanded[1:]))
    with ThreadPoolExecutor(max_workers=3) as pool:
        legs = list(pool.map(lambda ab: _request(list(ab), weight_lb, alternates), pairs))
    # k-th combined route = k-th alternative of every leg (or its best, if a leg has fewer).
    count = max(len(leg) for leg in legs) if alternates else 1
    return [concat([leg[min(k, len(leg) - 1)] for leg in legs]) for k in range(count)]
