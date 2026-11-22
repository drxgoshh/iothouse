import type { DataSource } from './data/source';
import type { Bucket, DailyRow, Reading } from './data/types';

// Synthetic data for developing the page without a database (open with ?demo).
// The page labels it as demo data everywhere a reading is shown.
const wave = (t: number, period: number, amp: number) => Math.sin((t / period) * Math.PI * 2) * amp;

function sample(tMs: number, id: number): Reading {
  const s = tMs / 1000;
  const raining = (s % 90) > 60;
  return {
    id,
    ts: new Date(tMs).toISOString(),
    temp_c: 22.5 + wave(s, 3600, 2.5),
    humidity: 46 + wave(s, 5400, 8),
    pressure_pa: 100800 + wave(s, 9000, 260),
    air_raw: Math.round(2500 + wave(s, 1200, 500) + wave(s, 11, 20)),
    rain_raw: raining ? Math.round(1500 + wave(s, 7, 250)) : 4095,
    air_warming: false,
  };
}

export function demoSource(): DataSource {
  let id = 1000;
  return {
    fetchLatest: async () => sample(Date.now(), id),
    fetchToday5min: async () => {
      const now = Date.now();
      const start = new Date(now);
      start.setUTCHours(0, 0, 0, 0);
      const out: Bucket[] = [];
      for (let t = start.getTime(); t < now; t += 300_000) {
        const r = sample(t, 0);
        out.push({
          bucket: new Date(t).toISOString(), temp_c: r.temp_c, humidity: r.humidity,
          pressure_pa: r.pressure_pa, air_raw: r.air_raw, rain_raw: r.rain_raw,
        });
      }
      return out;
    },
    fetchDaily: async (days) => {
      const rows: DailyRow[] = [];
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      for (let d = Math.min(days, 40); d >= 1; d--) {
        const day = new Date(today.getTime() - d * 86_400_000);
        const k = day.getTime() / 86_400_000;
        const mk = (mid: number, spread: number) => [mid, mid - spread, mid + spread] as const;
        const [tm, tl, th] = mk(21 + wave(k, 30, 4), 3);
        const [hm, hl, hh] = mk(48 + wave(k, 21, 10), 9);
        const [pm, pl, ph] = mk(100900 + wave(k, 9, 700), 450);
        const [am, al, ah] = mk(2500 + wave(k, 13, 300), 450);
        const [rm, rl, rh] = [4095, 1800 + wave(k, 5, 600), 4095] as const;
        rows.push({
          day: day.toISOString().slice(0, 10), n: 28000,
          temp_c_median: tm, temp_c_min: tl, temp_c_max: th,
          humidity_median: hm, humidity_min: hl, humidity_max: hh,
          pressure_pa_median: pm, pressure_pa_min: pl, pressure_pa_max: ph,
          air_raw_median: am, air_raw_min: al, air_raw_max: ah,
          rain_raw_median: rm, rain_raw_min: rl, rain_raw_max: rh,
        });
      }
      return rows;
    },
    subscribeLive: (onRow) => {
      const timer = setInterval(() => onRow(sample(Date.now(), ++id)), 3000);
      return () => clearInterval(timer);
    },
  };
}
