"""End-to-end API test with recorded routing data and synthetic weather.

No network: Valhalla answers from a recorded Chicago→Denver response and
Open-Meteo answers with a deterministic synthetic forecast in which the
western half of the trip has 40 mph wind.
"""

import json
import re
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest
import responses
from django.core.cache import cache
from django.test import Client

FIXTURES = Path(__file__).parent / "fixtures"
VALHALLA = re.compile(r"https://valhalla1\.openstreetmap\.de/route")
OPEN_METEO = re.compile(r"https://api\.open-meteo\.com/v1/forecast.*")


def _weather_callback(request):
    q = parse_qs(urlparse(request.url).query)
    lats = [float(x) for x in q["latitude"][0].split(",")]
    lons = [float(x) for x in q["longitude"][0].split(",")]
    start = datetime.fromisoformat(q["start_hour"][0])
    end = datetime.fromisoformat(q["end_hour"][0])
    n = int((end - start).total_seconds() // 3600) + 1
    items = []
    for lat, lon in zip(lats, lons):
        windy = lon < -98  # west of central Nebraska
        items.append({"latitude": lat, "longitude": lon, "hourly": {
            "time": [], "wind_speed_10m": [40.0 if windy else 10.0] * n,
            "wind_gusts_10m": [55.0 if windy else 15.0] * n,
            "rain": [0.0] * n, "showers": [0.0] * n, "snowfall": [0.0] * n,
        }})
    body = items if len(items) > 1 else items[0]
    return 200, {}, json.dumps(body)


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()


@pytest.fixture
def mocked():
    with responses.RequestsMock(assert_all_requests_are_fired=False) as rsps:
        rsps.add(responses.POST, VALHALLA, body=(FIXTURES / "valhalla_chicago_denver.json").read_text(),
                 content_type="application/json")
        rsps.add_callback(responses.GET, OPEN_METEO, callback=_weather_callback)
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
