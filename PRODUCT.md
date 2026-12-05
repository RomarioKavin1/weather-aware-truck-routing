# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Primary audience right now: reviewers at Spotter Labs grading a take-home for a Remote Full-Stack Engineer role. They judge it from a hosted demo and a Loom walkthrough. The persona the product serves is a truck dispatcher or driver choosing when and which way to run a load.

## Product Purpose
Help a truck driver pick the safest route for a trip. It balances forecast weather at the time the truck actually reaches each point, load weight and travel time. Success is a clear, defensible recommendation, plus a map and 0–48 h forecast that feel smooth.

## Positioning
It reads the forecast for the hour the truck is at each checkpoint, not for "now". It applies the spec's risk table and load rules, explains why a route wins, and suggests a safer departure within the next 24 h.

## Operating Context
- Grading weights: logic 40%, UI/map/heatmap smoothness and performance 40%, code quality 15%, docs and Loom 5%.
- The demo uses "Try example" (Dallas → Memphis) and shareable links. Deadline: Mon 7 Dec 2026.

## Capabilities and Constraints
- Input: origin, destination, departure (origin-local), load weight, checkpoint interval (10/25/50 mi), optional rest breaks.
- Output: three truck routes, checkpoint ETAs and risk levels, ranking and explanation, departure advice strip, 48 h corridor heatmap with timeline playback, shareable links.
- Stack: React + Vite + TypeScript, MUI v9, MapLibre GL v6, Django backend.
- Map and timeline are driven imperatively. No per-frame React work.
- The spec's risk table, load rules and ranking order must not change.
- Risk-level colours (Low, Moderate, High, Severe, No Travel) carry meaning across the map, strip and cards.

## Evidence on Hand
Live data only: Valhalla routes and the Open-Meteo forecast. No testimonials, customers or benchmarks exist. Don't invent them.

## Product Principles
- Correctness and clarity over extra features (from the brief).
- The map is the product; the chrome should step back.
- Every risk claim traces to a checkpoint, a forecast value and a rule.
- Smooth beats flashy: performance is graded.

## Accessibility & Inclusion
Risk is never shown by colour alone: labels and tooltips name the level. Respect reduced motion. Support light and dark themes.
