# Weather-Aware Truck Routing

A React + Django app that helps a truck driver choose the safest route for a trip, balancing forecast weather, load weight and travel time.

**Live app:** https://truck.cruciblebench.xyz

Enter an origin, a destination, a departure time and a load weight. The app:

1. gets **three truck routes** (truck speeds, not car speeds),
2. places **weather checkpoints every 10, 25 or 50 miles** and works out when the truck reaches each one,
3. reads the **forecast for the hour the truck is actually there**,
4. classifies each checkpoint with the **risk table and load rules**,
5. **recommends a route** (fewest Severe miles, then fewest High miles, then lowest average risk, then shortest time) and says why,
6. shows everything on a map, with a **weather heatmap along the corridor** and a **0–48 h forecast slider**,
7. when even the best route carries risk, says whether **leaving later in the next 24 h** would be safer.

---

## Using it

- **Try example** plans Dallas → Memphis with 42,000 lb, leaving tomorrow at 11:00. On the forecast used while building this, one route ran into heavy rain (No Travel), so the recommendation avoids it.
- **Layout:** the map fills the screen. The trip panel floats over it and folds to a one-line summary once a plan is ready (**Edit** reopens the form). Light and dark themes follow the system, and the panel header has a toggle; the basemap switches with the theme.
- **Selecting a route:** click a route card or its letter badge on the map. The selected route is drawn in risk colours, segment by segment.
- **Checkpoint details:** the side panel lists the selected route's checkpoints above Low, or all of them, with ETAs. Clicking one flies the map there. Or click a checkpoint dot to see its ETA (local time), wind, gusts, rain, snow, and the rule that set its level, for example *"Wind 47 mph + 42,000 lb load → No Travel (load rule)"*.
- **Forecast timeline:** drag the slider, or press ▶, to scrub the next 48 hours. The slider's track is the selected route's risk laid out in time, with ticks for when High risk starts and when the truck arrives (hatched after arrival). The heatmap and the truck marker move together, and the panel shows where the truck is (e.g. *"Route B truck at mile 230 of 485"*). The layer can be switched between Risk, Wind, Rain and Snow.
- **Rest breaks** (optional): adds US hours-of-service stops, so long trips reach later checkpoints when they really would.
- **Better departure time:** when the recommended route still has High, Severe or No Travel miles, a strip shows the next 24 departure hours, each coloured by the worst level on the best route if you left then. If waiting is strictly safer, it says why (e.g. *"Leaving 2 h later on Route B avoids 50 High miles."*) and **Plan for 03:00** re-plans with that departure.
- **Shareable links:** the address bar always reproduces what is on screen, and the link button next to *Routes · departing …* copies it. Opening a link plans the same trip and restores the selected route, heatmap layer and timeline hour. If the link's departure has passed, the trip is planned to leave now and the page says so. Invalid parameters are ignored.

  ```
  /?from=32.7767,-96.797,Dallas, Texas, US     lat,lon,label (the label may contain commas)
   &to=35.1495,-90.049,Memphis, Tennessee, US
   &dep=2026-12-06T01:00                       origin-local departure; omitted = leave now
   &w=42000 &i=25 &hos=1                       load (lb), checkpoint interval (10/25/50), rest breaks (omitted = off)
   &r=C &m=wind &t=20                          selected route, heatmap layer, timeline hours (all optional)
  ```

  Links hold only places, trip settings and the view, nothing personal. A "leave now" plan is linked with its actual departure time, so the link doesn't drift.

## Interpretation of the spec

These are the decisions I made where the brief leaves room. Each one is implemented in the place named.

