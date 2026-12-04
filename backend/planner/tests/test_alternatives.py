"""Via-point synthesis when the routing engine returns fewer than 3 routes."""

import pytest

from planner.domain import geo
from planner.domain.eta import build_profile
from planner.services import alternatives
from planner.services.routing import RawRoute

ORIGIN, DEST = (40.0, -100.0), (40.0, -95.0)


def _route(points, hours):
    coords = []
    for a, b in zip(points, points[1:]):
        coords += [(a[0] + (b[0] - a[0]) * t / 50, a[1] + (b[1] - a[1]) * t / 50) for t in range(50)]
    coords.append(points[-1])
    cum = geo.cumulative_miles(coords)
    return RawRoute(coords, cum, hours * 3600, build_profile([], cum[-1], hours * 3600))


def _fake_fetch(points, weight_lb, alternates=0):
    if len(points) == 2:
        return [_route([ORIGIN, DEST], 4)]
    via = points[1]
    # A huge detour for one side, a reasonable one for the other.
    if via[0] > 41.2:
        return [_route([ORIGIN, (44.0, -97.5), DEST], 9)]
    return [_route([ORIGIN, via, DEST], 4.6)]


def test_generates_distinct_alternatives(monkeypatch):
    monkeypatch.setattr(alternatives, "fetch_routes", _fake_fetch)
    cands, warnings = alternatives.get_routes(ORIGIN, DEST, 40_000)
    assert len(cands) == 3
    assert [c.source for c in cands] == ["provider", "generated", "generated"]
    for i, a in enumerate(cands):
        assert a.route.drive_s <= 4 * 3600 * alternatives.MAX_DURATION_RATIO
        for b in cands[i + 1:]:
            assert geo.overlap_ratio(a.route.coords, b.route.coords) <= alternatives.MAX_OVERLAP
    assert any("generated" in w for w in warnings)


def test_reports_when_fewer_than_three_exist(monkeypatch):
    monkeypatch.setattr(alternatives, "fetch_routes",
                        lambda points, w, alternates=0: [_route([ORIGIN, DEST], 4)])
    cands, warnings = alternatives.get_routes(ORIGIN, DEST, 40_000)
    assert len(cands) == 1
    assert any("Only 1" in w for w in warnings)


def test_via_point_is_perpendicular_offset():
    via = alternatives.via_point(ORIGIN, DEST, 0.5, 0.12, +1)
    total = geo.haversine_mi(ORIGIN, DEST)
    mid = geo.destination_point(ORIGIN, geo.bearing_deg(ORIGIN, DEST), total / 2)
    assert geo.haversine_mi(mid, via) == pytest.approx(total * 0.12, rel=0.01)
