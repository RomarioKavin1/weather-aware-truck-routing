"""End-to-end API test with recorded routing data and synthetic weather.

No network: Valhalla answers from a recorded Chicago→Denver response and
Open-Meteo answers with a deterministic synthetic forecast in which the
western half of the trip has 40 mph wind.
"""

import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from zoneinfo import ZoneInfo

import pytest
import responses
from django.core.cache import cache
from django.test import Client

FIXTURES = Path(__file__).parent / "fixtures"
VALHALLA = re.compile(r"https://valhalla1\.openstreetmap\.de/route")
OPEN_METEO = re.compile(r"https://api\.open-meteo\.com/v1/forecast.*")


def _make_weather(rain_at=lambda stamp_epoch: 0.0, windy_west=True):
    """Open-Meteo stand-in. `rain_at(epoch)` gives the rain (in/hr) for the hourly
    value stamped at `epoch`, i.e. the hour ending then."""
    def callback(request):
        q = parse_qs(urlparse(request.url).query)
        lats = [float(x) for x in q["latitude"][0].split(",")]
        lons = [float(x) for x in q["longitude"][0].split(",")]
        start = datetime.fromisoformat(q["start_hour"][0]).replace(tzinfo=timezone.utc)
        end = datetime.fromisoformat(q["end_hour"][0]).replace(tzinfo=timezone.utc)
        n = int((end - start).total_seconds() // 3600) + 1
        rain = [rain_at(start.timestamp() + i * 3600) for i in range(n)]
        items = []
        for lat, lon in zip(lats, lons):
            windy = windy_west and lon < -98  # west of central Nebraska
            items.append({"latitude": lat, "longitude": lon, "hourly": {
                "time": [], "wind_speed_10m": [40.0 if windy else 10.0] * n,
                "wind_gusts_10m": [55.0 if windy else 15.0] * n,
                "rain": rain, "showers": [0.0] * n, "snowfall": [0.0] * n,
            }})
        body = items if len(items) > 1 else items[0]
        return 200, {}, json.dumps(body)
    return callback


_weather_callback = _make_weather()


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()


def _mock(weather_callback):
    rsps = responses.RequestsMock(assert_all_requests_are_fired=False)
    rsps.add(responses.POST, VALHALLA, body=(FIXTURES / "valhalla_chicago_denver.json").read_text(),
             content_type="application/json")
    rsps.add_callback(responses.GET, OPEN_METEO, callback=weather_callback)
    return rsps


@pytest.fixture
def mocked():
    with _mock(_weather_callback) as rsps:
        yield rsps


def _payload(**overrides):
    dep = (datetime.now() + timedelta(hours=3)).strftime("%Y-%m-%dT%H:00")
    body = {
        "origin": {"lat": 41.88, "lon": -87.63, "label": "Chicago, IL"},
        "destination": {"lat": 39.74, "lon": -104.99, "label": "Denver, CO"},
        "departure_local": dep, "weight_lb": 42_000, "interval_mi": 25,
    }
    body.update(overrides)
    return body


def _post(body):
    return Client().post("/api/plan", data=json.dumps(body), content_type="application/json")


def test_plan_end_to_end(mocked):
    body = _payload()
    resp = _post(body)
    assert resp.status_code == 200, resp.content
    d = resp.json()
    assert len(d["routes"]) == 3
    assert sum(r["recommended"] for r in d["routes"]) == 1
    assert [r["rank"] for r in d["routes"]] == [1, 2, 3]
    assert d["meta"]["weather_locations"] <= 450

    route = d["routes"][0]
    total = sum(s["to_mile"] - s["from_mile"] for s in route["segments"])
    assert total == pytest.approx(route["distance_mi"], abs=0.1)
    # 40 mph wind with a 42,000 lb load is escalated to Severe by the load rule.
    west = [c for c in route["checkpoints"] if c["lon"] < -99]
    assert west and all(c["level"] == "SEVERE" for c in west)
    assert any("load rule" in r for r in west[0]["reasons"])
    # ETAs increase along the route.
    hours = [c["hours_from_departure"] for c in route["checkpoints"]]
    assert hours == sorted(hours) and hours[0] == 0

    assert d["departure_local_iso"] == body["departure_local"]

    hm = d["heatmap"]
    assert hm["hours"] == 48
    assert all(len(c["r"]) == 49 for c in hm["cells"])


def test_lighter_load_is_only_high(mocked):
    d = _post(_payload(weight_lb=40_000)).json()
    levels = {c["level"] for r in d["routes"] for c in r["checkpoints"]}
    assert "SEVERE" not in levels and "HIGH" in levels


def test_hos_makes_trip_longer(mocked):
    plain = _post(_payload()).json()["routes"][0]
    with_hos = _post(_payload(hos=True)).json()["routes"][0]
    assert with_hos["elapsed_s"] > plain["elapsed_s"] + 10 * 3600


def test_missing_departure_means_now(mocked):
    body = _payload()
    del body["departure_local"]
    d = _post(body).json()
    dep = datetime.fromisoformat(d["departure_utc"].replace("Z", "+00:00"))
    assert abs((dep - datetime.now(dep.tzinfo)).total_seconds()) < 6 * 60


@pytest.mark.parametrize("override,field", [
    ({"weight_lb": 500}, "weight_lb"),
    ({"interval_mi": 30}, "interval_mi"),
    ({"departure_local": "2020-01-01T08:00"}, "departure_local"),
    ({"destination": {"lat": 41.881, "lon": -87.631}}, "destination"),
    ({"departure_local": (datetime.now() + timedelta(days=8)).strftime("%Y-%m-%dT%H:00")}, "departure_local"),
])
def test_validation(override, field):
    resp = _post(_payload(**override))
    assert resp.status_code == 400
    assert field in resp.json()


# ---------- departure advice ----------

NO_TRAVEL_RAIN = 1.5  # in/hr, above the 1.00 No Travel threshold


def _dep_epoch(body) -> float:
    return datetime.fromisoformat(body["departure_local"]).replace(tzinfo=ZoneInfo("America/Chicago")).timestamp()


def test_advice_suggests_waiting_out_the_rain():
    body = _payload()
    dep = _dep_epoch(body)
    # Heavy rain everywhere for the first 3 hours after the requested departure.
    with _mock(_make_weather(lambda t: NO_TRAVEL_RAIN if dep < t <= dep + 3 * 3600 else 0.0)):
        d = _post(body).json()
    assert d["all_no_travel"]
    advice = d["departure_advice"]
    assert len(advice["by_hour"]) == 25
    assert advice["by_hour"][0]["no_travel_mi"] > 0
    s = advice["suggested"]
    # Leaving at +3 h, the truck is at the origin as the rain ends. Earlier, it drives into it.
    assert s["delay_h"] == 3
    assert advice["by_hour"][3]["no_travel_mi"] == 0 and s["miles_by_level"]["NO_TRAVEL"] == 0
    assert all(h["no_travel_mi"] > 0 for h in advice["by_hour"][:3])
    assert "avoids" in s["reason"] and "No Travel" in s["reason"]
    later = datetime.fromisoformat(body["departure_local"]) + timedelta(hours=3)
    assert s["departure_local_iso"] == later.strftime("%Y-%m-%dT%H:%M")


def test_no_advice_in_calm_weather():
    with _mock(_make_weather(windy_west=False)):
        d = _post(_payload()).json()
    assert d["departure_advice"] is None


def test_no_suggestion_when_rain_never_stops():
    with _mock(_make_weather(lambda t: NO_TRAVEL_RAIN)):
        d = _post(_payload()).json()
    advice = d["departure_advice"]
    assert advice["suggested"] is None
    assert len(advice["by_hour"]) == 25
    assert all(h["worst_level"] == "NO_TRAVEL" for h in advice["by_hour"])
