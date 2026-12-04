"""Truck routing through Valhalla (https://valhalla.github.io/valhalla/).

Valhalla's `truck` costing takes the vehicle weight (metric tons) and a top
speed, so durations are truck durations, not car durations. Each maneuver
carries its duration and the index of the shape point where it begins; we use
those as (mile, seconds) breakpoints for checkpoint ETAs.
"""

from __future__ import annotations

import hashlib
import json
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


def fetch_routes(points: list[geo.LatLon], weight_lb: float, alternates: int = 0) -> list[RawRoute]:
    """Route through `points` (first = origin, last = destination, any in
    between are pass-through via points)."""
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
            detail = resp.json().get("error", "no route found")
            raise UpstreamError(f"No truck route found: {detail}.", status=422)
        if resp.status_code == 429:
            raise UpstreamError("The routing service is busy. Please retry in a minute.", status=503)
        if not resp.ok:
            raise UpstreamError(f"The routing service failed (HTTP {resp.status_code}).")
        data = resp.json()
        cache.set(key, data, 60 * 60)

    trips = [data["trip"]] + [a["trip"] for a in data.get("alternates", [])]
    return [_parse_trip(t) for t in trips]