| Topic | Decision | Where |
|---|---|---|
| "Sample every 10 / 25 / 50 miles" | A user-selectable interval (default 25). Checkpoints sit at mile 0, N, 2N, … and **always at the destination**. A final stretch shorter than 1 mile is merged into the destination checkpoint. | `domain/sampling.py` |
| Overlapping band edges (0.25, 0.50, 1.0, 2.0 …) | The **lower bound is inclusive** (0.25 in/hr rain is High, 35 mph is High). The exception is where the table itself writes `>` for No Travel: rain `> 1.00` and snow `> 3.0`, so exactly 1.00 and 3.0 are Severe. Load thresholds are strict, as written (`> 30,000 lb`, `> 40,000 lb`). | `domain/risk.py` |
| Combining factors | Checkpoint level = **worst of wind, rain and snow**. The load rules can only **raise** that level, never lower it. Every factor that produced the final level is listed as a reason. | `domain/risk.py` |
| Rain | `rain + showers` from Open-Meteo, which excludes snow, so snow isn't counted twice. | `services/weather.py` |
| Wind | Sustained 10 m wind speed sets the level. Gusts are shown for information. | `domain/risk.py` |
| When the forecast applies | Open-Meteo precipitation values are totals for the hour **before** each timestamp. For an ETA of 14:20 the value stamped 15:00 is used, because it covers the hour the truck is in. An ETA of exactly 14:00 also uses the 15:00 value, because the truck is entering that hour. Wind is a reading at the timestamp, so it is interpolated between the two surrounding hours. | `domain/weather_lookup.py` |
| ETAs | Departure time + driving time to the checkpoint. Driving time comes from the routing engine's **per-maneuver truck durations**, interpolated along the route, not from one average speed. | `domain/eta.py` |
| Time zones | Departure is entered as local time at the origin (empty = leave now). Calculations are done in UTC. Every ETA is shown in the **checkpoint's** local time zone. | `services/plan.py` |
| Severe / High miles | Between two checkpoints is a segment, which takes the **worse level of its two ends** (conservative). Segment lengths add up exactly to the route length. | `services/plan.py` |
| No Travel | Compared **before** every other criterion. A route with any No Travel miles ranks below every route without them. If every route has No Travel miles, the UI says *"No safe route at this departure time"*. | `domain/recommend.py` |
| Unassessed miles | Compared next, before Severe miles. A route can't win just because part of it has no forecast. | `domain/recommend.py` |
| Travel time | The trip's elapsed time, including rest breaks when they are on. This is the time the cards show and the time the explanation quotes. | `domain/recommend.py` |
| Average risk | Distance-weighted average of segment levels, with Low = 0 … No Travel = 4. | `domain/recommend.py` |
| Ties | Miles are rounded to 0.1 and average risk to 0.01 before comparing, so floating-point noise can't decide a ranking. | `domain/recommend.py` |
| Beyond the forecast | Checkpoints outside the available forecast are **Unknown**, never treated as Low. They are left out of the average, ranked against (see above) and flagged. Departure is limited to the next **7 days**, where hourly forecasts are complete. A local time skipped by daylight saving is rejected. | `domain/weather_lookup.py`, `services/plan.py` |
| "Three routes" | The routing engine is asked for 2 alternatives. On some long trips it returns fewer. In that case extra candidates are generated by routing through a detour point to one side of the trip. A candidate is kept only if it is at most 60% slower than the fastest route, shares at most 75% of its road with any route already kept, and doesn't double back on itself (an out-and-back spur to the detour point). Generated routes are labelled as such. If three reasonable routes don't exist, the app shows fewer and says so. | `services/alternatives.py` |
| Heatmap slider | Hours **from departure**, 0–48, in the origin's local time. Wind, rain and snow blend smoothly between forecast hours. The Risk layer uses the nearest hour, because blending categories would show levels that never occur. | `components/TimelineControls.tsx`, `map/MapController.ts` |
| Suggesting a later departure | Only when the recommended route has High, Severe or No Travel miles. Departures 1–24 h later (within the 7-day limit) are re-scored from the forecast already fetched: the routes don't depend on departure time, so every checkpoint time just shifts. For each hour the best route is taken with the normal ranking, and hours are compared on the **safety part** of the key only (No Travel, Unknown, Severe and High miles, then average risk), not travel time. A later hour is suggested only if it is **strictly safer** than leaving as planned; average-risk gains under 0.05 count as noise. Among equally safe hours the **earliest** wins. | `domain/departure.py`, `services/plan.py` |
| Long trips | The public routing server accepts at most about 1,500 km between requested points. Longer trips (e.g. New York → Los Angeles) are split at points along a car route from the OSRM demo server, so the split points sit on major highways. Each leg is routed as a truck, and the legs are joined. | `services/routing.py` |

## Architecture

```
React (Vite, TS, MUI, MapLibre GL)
   │  POST /api/plan, GET /api/geocode
   ▼
Django + DRF  ──►  Valhalla (truck routing, OSM)        no API keys needed
   │          ──►  OSRM demo (split points for trips over ~1,500 km)
   │          ──►  Open-Meteo (hourly forecast)
   │          ──►  Photon (place search, OSM)
   └── cache (Redis in production, in-memory locally)
```

The backend keeps the rules separate from I/O:

```
backend/planner/
  domain/     plain Python, no Django or HTTP; all the rules; unit-tested
    risk.py  sampling.py  eta.py  weather_lookup.py  recommend.py  geo.py
  services/   external calls and orchestration
    routing.py  alternatives.py  weather.py  geocode.py  heatmap.py  plan.py
  api/        DRF serializers (validation) and views
```

