---
name: Weather-Aware Truck Routing
description: Ink-on-paper planning sheet resting on a full-bleed map; risk is the only colour that speaks.
colors:
  ink: "#0B0D0E"
  paper: "#FBFBFA"
  bench: "#F1F1EF"
  ink-secondary: "#5F6366"
  ink-disabled: "#9A9EA1"
  hairline: "rgba(11,13,14,0.08)"
  wash-hover: "rgba(11,13,14,0.04)"
  wash-selected: "rgba(11,13,14,0.06)"
  info-slate: "#3D5A80"
  ink-dark: "#ECEDEE"
  graphite-sheet: "#141618"
  graphite-bench: "#0B0C0D"
  ink-secondary-dark: "#9A9FA4"
  ink-disabled-dark: "#5E6367"
  hairline-dark: "rgba(236,237,238,0.09)"
  wash-hover-dark: "rgba(236,237,238,0.05)"
  wash-selected-dark: "rgba(236,237,238,0.08)"
  info-slate-dark: "#9DB4D3"
  risk-low: "#2E8B57"
  risk-moderate: "#E0B000"
  risk-high: "#EF6C00"
  risk-severe: "#C62828"
  risk-no-travel: "#6A1B9A"
  risk-unknown: "#9AA0A6"
  risk-ink-low: "#1F6B45"
  risk-ink-moderate: "#7A5E00"
  risk-ink-high: "#A84A00"
  risk-ink-severe: "#B3261E"
  risk-ink-no-travel: "#6A1B9A"
  risk-ink-unknown: "#5F6366"
  risk-ink-low-dark: "#5FCB8E"
  risk-ink-moderate-dark: "#F2CC4D"
  risk-ink-high-dark: "#FF9E4D"
  risk-ink-severe-dark: "#FF8A80"
  risk-ink-no-travel-dark: "#CDA0F5"
  risk-ink-unknown-dark: "#9A9FA4"
typography:
  headline:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.35rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  brand:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 600
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 600
    letterSpacing: "-0.005em"
  body:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.844rem"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 400
    fontFeature: "tnum"
  label:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.723rem"
    fontWeight: 400
    lineHeight: 1.45
  button:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.844rem"
    fontWeight: 550
    letterSpacing: "0em"
  readout:
    fontFamily: "Geist Mono Variable, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "0.86rem"
    fontWeight: 600
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  axis:
    fontFamily: "Geist Mono Variable, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "10.5px"
    fontWeight: 400
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
rounded:
  swatch: "2px"
  rail: "4px"
  tooltip: "6px"
  segment: "7px"
  control: "8px"
  card: "10px"
  sheet: "14px"
  round: "50%"
spacing:
  hair: "2px"
  xs: "4px"
  sm: "8px"
  row: "10px"
  inset: "12px"
  md: "16px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "9px 16px"
  button-outlined:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "9px 16px"
  button-text-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
  input-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
  segmented-group:
    backgroundColor: "{colors.wash-selected}"
    rounded: "9px"
    padding: "2px"
  segmented-option:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.segment}"
    padding: "4px 10px"
  segmented-option-selected:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  sheet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    width: "392px"
  timeline-dock:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.sheet}"
    width: "680px"
  legend-chip:
    backgroundColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.card}"
    padding: "6px 10px"
  route-row:
    backgroundColor: "transparent"
    rounded: "{rounded.card}"
    padding: "10px"
  route-row-hover:
    backgroundColor: "{colors.wash-hover}"
  route-row-selected:
    backgroundColor: "{colors.wash-selected}"
  route-letter:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.control}"
    size: "28px"
  route-letter-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
  play-button:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.round}"
    size: "34px"
  tooltip:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.tooltip}"
    padding: "5px 8px"
---

# Design System: Weather-Aware Truck Routing

## Overview

**Creative North Star: "Paper on the Map"**

The map is the bench and the interface is a sheet of paper resting on it. Every piece of chrome (the planning sheet, the timeline dock, the legend chip, map popups and zoom controls) is the same material: near-white paper, ink text, a hairline edge and one soft lift. Nothing on the paper is coloured for decoration. The basemap is a quiet neutral (Positron in light, a dark style in dark), so the only saturated thing on screen is the weather risk itself, painted on the route line, the rail and the swatches.

Density is operational rather than airy: 13.5 px body, 16 px sheet padding, rows separated by background washes, not boxes. Hierarchy comes from weight and size inside one family (Geist), with Geist Mono kept for readouts a dispatcher scans as figures: the timeline clock, axis ticks, checkpoint miles and ETAs. Dark theme is the same world inverted: a graphite sheet on a near-black bench, ink becomes light, and every risk text colour is re-tuned to keep 4.5:1.

