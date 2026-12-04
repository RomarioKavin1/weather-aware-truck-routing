import pytest

from planner.domain import eta, geo, sampling
from planner.domain.departure import departure_reason, pick_departure
from planner.domain.recommend import RouteScore, explain, rank, score_route
from planner.domain.risk import Level
from planner.domain.weather_lookup import HourlySeries, conditions_at

# ---------- sampling ----------


@pytest.mark.parametrize("total,interval,expected", [
    (100, 10, [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]),
    (100, 25, [0, 25, 50, 75, 100]),
    (100, 50, [0, 50, 100]),
    (103, 25, [0, 25, 50, 75, 100, 103]),
    (100.5, 25, [0, 25, 50, 75, 100.5]),  # sliver merged into destination
    (5, 25, [0, 5]),
])
def test_checkpoint_miles(total, interval, expected):
    assert sampling.checkpoint_miles(total, interval) == pytest.approx(expected)


def test_segments_cover_route_exactly():
    miles = sampling.checkpoint_miles(987.3, 25)
    segs = sampling.segments(miles)
    assert sum(s.length_mi for s in segs) == pytest.approx(987.3)
    assert segs[0].from_mile == 0 and segs[-1].to_mile == 987.3


# ---------- geo ----------


def test_point_at_mile_on_straight_line():
    line = [(40.0, -100.0), (40.0, -99.0), (40.0, -98.0)]
    cum = geo.cumulative_miles(line)
    mid = geo.point_at_mile(line, cum, cum[-1] / 2)
    assert mid[1] == pytest.approx(-99.0, abs=1e-6)


def test_overlap_ratio_identical_and_disjoint():
    a = [(40.0, -100.0 + i * 0.01) for i in range(200)]
    b = [(41.0, -100.0 + i * 0.01) for i in range(200)]
    assert geo.overlap_ratio(a, a) == pytest.approx(1.0)
    assert geo.overlap_ratio(a, b) == 0.0


def test_simplify_keeps_endpoints_and_drops_collinear():
    line = [(40.0, -100.0 + i * 0.001) for i in range(1000)]
    out = geo.simplify(line)
    assert out == [line[0], line[-1]]


# ---------- eta ----------


def test_profile_interpolates_between_maneuvers():
    p = eta.build_profile([(0, 0), (50, 3600), (60, 3600 + 1200)], total_mi=100, total_s=9600)
    assert p.drive_seconds_at(25) == pytest.approx(1800)
    assert p.drive_seconds_at(55) == pytest.approx(4200)
    assert p.drive_seconds_at(100) == pytest.approx(9600)


@pytest.mark.parametrize("drive_h,elapsed_h", [
    (5, 5), (8, 8), (9, 9.5), (11, 11.5), (12, 22.5), (22, 33), (23, 44),
])
def test_hours_of_service(drive_h, elapsed_h):
    assert eta.elapsed_with_hos(drive_h * 3600) == pytest.approx(elapsed_h * 3600)


# ---------- weather lookup ----------

T0 = 1_765_000_800  # some UTC hour


def _series(n=5):
    return HourlySeries(
        start_epoch=T0,
        wind_mph=[10.0 * i for i in range(n)],
        gust_mph=[None] * n,
        rain_in=[0.01 * i for i in range(n)],
        snow_in=[0.0] * n,
    )


def test_precip_uses_bucket_of_current_hour_and_wind_interpolates():
    c = conditions_at(_series(), T0 + 3600 + 20 * 60)  # 01:20 after start
    assert c.rain_in_hr == pytest.approx(0.02)          # bucket stamped 02:00
    assert c.wind_mph == pytest.approx(10 + 10 * (20 / 60))


def test_exactly_on_the_hour_uses_the_hour_ahead():
    c = conditions_at(_series(), T0 + 2 * 3600)
    assert c.rain_in_hr == pytest.approx(0.03)  # bucket 02:00-03:00, stamped 03:00
    assert c.wind_mph == pytest.approx(20)


def test_outside_forecast_is_unknown():
    assert conditions_at(_series(), T0 - 1) is None
    assert conditions_at(_series(3), T0 + 2 * 3600) is None  # needs the 03:00 bucket


# ---------- recommendation ----------

NAMES = {"A": "Route A", "B": "Route B", "C": "Route C"}


def _score(rid, duration, segs):
    return score_route(rid, duration, segs)


def test_severe_miles_beat_travel_time():
    a = _score("A", 1000, [(10, Level.SEVERE), (90, Level.LOW)])
    b = _score("B", 9000, [(100, Level.HIGH)])
    assert [s.route_id for s in rank([a, b])] == ["B", "A"]