`services/plan.py` is the pipeline:

routes → checkpoints and ETAs → weather locations within a budget → forecast → risk per checkpoint → segments → ranking and explanation → heatmap values.

### Weather quota

Open-Meteo's free tier counts **each location as one call** (600 per minute). Each plan is therefore limited to about 300 locations:

- **Heatmap:** a corridor grid (up to 160 cells) whose cell size grows for long trips.
- **Checkpoints:** snapped to a 0.1° grid and de-duplicated across routes. The grid gets coarser only if needed, and the app warns when it does.

The forecast window runs 24 h past the latest arrival, so later departures can be scored for the suggestion with the same locations (no extra calls). Forecasts are fetched in whole UTC days and cached per location, so plans with different departure times on the same day mostly reuse the cache. Repeat plans return in about 0.2 s.

### Map performance

The 40% UI score depends on the heatmap staying smooth, so the map is driven imperatively (`map/MapController.ts`), not through React state:

- **Heatmap layer:** a blurred `circle` layer coloured by value. MapLibre's built-in `heatmap` layer shows point *density*, not a value, so it would show the wrong thing.
- **Data upload:** each grid cell carries every hour's values as properties (`r0…r48`, `w0…w48`, …). The data is uploaded **once per plan**.
- **Scrubbing:** moving the slider only swaps a paint expression that **blends the two neighbouring forecast hours** (`(1-f)·h + f·(h+1)`). Updates are limited to one per animation frame. No data is uploaded and nothing in React re-renders.
- **Measured** in production with playback running for 3 s: 75 fps (the display's refresh rate), slowest frame 14.5 ms, no long tasks.

## Running locally

Requirements: Python 3.12+ and Node 20+. No API keys are needed.

```bash
# backend
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
python manage.py runserver 8765

# frontend (in another terminal); proxies /api to :8765
cd frontend
npm install
npm run dev            # http://localhost:5173
```

Single container (the same image that is deployed):

```bash
docker build -t weather-aware-truck-routing .
docker run -p 8000:8000 -e DJANGO_SECRET_KEY=dev -e DJANGO_ALLOWED_HOSTS='*' weather-aware-truck-routing
```

## Tests

```bash
cd backend && pytest          # 97 tests
cd frontend && npm test       # share-link parsing (Vitest)
```

The backend tests cover:

- **The risk table:** every band edge (24.99 / 25 / 34.99 / 35 …, 1.00 vs 1.0001 rain, 3.0 vs 3.0001 snow), and the load rules at 30,000 vs 30,001 and 40,000 vs 40,001 lb.
- **Sampling, ETAs and hours-of-service maths.**
- **The precipitation hour-bucket rule.**
- **The ranking:** each tie-break level, No Travel ranking last, Unknown left out of the average, and the explanation text.
- **The departure suggestion:** strictly safer only, earliest among equally safe, average-risk noise ignored, and the wording. End to end, rain that stops 3 h after departure gives a suggestion to leave 3 h later; calm weather gives none; rain that never stops gives a strip but no suggestion.
- **Route generation:** distinctness and rejection rules, including out-and-back spurs.
- **Long trips:** splitting into legs and joining them.
- **An end-to-end API test** on a recorded Valhalla response with synthetic weather. It checks that 40 mph wind with a 42,000 lb load becomes Severe through the load rule, and that segments add up to the route length.

The frontend tests check that links round-trip, that labels with commas and `&` survive, that invalid values are ignored and that a missing `dep` means "leave now".

CI runs the backend tests, the frontend lint, tests, type check and build on every push.

## Deployment

The app is a single Docker image: Django serves the API and the built React app through WhiteNoise. `deploy/oci/` holds a Compose file for a small VM: the app, Redis, and Caddy, which serves HTTPS on the site's domain with an automatically renewed Let's Encrypt certificate. `deploy/oci/deploy.sh [host] [domain]` builds the image, copies it to the server over SSH and restarts it. The domain's DNS must point at the server, with ports 80 and 443 open.

## Limitations and next steps

- **Free public services:** the Valhalla, Photon and Open-Meteo instances used here have fair-use limits. Production would use a hosted routing API with a key (HERE or TomTom truck routing) and a paid weather plan.
- **Hours of service** is simplified to the 8-hour break and 11-hour driving rules. It doesn't cover the 14-hour duty window or the 70-hour/8-day cycle.
- **Weather model:** wind, rain and snow per the spec. Not modelled: visibility, ice and freezing rain, road-surface temperature, or wind direction relative to the road (crosswind matters more than headwind for high-sided trailers).
- **Next steps:**
  - live traffic
  - saving trips