Motion is one curve, an exponential ease-out, at 120 to 260 ms. Things rise 6 px and fade in once when new results arrive, sections fold by height, and reduced motion turns all of it off.

**Key Characteristics:**
- One material for all chrome: paper, ink, hairline, one sheet shadow.
- Colour belongs to data: risk levels and weather ramps; the chrome is achromatic.
- Selection is shown by inverting to solid ink, not by an accent colour.
- Focus is a border or outline change in ink, never a coloured glow.
- Geist for words, Geist Mono for scanned readouts and axes.
- Signature: the timeline rail is the selected route's risk ribbon in time.

## Colors

An achromatic paper-and-ink chrome with a five-step risk scale as the only voice.

### Primary
- **Press Ink** (`ink`): text, the primary action fill, selected route letters, the play button, tooltips, slider thumb border, focus outlines. In dark it flips to **Bone Ink** (`ink-dark`) and primary actions invert with it.

### Neutral
- **Sheet Paper** (`paper`): every floating surface: sheet, timeline dock, legend, popups, map control groups, input fills, the selected segmented option. Dark: **Graphite Sheet** (`graphite-sheet`).
- **Bench** (`bench`): the page behind the map, seen only on phone layouts and before tiles load. Dark: **Graphite Bench** (`graphite-bench`).
- **Pencil Grey** (`ink-secondary`): meta lines, captions, idle icon buttons, unselected route letters, axis labels. Dark: `ink-secondary-dark`.
- **Faint Grey** (`ink-disabled`): disabled text and the input hover border. Dark: `ink-disabled-dark`.
- **Hairline** (`hairline`, 8% ink): every border and section divider, the post-arrival hatch on the timeline rail. Dark: `hairline-dark` (9%).
- **Washes** (`wash-hover` 4%, `wash-selected` 6%): row hover and selected-row fills, the segmented-control track, the slider thumb halo. Dark: 5% and 8%.

### Tertiary
- **Slate Info** (`info-slate`, dark `info-slate-dark`): only the outlined info alert (for example the "link departure has passed" notice). It is state, not decoration.

### Risk scale (data colour)
- **Swatches** (`risk-low` sea green, `risk-moderate` mustard, `risk-high` traffic orange, `risk-severe` brick red, `risk-no-travel` violet, `risk-unknown` grey): fills only. Route line segments, checkpoint dots, the timeline rail, RiskBar, the departure strip, legend and verdict dots. Identical in both themes.
- **Risk inks** (`risk-ink-*`, `risk-ink-*-dark`): the same hues tuned per theme to at least 4.5:1 for text. Use these, never the swatches, whenever a level is written as words ("Up to Severe", "34 mi High", checkpoint level labels). Exposed as `--lvl-*` custom properties.
- **Weather ramps** (wind, rain, snow) live in `frontend/src/lib/risk.ts` as value-to-colour stops: pale cyan or blue through deep blue, ending in the No Travel violet. They appear only on the heatmap and the legend's ramp bar.

### Named Rules
**The Data Holds the Colour Rule.** Chrome is paper, ink and hairline. Saturated colour appears only where it encodes a risk level or a weather value (plus the info alert as state). If a colour does not answer "how bad, where, when", it does not belong.

**The Two Greens Rule.** A risk level has a swatch for fills and an ink for words. Never set level text in the swatch colour; never fill a bar with the ink.

**The Never Colour Alone Rule.** Every risk swatch is paired with a written level name or a tooltip that names it.

## Typography

**Body Font:** Geist Variable (with ui-sans-serif, system-ui, -apple-system, Segoe UI)
**Label/Mono Font:** Geist Mono Variable (with ui-monospace, SF Mono, Menlo)

**Character:** One neutral grotesk does all the talking at a tight, dispatcher-grade size; the mono is a measuring tool, not a voice.

