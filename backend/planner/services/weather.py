"""Hourly forecasts from Open-Meteo (https://open-meteo.com/en/docs).

Units are requested directly in mph and inches, so no conversion is needed:
`wind_speed_unit=mph`, `precipitation_unit=inch` (snowfall is then reported in
inches of snow depth).

Quota: every location in a request counts as one call (600/min, 10,000/day
on the free tier). Callers keep the number of locations per plan bounded, and
results are cached per location and time window.
"""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import requests
from django.conf import settings
from django.core.cache import cache

from ..domain.geo import LatLon
from ..domain.weather_lookup import HourlySeries
from .http import UpstreamError, session

CHUNK = 100
CACHE_TTL_S = 60 * 60
HOURLY_VARS = "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall"


def _iso_hour(epoch: int) -> str:
    return datetime.fromtimestamp(epoch, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M")


def _cache_key(cell: LatLon, start: int, end: int) -> str:
    return f"wx:{cell[0]:.2f}:{cell[1]:.2f}:{start}:{end}"


def _parse(item: dict, start: int) -> HourlySeries:
    h = item["hourly"]
    rain = [None if (r is None or s is None) else r + s for r, s in zip(h["rain"], h["showers"])]
    return HourlySeries(
        start_epoch=start,
        wind_mph=h["wind_speed_10m"],
        gust_mph=h["wind_gusts_10m"],
        rain_in=rain,
        snow_in=h["snowfall"],
    )


def _fetch_chunk(cells: list[LatLon], start: int, end: int) -> list[HourlySeries]:
    params = {
        "latitude": ",".join(f"{c[0]:.2f}" for c in cells),
        "longitude": ",".join(f"{c[1]:.2f}" for c in cells),
        "hourly": HOURLY_VARS,
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timezone": "GMT",
        "start_hour": _iso_hour(start),
        "end_hour": _iso_hour(end),
    }
    for attempt in range(2):
        try:
            resp = session.get(settings.OPEN_METEO_URL, params=params, timeout=30)
        except requests.RequestException as exc:
            raise UpstreamError("The weather service could not be reached. Please retry.") from exc
        if resp.status_code == 429 and attempt == 0 and "Minutely" not in resp.text:
            time.sleep(2)  # transient; a minutely-quota 429 will not clear in 2 s
            continue
        if resp.status_code == 429:
            raise UpstreamError("The weather service rate limit was reached. Please retry in a minute.",
                                status=503)
        if not resp.ok:
            try:
                reason = resp.json().get("reason", f"HTTP {resp.status_code}")
            except ValueError:
                reason = f"HTTP {resp.status_code}"
            raise UpstreamError(f"The weather service failed: {reason}")
        data = resp.json()
        items = data if isinstance(data, list) else [data]  # one location -> object
        return [_parse(item, start) for item in items]
    raise AssertionError("unreachable")


def fetch(cells: list[LatLon], start_epoch: int, end_epoch: int) -> dict[LatLon, HourlySeries]:
    """Hourly series for each cell, from `start_epoch` to `end_epoch` inclusive
    (both on the hour, UTC)."""
    out: dict[LatLon, HourlySeries] = {}
    keys = {c: _cache_key(c, start_epoch, end_epoch) for c in cells}
    cached = cache.get_many(list(keys.values()))
    missing = []
    for c in cells:
        hit = cached.get(keys[c])
        if hit is not None:
            out[c] = hit
        else:
            missing.append(c)

    chunks = [missing[i:i + CHUNK] for i in range(0, len(missing), CHUNK)]
    if chunks:
        with ThreadPoolExecutor(max_workers=3) as pool:
            results = list(pool.map(lambda ch: _fetch_chunk(ch, start_epoch, end_epoch), chunks))
        fresh = {}
        for chunk, series_list in zip(chunks, results):
            for c, s in zip(chunk, series_list):
                out[c] = s
                fresh[keys[c]] = s
        cache.set_many(fresh, CACHE_TTL_S)
    return out
