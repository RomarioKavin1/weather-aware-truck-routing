import pytest

from planner.domain.risk import Level, assess, classify_rain, classify_snow, classify_wind, level_only

L, M, H, S, N = Level.LOW, Level.MODERATE, Level.HIGH, Level.SEVERE, Level.NO_TRAVEL


@pytest.mark.parametrize("mph,expected", [
    (0, L), (24.99, L), (25, M), (34.99, M), (35, H), (44.99, H),
    (45, S), (54.99, S), (55, N), (80, N),
])
def test_wind_bands(mph, expected):
    assert classify_wind(mph) == expected


@pytest.mark.parametrize("inches,expected", [
    (0, L), (0.0999, L), (0.10, M), (0.2499, M), (0.25, H), (0.4999, H),
    (0.50, S), (0.99, S), (1.00, S),        # table says No Travel is "> 1.00"
    (1.0001, N), (2.5, N),
])
def test_rain_bands(inches, expected):
    assert classify_rain(inches) == expected


@pytest.mark.parametrize("inches,expected", [
    (0, L), (0.4999, L), (0.5, M), (0.9999, M), (1.0, H), (1.9999, H),
    (2.0, S), (3.0, S),                     # table says No Travel is "> 3.0"
    (3.0001, N),
])
def test_snow_bands(inches, expected):
    assert classify_snow(inches) == expected


@pytest.mark.parametrize("wind,weight,expected", [
    # >= 55 mph: No Travel for any load
    (55, 1_000, N),
    # 45–54 mph: No Travel only when strictly above 30,000 lb
    (45, 30_000, S), (45, 30_001, N), (54.9, 30_001, N), (54.9, 30_000, S),
    # 35–44 mph: Severe only when strictly above 40,000 lb
    (35, 40_000, H), (35, 40_001, S), (44.9, 40_001, S), (44.9, 40_000, H),
    # load rule does not apply outside its wind band
    (34.9, 80_000, M),
])
def test_load_rules(wind, weight, expected):
    assert assess(wind, 0, 0, weight).level == expected
    assert level_only(wind, 0, 0, weight) == expected


def test_worst_condition_wins():
    # moderate wind, high rain, severe snow -> severe
    a = assess(30, 0.3, 2.5, 10_000)
    assert a.level == S
    assert a.reasons == ["Snow 2.50 in/hr → Severe"]


def test_load_rule_never_lowers_level():
    # Snow already No Travel, wind+load would only make it Severe.
    assert assess(40, 0, 3.5, 45_000).level == N


def test_ties_report_every_factor():
    a = assess(36, 0.3, 0, 10_000)
    assert a.level == H
    assert len(a.reasons) == 2


def test_load_rule_reason_is_explicit():
    a = assess(47, 0, 0, 42_000)
    assert a.level == N
    assert a.reasons == ["Wind 47.0 mph + 42,000 lb load → No Travel (load rule)"]


def test_low_reason():
    assert assess(5, 0, 0, 40_000).reasons == ["All conditions below risk thresholds"]
