# IoT House — Design

## Intent
Personal house monitor: an ESP32 reads air quality, rain, pressure, temperature and humidity; a website shows live values on a 3D house and daily history. Goal is a working dashboard with the least moving parts.

## Goals
- ESP32 posts readings straight to Supabase; no broker, no custom server.
- Website on Vercel shows live values (2–4 s ticks) and long-term daily history.
- Long-term storage is one row per day only (median/min/max).

## Non-goals
- User auth, multi-device or multi-house support, alerts, OTA updates, offline buffering on the ESP32.
- Calibrated MQ-135 ppm values (raw/relative only).

## Constraints
- Sensors: MQ-135 (analog), rain sensor (analog), BMP180 (I2C), DHT11 (single-wire).
- MQ-135 AO is 5V-level: needs a voltage divider before the ESP32 ADC. Analog sensors go on ADC1 pins only (ADC2 is unusable with WiFi on).
- Supabase is HTTPS-only: firmware needs TLS (cert bundle or embedded root CA).
- The anon key is public (in firmware and site).
- Supabase free-tier limits not verified; live table kept to ≤1 day to stay small.

## Approaches considered
- Firmware: Arduino/PlatformIO (chosen), ESP-IDF, Zephyr (WiFi/TLS cost, no benefit).
- Backend: custom server + SQLite, or Supabase (chosen).
- Transport: MQTT (rejected by user); direct HTTPS POST to PostgREST (chosen).
- Streaming/storage:
  - **Chosen:** insert every tick into `readings_live`; Realtime `postgres_changes` pushes to the browser; midnight `pg_cron` rolls up to `readings_daily` and clears the live table. One write path, reboot-safe, exact median.
  - Rejected: Realtime Broadcast + on-device daily stats (needs NTP, median needs RAM/histogram, loses the day on reboot).

## Design
```
ESP32 --POST every 3s--> readings_live --Realtime--> 3D house + live values
                              |
                  pg_cron @ midnight: median/min/max → readings_daily; truncate live
```
- **`readings_live`:** `id`, `ts timestamptz default now()`, `temp_c`, `humidity`, `pressure_pa`, `air_raw int`, `rain_raw int`. Raw ADC stored.
- **`readings_daily`:** `day date pk`, and for each sensor `*_median`, `*_min`, `*_max` (`percentile_cont(0.5)`). Rain keeps min/max so "it rained" isn't hidden by the median.
- **RLS:** enabled; anon may INSERT and SELECT on `readings_live`, SELECT on `readings_daily`; no UPDATE/DELETE. Check constraints on value ranges. The cron job runs as a privileged role.
- **Firmware:** PlatformIO + Arduino. Loop every 3 s: read all sensors, POST JSON with `apikey` header. On failure: log, retry next tick. DHT11 read failure: omit that field, still post.
- **Website:** Vite + TypeScript + three.js + `supabase-js` + a small chart lib. On load: fetch today's rows from `readings_live`, then subscribe to inserts. Daily history from `readings_daily`. Deployed on Vercel, anon key as public env var.
- **3D view:** a model of the house with sensor values shown on it (e.g. rain effect when the rain sensor trips). Charts sit beside the 3D view.
- **Frontend design:** built using the Impeccable skill (installed at `.claude/skills/impeccable`, from pbakaus/impeccable).
- **Repo layout:** `firmware/`, `web/`, `supabase/` (SQL migration incl. cron).

## My calls (not discussed — veto freely)
- 3 s tick (middle of the requested 2–4 s).
- "Medium" interpreted as median; min and max stored too.
- Pin assignments chosen by the builder, documented in the firmware README.
- MQ-135 readings flagged for ~60 s after boot (warm-up).
- Midnight rollup in UTC unless a timezone is specified.

## Left to the builder
Chart library, exact pins, house model (procedural geometry vs. imported glTF), layout/visual design (via Impeccable), DHT11 failure handling.
