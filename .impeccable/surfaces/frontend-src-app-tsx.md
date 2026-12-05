---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: []
---

# Surface: planner (the single app screen)

Mode: Operate. Audience: Spotter reviewers grading UI smoothness and clarity from a demo and Loom; persona is a truck dispatcher. Task: enter a trip, read the verdict, compare routes, scrub the 48 h forecast. Constraints: map and timeline stay imperative (no per-frame React), MUI v9, every existing feature kept, light and dark themes. Build path: code-led (Operate).

## Direction contract

THESIS: The map is the bench and the chrome is one sheet of paper resting on it. The sheet folds from form to verdict once a plan exists. It refuses the category default: a fixed left column of stacked alerts, overline labels and bordered cards.

OWN-WORLD: The user-pinned reference is opensourceui.in "Craft Bench": paper white, ink text, quiet hairline borders, no gradients or glow, accent only where state needs it. Light: paper #FBFBFA on a neutral basemap, ink #0B0D0E, hairlines at 8% ink. Dark: graphite sheet #121416 on a dark basemap, ink #ECEDEE. Primary action is solid ink (inverted in dark). The only chroma is the five risk colours. Type: Geist for UI, Geist Mono for measured numbers (ETAs, miles, hours). Focus shows as a border change.

STORY: In one glance the reviewer sees which route to take and why, sees when the trip turns risky, and can scrub time to watch it happen.

FIRST VIEWPORT: Full-bleed map. A 384 px floating sheet sits top-left, 16 px inset. It has a slim header (mark, name, theme toggle) and then the form; after planning, a one-line trip summary with Edit. Below that come the verdict sentence, the departure strip and the route rows. A compact legend chip sits top-right. The timeline dock is bottom-centre.

FORM: Signature move: the timeline rail is the selected route's risk ribbon in time. Each hour from departure is coloured by the level the truck meets then, and the rail goes neutral after arrival. Scrubbing shows the moment risk begins. Motion grammar: 200 ms exponential ease-out; the sheet folds via height; new results rise 6 px and fade in once. seed: none (direction pinned by user reference; no roll).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
