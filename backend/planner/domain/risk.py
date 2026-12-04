"""Weather risk classification for a single checkpoint.

Boundary convention (see README, "Interpretation"): each band's lower bound is
inclusive, except where the spec's table itself uses a strict ">" for
No Travel (rain > 1.00 in/hr, snow > 3.0 in/hr). Load thresholds are strict
("> 30,000 lb", "> 40,000 lb") exactly as written in the spec.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import IntEnum


class Level(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def label(self) -> str:
        return self.name.replace("_", " ").title()


# Each entry: (upper bound, level, upper bound inclusive?). Evaluated in order;
# the first band the value fits wins. Anything past the last band is NO_TRAVEL.
_WIND_BANDS = [(25, Level.LOW, False), (35, Level.MODERATE, False),
               (45, Level.HIGH, False), (55, Level.SEVERE, False)]
_RAIN_BANDS = [(0.10, Level.LOW, False), (0.25, Level.MODERATE, False),
               (0.50, Level.HIGH, False), (1.00, Level.SEVERE, True)]
_SNOW_BANDS = [(0.5, Level.LOW, False), (1.0, Level.MODERATE, False),
               (2.0, Level.HIGH, False), (3.0, Level.SEVERE, True)]

NO_TRAVEL_WIND_MPH = 55
HEAVY_LOAD_NO_TRAVEL_LB = 30_000   # with 45–54 mph wind
HEAVY_LOAD_SEVERE_LB = 40_000      # with 35–44 mph wind


def _classify(value: float, bands) -> Level:
    for upper, level, inclusive in bands:
        if value < upper or (inclusive and value == upper):
            return level
    return Level.NO_TRAVEL


def classify_wind(mph: float) -> Level:
    return _classify(mph, _WIND_BANDS)


def classify_rain(in_per_hr: float) -> Level:
    return _classify(in_per_hr, _RAIN_BANDS)


def classify_snow(in_per_hr: float) -> Level:
    return _classify(in_per_hr, _SNOW_BANDS)


@dataclass(frozen=True)
class Assessment:
    level: Level
    reasons: list[str] = field(default_factory=list)


def assess(wind_mph: float, rain_in_hr: float, snow_in_hr: float, weight_lb: float) -> Assessment:
    """Worst of wind/rain/snow, then escalate with the load rules.

    `reasons` lists every factor that produces the final level, so the UI can
    say exactly which rule fired.
    """
    candidates: list[tuple[Level, str]] = []

    wind = classify_wind(wind_mph)
    rain = classify_rain(rain_in_hr)
    snow = classify_snow(snow_in_hr)
    candidates.append((wind, f"Wind {wind_mph:.1f} mph → {wind.label}"))
    candidates.append((rain, f"Rain {rain_in_hr:.2f} in/hr → {rain.label}"))
    candidates.append((snow, f"Snow {snow_in_hr:.2f} in/hr → {snow.label}"))

    # Load rules can only raise the level.
    if 45 <= wind_mph < NO_TRAVEL_WIND_MPH and weight_lb > HEAVY_LOAD_NO_TRAVEL_LB:
        candidates.append((Level.NO_TRAVEL,
                           f"Wind {wind_mph:.1f} mph + {weight_lb:,.0f} lb load → No Travel (load rule)"))
    elif 35 <= wind_mph < 45 and weight_lb > HEAVY_LOAD_SEVERE_LB:
        candidates.append((Level.SEVERE,
                           f"Wind {wind_mph:.1f} mph + {weight_lb:,.0f} lb load → Severe (load rule)"))

    level = max(level for level, _ in candidates)
    if level == Level.LOW:
        return Assessment(Level.LOW, ["All conditions below risk thresholds"])
    reasons = [text for lvl, text in candidates if lvl == level]
    return Assessment(level, reasons)


def level_only(wind_mph: float, rain_in_hr: float, snow_in_hr: float, weight_lb: float) -> Level:
    """Fast path for the heatmap: same rules as `assess`, no reason strings."""
    level = max(classify_wind(wind_mph), classify_rain(rain_in_hr), classify_snow(snow_in_hr))
    if 45 <= wind_mph < NO_TRAVEL_WIND_MPH and weight_lb > HEAVY_LOAD_NO_TRAVEL_LB:
        level = Level.NO_TRAVEL
    elif 35 <= wind_mph < 45 and weight_lb > HEAVY_LOAD_SEVERE_LB:
        level = max(level, Level.SEVERE)
    return level
