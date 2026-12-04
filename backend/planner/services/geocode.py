"""Place search through Photon (https://photon.komoot.io), limited to North America."""

from __future__ import annotations

import requests
from django.conf import settings
from django.core.cache import cache

from .http import UpstreamError, session

NORTH_AMERICA_BBOX = "-170,14,-50,72"


def _label(props: dict) -> str:
    parts = [props.get("name")]
    for key in ("city", "state", "countrycode"):
        v = props.get(key)
        if v and v not in parts:
            parts.append(v)
    return ", ".join(p for p in parts if p)


def search(query: str, limit: int = 6) -> list[dict]:
    query = query.strip()
    key = f"geo:{query.lower()}:{limit}"
    hit = cache.get(key)
    if hit is not None:
        return hit
    try:
        resp = session.get(settings.PHOTON_URL, params={
            "q": query, "limit": limit, "bbox": NORTH_AMERICA_BBOX, "lang": "en",
        }, timeout=10)
        resp.raise_for_status()
    except requests.RequestException as exc:
        raise UpstreamError("Place search is unavailable right now.") from exc
    results, seen = [], set()
    for f in resp.json().get("features", []):
        label = _label(f["properties"])
        if not label or label in seen:
            continue
        seen.add(label)
        lon, lat = f["geometry"]["coordinates"]
        results.append({"label": label, "lat": lat, "lon": lon})
    cache.set(key, results, 24 * 60 * 60)
    return results
