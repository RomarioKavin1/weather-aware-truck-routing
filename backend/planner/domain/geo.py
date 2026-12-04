"""Small geometry helpers. Coordinates are (lat, lon) tuples in degrees."""

from __future__ import annotations

import math
from bisect import bisect_right

EARTH_RADIUS_MI = 3958.8
METERS_PER_MILE = 1609.344

LatLon = tuple[float, float]


def haversine_mi(a: LatLon, b: LatLon) -> float:
    lat1, lon1 = map(math.radians, a)
    lat2, lon2 = map(math.radians, b)
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * EARTH_RADIUS_MI * math.asin(min(1.0, math.sqrt(h)))


def cumulative_miles(coords: list[LatLon]) -> list[float]:
    out = [0.0]
    for i in range(1, len(coords)):
        out.append(out[-1] + haversine_mi(coords[i - 1], coords[i]))
    return out


def point_at_mile(coords: list[LatLon], cum: list[float], mile: float) -> LatLon:
    """Linear interpolation of the position `mile` miles along the polyline."""
    if mile <= 0:
        return coords[0]
    if mile >= cum[-1]:
        return coords[-1]
    i = bisect_right(cum, mile) - 1
    seg = cum[i + 1] - cum[i]
    f = 0.0 if seg == 0 else (mile - cum[i]) / seg
    (la1, lo1), (la2, lo2) = coords[i], coords[i + 1]
    return (la1 + (la2 - la1) * f, lo1 + (lo2 - lo1) * f)


def bearing_deg(a: LatLon, b: LatLon) -> float:
    lat1, lon1 = map(math.radians, a)
    lat2, lon2 = map(math.radians, b)
    dlon = lon2 - lon1
    x = math.sin(dlon) * math.cos(lat2)
    y = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def destination_point(origin: LatLon, bearing: float, distance_mi: float) -> LatLon:
    lat1, lon1 = map(math.radians, origin)
    brng = math.radians(bearing)
    d = distance_mi / EARTH_RADIUS_MI
    lat2 = math.asin(math.sin(lat1) * math.cos(d) + math.cos(lat1) * math.sin(d) * math.cos(brng))
    lon2 = lon1 + math.atan2(math.sin(brng) * math.sin(d) * math.cos(lat1),
                             math.cos(d) - math.sin(lat1) * math.sin(lat2))
    return (math.degrees(lat2), (math.degrees(lon2) + 540) % 360 - 180)


def resample(coords: list[LatLon], cum: list[float], step_mi: float) -> list[LatLon]:
    """Points every `step_mi` along the line, always including both ends."""
    total = cum[-1]
    n = max(1, int(total // step_mi))
    pts = [point_at_mile(coords, cum, i * step_mi) for i in range(n + 1)]
    if total - n * step_mi > 1e-6:
        pts.append(coords[-1])
    return pts


class _GridIndex:
    """Bucket points into ~cell-sized squares for fast "is anything near" checks."""

    def __init__(self, points: list[LatLon], cell_deg: float):
        self.cell = cell_deg
        self.buckets: dict[tuple[int, int], list[LatLon]] = {}
        for p in points:
            self.buckets.setdefault(self._key(p), []).append(p)

    def _key(self, p: LatLon) -> tuple[int, int]:
        return (math.floor(p[0] / self.cell), math.floor(p[1] / self.cell))

    def any_within(self, p: LatLon, radius_mi: float) -> bool:
        ki, kj = self._key(p)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for q in self.buckets.get((ki + di, kj + dj), ()):
                    if haversine_mi(p, q) <= radius_mi:
                        return True
        return False


def overlap_ratio(candidate: list[LatLon], existing: list[LatLon],
                  sample_mi: float = 1.0, tolerance_mi: float = 0.6) -> float:
    """Share of `candidate` (sampled every `sample_mi`) lying within
    `tolerance_mi` of `existing`."""
    cand = resample(candidate, cumulative_miles(candidate), sample_mi)
    ex = resample(existing, cumulative_miles(existing), 0.25)
    index = _GridIndex(ex, cell_deg=0.02)
    hits = sum(1 for p in cand if index.any_within(p, tolerance_mi))
    return hits / len(cand)


def retrace_ratio(coords: list[LatLon], sample_mi: float = 0.5, tolerance_mi: float = 0.3,
                  min_gap_mi: float = 3.0) -> float:
    """Share of the route that runs back over another part of itself
    (a point within `tolerance_mi` of a point at least `min_gap_mi` further
    along). Out-and-back spurs score high; normal routes score ~0."""
    pts = resample(coords, cumulative_miles(coords), sample_mi)
    gap = int(min_gap_mi / sample_mi)
    cell = 0.01
    buckets: dict[tuple[int, int], list[int]] = {}
    for i, p in enumerate(pts):
        buckets.setdefault((math.floor(p[0] / cell), math.floor(p[1] / cell)), []).append(i)
    hits = 0
    for i, p in enumerate(pts):
        ki, kj = math.floor(p[0] / cell), math.floor(p[1] / cell)
        if any(abs(i - j) > gap and haversine_mi(p, pts[j]) <= tolerance_mi
               for di in (-1, 0, 1) for dj in (-1, 0, 1)
               for j in buckets.get((ki + di, kj + dj), ())):
            hits += 1
    return hits / len(pts)


def simplify(coords: list[LatLon], tolerance_m: float = 25.0) -> list[LatLon]:
    """Iterative Douglas–Peucker on a local equirectangular projection."""
    if len(coords) < 3:
        return list(coords)
    lat0 = math.radians(sum(c[0] for c in coords) / len(coords))
    kx = 111_320.0 * math.cos(lat0)
    ky = 110_540.0
    xy = [(c[1] * kx, c[0] * ky) for c in coords]
    keep = [False] * len(coords)
    keep[0] = keep[-1] = True
    stack = [(0, len(coords) - 1)]
    tol2 = tolerance_m ** 2
    while stack:
        s, e = stack.pop()
        (x1, y1), (x2, y2) = xy[s], xy[e]
        dx, dy = x2 - x1, y2 - y1
        norm = dx * dx + dy * dy
        best, best_i = -1.0, -1
        for i in range(s + 1, e):
            px, py = xy[i]
            if norm == 0:
                d2 = (px - x1) ** 2 + (py - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / norm))
                d2 = (px - x1 - t * dx) ** 2 + (py - y1 - t * dy) ** 2
            if d2 > best:
                best, best_i = d2, i
        if best > tol2:
            keep[best_i] = True
            stack.append((s, best_i))
            stack.append((best_i, e))
    return [c for c, k in zip(coords, keep) if k]
