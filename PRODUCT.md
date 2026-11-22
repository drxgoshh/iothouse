# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + TypeScript + three.js + uPlot + supabase-js, deployed on Vercel (user's decision, in docs/superpowers/specs/2026-11-22-iothouse-design.md).

## Language

The web interface is in Romanian (ro-RO): decimal comma, no thousands separator, Romanian dates. The firmware setup portal page is still English.

## Users

The builder, plus people who look at the finished project (project showcase). Mostly viewed on a phone, in portrait. Nobody needs to log in.

## Product Purpose

A live view of a small physical model house that has an ESP32 and four sensors inside. It shows what the house is sensing right now: temperature, humidity, air pressure, air quality (MQ-135) and whether it is raining on it, plus daily history. Success: someone opens the page and immediately understands the house is alive and reporting.

## Positioning

The house on screen is a digital twin of one specific physical model, built from the user's own CAD render (white box, black overhanging gable roof with four corner holes, left face 8-pane window, right face 4-panel door with step, black base plate with feet). The sensor readings change what that exact house looks like.

## Operating Context

- Readings arrive about every 3 s through Supabase Realtime; the page shows the latest and keeps a short in-memory history.
- Today's chart uses 5-minute averages; long-term history is one median/min/max row per day.
- Raw ADC values for air quality and rain; no calibrated units for those two.

## Capabilities and Constraints

- Sensors: temperature and humidity (DHT11, coarse), pressure (BMP180), air quality (MQ-135, relative only, warm-up period), rain (analog).
- Page must show honest states: waiting for first reading, stale (no tick for 15 s), sensor missing ("—"), air sensor warming up.
- Empty states for a fresh project with no data.
- Demonstration data must never be presented as real readings.

## Evidence on Hand

- One reference render of the physical house (provided by the user in conversation; not stored in the repo).
- No real historical data yet.

## Product Principles

1. The house is the interface: values live on and around the model, not in a generic card grid.
2. Truthful about the data: stale, missing and warming-up are visible states, never hidden or faked.
3. Phone first: it must be excellent in portrait at 390 px before it is good on a desktop.
4. Plain language over sensor jargon ("Air quality", "Rain"), raw values available but secondary.