def test_high_miles_then_average_then_time():
    a = _score("A", 1000, [(20, Level.HIGH), (80, Level.LOW)])
    b = _score("B", 2000, [(10, Level.HIGH), (90, Level.MODERATE)])
    assert rank([a, b])[0].route_id == "B"

    c = _score("C", 1000, [(100, Level.MODERATE)])
    d = _score("D", 2000, [(100, Level.LOW)])
    assert rank([c, d])[0].route_id == "D"

    e = _score("E", 2000, [(100, Level.LOW)])
    f = _score("F", 1000, [(100, Level.LOW)])
    assert rank([e, f])[0].route_id == "F"


def test_no_travel_ranks_last_even_with_no_severe():
    a = _score("A", 1000, [(1, Level.NO_TRAVEL), (99, Level.LOW)])
    b = _score("B", 5000, [(50, Level.SEVERE), (50, Level.HIGH)])
    assert rank([a, b])[0].route_id == "B"


def test_unknown_miles_excluded_from_average():
    s = _score("A", 1000, [(50, Level.HIGH), (50, None)])
    assert s.avg_risk == pytest.approx(2.0)
    assert s.miles_by_level["UNKNOWN"] == 50


def test_explanations_name_deciding_criterion():
    a = _score("A", 1000, [(42, Level.SEVERE), (58, Level.LOW)])
    b = _score("B", 1300, [(100, Level.LOW)])
    c = _score("C", 1000, [(100, Level.LOW)])
    ranked = rank([a, b, c])
    assert [s.route_id for s in ranked] == ["C", "B", "A"]
    lines = explain(ranked, NAMES)
    assert lines[0] == "Route C ties Route B on weather risk and is 5 min faster."
    assert lines[1] == "Route C has fewer Severe miles than Route A (0 vs 42)."


def test_all_no_travel_warning():
    a = _score("A", 1000, [(5, Level.NO_TRAVEL)])
    b = _score("B", 1000, [(9, Level.NO_TRAVEL)])
    lines = explain(rank([a, b]), NAMES)
    assert lines[0].startswith("Every route passes through No Travel")


def test_unknown_miles_rank_before_severe_and_high():
    a = _score("A", 1000, [(100, Level.MODERATE), (400, None)])
    b = _score("B", 1000, [(450, Level.LOW), (50, Level.HIGH)])
    assert rank([a, b])[0].route_id == "B"


def test_fewer_no_travel_wording():
    a = _score("A", 1000, [(10, Level.NO_TRAVEL)])
    b = _score("B", 1000, [(50, Level.NO_TRAVEL)])
    line = explain(rank([a, b]), NAMES)[1]
    assert line == "Route A has fewer No Travel miles than Route B (10 vs 50)."


def test_retrace_ratio_flags_out_and_back_spur():
    straight = [(40.0, -100.0 + i * 0.01) for i in range(300)]
    spur = [(40.0 + i * 0.01, -98.5) for i in range(1, 40)]
    with_spur = straight[:150] + spur + spur[::-1] + straight[150:]
    assert geo.retrace_ratio(straight) == 0
    assert geo.retrace_ratio(with_spur) > 0.2


# ---------- departure suggestion ----------

def _safety(rid="A", nt=0.0, sev=0.0, high=0.0, avg=0.0, unknown=0.0):
    s = RouteScore(route_id=rid, duration_s=3600)
    s.miles_by_level.update({"NO_TRAVEL": nt, "SEVERE": sev, "HIGH": high, "UNKNOWN": unknown})
    s.avg_risk = avg
    return s


def test_pick_departure_none_when_nothing_is_safer():
    base = _safety(sev=10)
    assert pick_departure(base, [(1, _safety(sev=10)), (2, _safety(sev=12))]) is None


def test_pick_departure_earliest_of_the_safest():
    base = _safety(nt=50)
    cands = [(1, _safety(nt=20)), (2, _safety(sev=5)), (3, _safety(high=5)), (4, _safety(high=5)), (5, _safety(high=9))]
    assert pick_departure(base, cands)[0] == 3


def test_pick_departure_ignores_small_avg_risk_gains():
    base = _safety(high=10, avg=1.20)
    assert pick_departure(base, [(1, _safety(high=10, avg=1.16))]) is None
    assert pick_departure(base, [(1, _safety(high=10, avg=1.15))])[0] == 1
    # Within the tolerance of the safest candidate counts as equally safe: the earlier one wins.
    assert pick_departure(base, [(2, _safety(high=10, avg=1.10)), (6, _safety(high=10, avg=1.08))])[0] == 2


def test_pick_departure_unknown_miles_count_against():
    base = _safety(sev=5)
    assert pick_departure(base, [(1, _safety(unknown=40))]) is None


def test_departure_reason_wording():
    names = {"A": "Route A", "B": "Route B"}
    base = _safety("B", nt=50)
    assert departure_reason(3, _safety("A"), base, names) == "Leaving 3 h later on Route A avoids 50 No Travel miles."
    assert departure_reason(1, _safety("B", nt=20), base, names) == \
        "Leaving 1 h later on Route B cuts No Travel miles from 50 to 20."
    assert "average risk from 1.20 to 1.00" in departure_reason(2, _safety(avg=1.0), _safety(avg=1.2), names)