### Hierarchy
- **Headline** (600, 1.35rem, 1.2, -0.025em): the verdict sentence only ("Take I-40 Fastest").
- **Brand** (600, 0.95rem, -0.01em): the product name in the sheet header.
- **Title** (600, 0.9rem, -0.005em): section heads (Routes, A safer time to leave, Checkpoints along...), route names, trip summary line.
- **Body** (400, 0.844rem / 13.5 px, 1.5): explanations, advice reasons, empty-state copy.
- **Meta** (400, 0.75 to 0.78rem, tabular figures): fact lines under titles ("412 mi · 6 h 05 min · arr Sun 14:20 CST"). Numbers inside running text stay in Geist with tabular figures.
- **Label** (400 or 600, 0.723rem / 11.6 px, 1.45): captions, legend entries, level labels and "Recommended" (at 600), field group labels.
- **Button** (550, 0.844rem; 0.9rem in large; sentence case, no tracking).
- **Readout** (Geist Mono 600, 0.86rem, -0.01em, tabular): the timeline clock; checkpoint ETAs at 0.78rem; popup ETA at 13 px.
- **Axis** (Geist Mono 400, 10.5 px, tabular): timeline hour marks, departure-strip and mile-strip end labels, legend ramp ends, map scale (10 px).

### Named Rules
**The Mono Is a Ruler Rule.** Geist Mono is for figures read off a scale or scanned in a column (clock, ETAs, miles on a strip, axis ticks, popup values). Numbers inside sentences and meta lines use Geist with `tabular-nums`. Never set words or headings in mono.

**The Sentence Case Rule.** No uppercase, no tracked-out labels, no overlines. Section heads are Title weight in sentence case.

## Layout

Full-bleed map behind floating paper. On desktop (900 px and up) a 392 px sheet floats 12 px from the top-left, capped at the viewport height minus 24 px; its header (mark, name, link, theme toggle) and form or trip summary sit above a scrolling results column. Results are stacked `section`s with 16 px padding separated by hairlines, not cards. The legend chip floats top-right just left of the map controls; the timeline dock (max 680 px) is centred along the bottom in the space right of the sheet, 34 px up. Map camera padding keeps fitted routes clear of the sheet and dock (left = sheet + inset + 48 px, bottom 170 px).

Below 900 px the sheet dissolves: trip form, then a 68vh map, then results, in page flow with body scroll; the map scale control hides and the dock's status caption hides below 600 px.

Spacing runs on an 8 px base with a few fine steps: 2 px gaps inside strips and segmented controls, 4 px, 6 px, 10 px row padding, 12 px inset and form gaps, 16 px section padding. Row lists bleed into the section padding with a -10 px margin so their hover wash aligns with the text edge.

## Elevation & Depth

A hybrid: surfaces are flat paper with a hairline, and everything floating over the map carries exactly one ambient lift, the sheet shadow. Inside the paper there is no elevation at all; hierarchy uses washes and hairlines. Small lifts exist only for things that physically sit on top: the selected segmented option, the slider thumb, map markers.

### Shadow Vocabulary
- **Sheet lift** (`--sheet-shadow`; light `0 1px 2px rgba(11,13,14,0.06), 0 12px 32px -8px rgba(11,13,14,0.18)`, dark `0 1px 2px rgba(0,0,0,0.5), 0 16px 40px -8px rgba(0,0,0,0.6)`): sheet, timeline dock, legend chip, popups, map control groups.
- **Seated option** (`0 1px 2px rgba(0,0,0,0.12), 0 0 0 1px hairline`): the selected segment in a segmented control.
- **Thumb** (`0 1px 3px rgba(0,0,0,0.25)`; hover/focus halo `0 0 0 5px wash-selected`, active `0 0 0 7px`): timeline slider thumb.
- **Marker** (`0 2px 8px rgba(0,0,0,0.35)` truck; `0 1px 4px rgba(0,0,0,0.22)` route letter badges): map markers only.

### Named Rules
**The One Lift Rule.** Anything floating over the map uses the sheet shadow and nothing heavier. Nothing inside the sheet casts a shadow.

## Shapes

Softly rounded rectangles scaled to their size: 14 px for the two big floating panels (sheet, dock), 10 px for rows, legend and popups, 8 px for buttons, inputs, icon buttons, alerts and route letters, 7 px for segments and map route badges, 6 px for tooltips, 2 px for swatches and strip cells, 4 px for the timeline rail. Circles are reserved for the play button, the truck marker, verdict dots and the recommended pip. Borders are always 1 px hairline; the only heavier stroke is the 2 px ink ring on the slider thumb and the truck marker's 2 px paper ring.

## Components

### Buttons
Quiet and solid; one ink button per view.
- **Shape:** gently rounded (8px), no ripple, no elevation.
- **Primary:** solid ink with paper text ("Plan routes"); large size 9px 16px at 0.9rem. Presses down 0.5 px on active.
- **Outlined:** hairline border, ink text; hover darkens the border to Pencil Grey with no fill ("Try example", "Edit", "Plan for 14:00").
- **Quiet text:** Pencil Grey text buttons for secondary moves (Cancel, Show all checkpoints).
- **Icon buttons:** Pencil Grey glyphs (MUI outlined/rounded SVG icons) in an 8px square hit area, each with a tooltip.
- **Transitions:** background, border and colour at 160 ms; transform 120 ms.

