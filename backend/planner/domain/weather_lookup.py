"""Pick the forecast values that apply when the truck reaches a point.

Open-Meteo hourly semantics (https://open-meteo.com/en/docs):
  * rain / showers / snowfall are sums over the hour *preceding* the timestamp,
  * wind_speed_10m is the value *at* the timestamp.

So for an ETA of 14:20 UTC the precipitation value is the one stamped 15:00
(it covers 14:00–15:00, the hour the truck is in), and wind is interpolated
between 14:00 and 15:00. An ETA of exactly 14:00 also uses the 15:00 value:
the truck is entering the 14:00–15:00 hour, not leaving the one before.
"""

from __future__ import annotations

from dataclasses import dataclass

HOUR = 3600


@dataclass(frozen=True)
class HourlySeries:
    start_epoch: int            # epoch seconds of the first hour (UTC, on the hour)
    wind_mph: list[float | None]
    gust_mph: list[float | None]
    rain_in: list[float | None]  # rain + showers, inches over the preceding hour
    snow_in: list[float | None]  # snowfall, inches over the preceding hour

    def __len__(self) -> int:
        return len(self.wind_mph)

    def index_of(self, epoch: int) -> int:
        return (epoch - self.start_epoch) // HOUR


@dataclass(frozen=True)
class Conditions:
    wind_mph: float
    gust_mph: float | None
    rain_in_hr: float
    snow_in_hr: float


def _get(values: list[float | None], i: int) -> float | None:
    if 0 <= i < len(values):
        return values[i]
    return None


def conditions_at(series: HourlySeries, epoch: float) -> Conditions | None:
    """Return conditions at `epoch`, or None if it is outside the forecast."""
    rel = epoch - series.start_epoch
    if rel < 0:
        return None
    i0 = int(rel // HOUR)
    frac = (rel - i0 * HOUR) / HOUR

    # Precipitation: the bucket stamped at the end of the hour the truck is in.
    bucket = i0 + 1
    rain = _get(series.rain_in, bucket)
    snow = _get(series.snow_in, bucket)

    w0, w1 = _get(series.wind_mph, i0), _get(series.wind_mph, i0 + 1)
    if w0 is None:
        return None
    wind = w0 if (frac == 0 or w1 is None) else w0 + (w1 - w0) * frac
    g0, g1 = _get(series.gust_mph, i0), _get(series.gust_mph, i0 + 1)
    gust = max(v for v in (g0, g1) if v is not None) if (g0 is not None or g1 is not None) else None

    if rain is None or snow is None:
        return None
    return Conditions(wind_mph=wind, gust_mph=gust, rain_in_hr=rain, snow_in_hr=snow)
