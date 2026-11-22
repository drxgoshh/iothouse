---
name: IoT House
description: Live elevation sheet for a physical model house. Readings are leader-line callouts attached to the 3D model.
colors:
  ground: "#1b2224"
  ground-raised: "#222b2d"
  chalk: "#e9ece7"
  chalk-dim: "#98a4a1"
  live: "#d6e58a"
  rain: "#8fbfe0"
  smoke: "#d3b78f"
  warn: "#f0b36a"
typography:
  label: { family: "Barlow Semi Condensed", weights: [500, 600] }
  numeral: { family: "Martian Mono", weights: [100, 800] }
rounded: { chip: 999px, sheet: 0 }
---

# Design system: IoT House

Built by the Impeccable flow as candidate 4 of a grounded list (architectural elevation sheet), seed ee03b3d4f5233fdd. Reviewed by the author in-thread: the shipped finish reviewer and documenter agents were not available in this environment.

## Idea
The house is the page. A charcoal drawing ground (taken from the CAD render's own background) holds a white maquette with a black overhanging gable roof. Each sensor is annotated on the part of the house it belongs to with a thin chalk leader line: temperature and humidity on the window, rain on the roof, air quality at the door, pressure on the base plate.

## Colour
- **Ground** `#1b2224` with a raised centre `#222b2d`. Single dark theme, chosen from the use scene (a phone, any hour, a white model on charcoal).
- **Chalk** `#e9ece7` for structure, **chalk-dim** `#98a4a1` for labels and axes (6:1 on ground).
- **Live** `#d6e58a`, the only accent: current values and the chart line.
- **Rain** `#8fbfe0` when it rains, **smoke** `#d3b78f` when air is poor, **warn** `#f0b36a` for stale and error. State colours replace live, they never add a second accent.

## Type
- Labels, headings, body: Barlow Semi Condensed 500/600, uppercase with 0.12-0.14em tracking for names and headings.
- Numerals and times: Martian Mono, tabular, tracking -0.02em. Used only for measurements.
- Sizes: h1 1.55rem (1.9rem desktop), callout value 1.28rem (1.7rem desktop), callout name 0.74rem caps, body 16px.

## Components
- **Callout** (`.callout`): name in caps, value in mono, one-line sub. Four fixed slots in the stage corners. Joined to the model by a leader (`line` + pin + ring). Hidden anchors (facing away from the camera) fade the leader to 12%.
- **Status chip**: dot + text + time. States: waiting, live (pulses with each beat), stale, demo (dashed), error.
- **Stage**: 1px chalk-faint border, corner registration ticks, no radius.
- **Plate**: a section with an uppercase h2, optional tabs (underline marks the selected one), and a chart between two hairlines.
- **Chart**: uPlot, live-colour line, daily chart shades the low/high band at 15% live.

## Motion
One authored moment: the camera settles into place over 1.6 s on load. Everything else reacts to data (rain streaks, smoke motes, window glow warming with temperature, roof gloss when wet). `prefers-reduced-motion` removes the fly-in, falling rain and drifting smoke.

## Rules
- Missing, stale and warming-up states are always shown, never hidden or faked. Demo data (`?demo`) is labelled "Demo data".
- No cards, no kickers above headings, no gradient text, no glass.
- Raw ADC values for air and rain are labelled as sensor values.