### Segmented controls
- **Style:** a wash-selected track (9px radius, 2px padding and gap) holding borderless 7px options in Pencil Grey, 0.8rem at 550.
- **State:** the selected option becomes a paper chip with ink text and the seated-option shadow. Used for checkpoint interval and heatmap layer.

### Cards / Containers
- **Floating panels** (sheet, dock, legend, popups): paper, 1px hairline, sheet lift; 14px for sheet and dock, 10px for legend and popups.
- **Inside the sheet:** no cards. Sections are divided by hairlines; rows are flat until hovered (4% wash) or selected (6% wash), 10px radius.

### Inputs / Fields
- **Style:** small, full-width, paper fill, 1px hairline outline, 8px radius. Hover border goes to Faint Grey.
- **Focus:** border becomes ink at 1px, and the floating label turns ink. No coloured ring.
- **Error:** MUI error state with helper text under the field. The caret and text selection use ink.

### Route row
A selectable row: a 28px letter tile, then name, "Recommended" (Label 600 in the Low risk ink), tags, and the worst level on the right in its risk ink ("All Low" in Pencil Grey). A meta line of miles, duration and arrival, a 4px stacked RiskBar of miles per level, then risky mileage in risk inks. Selected: the letter tile inverts to solid ink and the row takes the selected wash.

### Verdict
Headline sentence, an 8px risk-swatch dot with a status line in the matching risk ink (Pencil Grey when Low), then a Pencil Grey bullet list of reasons.

### Departure strip
24 hourly cells (2px gaps, 2px radius) coloured by risk swatch. Idle cells are 14px tall at 78% opacity; now and the suggested hour stand at 24px, and the suggested hour wears a paper-then-ink double ring. Axis labels in mono beneath; an outlined "Plan for HH:MM" button re-plans.

### Timeline dock (signature)
The 0 to 48 h scrubber. A 34px ink play button, a mono clock readout with a mono "+h" offset, a Pencil Grey truck status, the layer segmented control and a visibility toggle. The 10px rail is the selected route's risk ribbon in time: hard-stop gradient cells per hour in risk swatches, and after arrival a 135° hairline hatch (3px on, 3px off) because no truck is on the road. Hairline ticks with 10.5px labels mark risk onset ("High from +6.0h") and arrival, merging into one label when close. The thumb is a paper disc with a 2px ink ring.

### Map chrome
Popups, control groups and the scale bar are restyled as paper (scale in 10px mono, top-right). Route letter badges are 24px paper tiles that invert to ink and grow to 28px when selected; the recommended badge carries an 8px Low-green pip. The selected route draws a paper casing under risk-coloured segments; alternatives are grey lines on paper casing; endpoints are ink dots with paper halos.

### Navigation
None beyond the sheet header: a 22px mark (ink tile, inverted in dark), the brand name, and icon buttons for copy-link and theme.

## Do's and Don'ts

### Do:
- **Do** build every floating surface from paper, a 1px hairline and `--sheet-shadow`, at 14px (panels) or 10px (chips, popups).
- **Do** mark selection by inverting to solid ink (route letter, segmented option, primary action) and keep rows flat with 4% and 6% washes.
- **Do** write risk levels in the `--lvl-*` risk inks and fill with the swatches, always with the level named in text or a tooltip.
- **Do** set clocks, ETAs, axis ticks and strip end labels in Geist Mono with tabular figures; set numbers inside sentences in Geist with `tabular-nums`.
- **Do** animate with `cubic-bezier(0.16, 1, 0.3, 1)` at 120 to 260 ms; new results rise 6px and fade once; honour reduced motion.
- **Do** show focus as an ink border (inputs) or a 1.5px ink outline offset 2px (everything else).
- **Do** use gradients only to encode data: the hard-stop risk ribbon, the weather ramps, the post-arrival hatch.

### Don't:
- **Don't** add colour to chrome: no tinted panels, brand accents, coloured focus rings, or decorative gradients and glows.
- **Don't** wrap content inside the sheet in bordered cards or stack alert boxes; use sections and hairlines.
- **Don't** use uppercase overlines, tracked-out labels or kickers above headings.
- **Don't** put a shadow on anything inside the sheet, or anything heavier than the sheet lift on anything over the map.
- **Don't** set level words in the risk swatch colours; they fail contrast on paper.
- **Don't** set words or headings in Geist Mono.
