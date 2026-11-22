import 'uplot/dist/uPlot.min.css';
import './style.css';
import * as api from './data/api';
import type { DataSource } from './data/source';
import type { Bucket, DailyRow, Sensor } from './data/types';
import { demoSource } from './demo';
import { createHouseScene, type HouseScene } from './house/scene';
import { toVisuals } from './house/visuals';
import { LiveStore } from './state/store';
import { createChart, type Series } from './ui/charts';
import { agoText, formatNumber } from './ui/format';
import { createLeaders, pressureTrend, renderReadings } from './ui/panels';

const demo = new URLSearchParams(location.search).has('demo');
const source: DataSource = demo ? demoSource() : api;

const METRICS: Array<{ key: Sensor; label: string; tab?: string; unit: string; scale: number; digits: number }> = [
  { key: 'temp_c', label: 'Temperatură', unit: '°C', scale: 1, digits: 1 },
  { key: 'humidity', label: 'Umiditate', unit: '%', scale: 1, digits: 0 },
  { key: 'pressure_pa', label: 'Presiune', unit: 'hPa', scale: 0.01, digits: 0 },
  { key: 'air_raw', label: 'Calitatea aerului', tab: 'Aer', unit: 'brut', scale: 1, digits: 0 },
  { key: 'rain_raw', label: 'Ploaie', unit: 'brut', scale: 1, digits: 0 },
];

const store = new LiveStore();
let buckets: Bucket[] = [];
let daily: DailyRow[] = [];
let metric = METRICS[0]!;
let failure: string | null = null;
let scene: HouseScene | null = null;

const $ = (id: string) => document.getElementById(id)!;
const stage = $('stage');
const todayChart = createChart($('chart-today'), 'Nicio citire încă astăzi. Graficul se completează pe măsură ce casa trimite date.');
const dailyChart = createChart($('chart-daily'), 'Istoricul începe după prima zi completă. În fiecare noapte, puțin după miezul nopții UTC, ziua este însumată.');

// ---- 3D model
try {
  scene = createHouseScene($('house') as HTMLCanvasElement);
  createLeaders(stage, scene);
} catch {
  $('stage-fallback').hidden = false;
  $('house').hidden = true;
}

// ---- metric tabs
const tabs = $('tabs');
for (const m of METRICS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tab';
  b.textContent = m.tab ?? m.label;
  b.setAttribute('aria-pressed', String(m === metric));
  b.addEventListener('click', () => {
    metric = m;
    for (const t of tabs.children) t.setAttribute('aria-pressed', String(t === b));
    renderCharts();
  });
  tabs.append(b);
}

// ---- rendering
function renderCharts() {
  const m = metric;
  const val = (v: number | null | undefined) => (v == null ? null : v * m.scale);

  const x: number[] = [];
  const y: Array<number | null> = [];
  for (const b of buckets) {
    x.push(Date.parse(b.bucket) / 1000);
    y.push(val(b[m.key]));
  }
  const lastBucket = x.at(-1);
  for (const r of store.recent()) {
    const t = Date.parse(r.ts) / 1000;
    if (lastBucket === undefined || t > lastBucket + 300) {
      x.push(t);
      y.push(m.key === 'air_raw' && r.air_warming ? null : val(r[m.key]));
    }
  }
  todayChart.set({ x, y } satisfies Series, m.label, m.unit, m.digits);

  const dx = daily.map((d) => Date.parse(`${d.day}T00:00:00Z`) / 1000);
  dailyChart.set(
    daily.length
      ? {
          x: dx,
          y: daily.map((d) => val(d[`${m.key}_median`])),
          lo: daily.map((d) => val(d[`${m.key}_min`])),
          hi: daily.map((d) => val(d[`${m.key}_max`])),
        }
      : null,
    `${m.label} (mediană)`, m.unit, m.digits,
  );
}

function renderLive() {
  const r = store.latest();
  renderReadings(r, pressureTrend(buckets));
  if (r) {
    scene?.update(toVisuals(r), r.temp_c === null ? null : (r.temp_c - 12) / 18);
    stage.setAttribute('aria-label', `Model live al casei. Temperatura ${r.temp_c === null ? 'necunoscută' : `${formatNumber(r.temp_c, 1)} grade`}, senzor ploaie ${r.rain_raw}, senzor aer ${r.air_raw}.`);
  }
  renderStatus();
}

function renderStatus() {
  const box = $('status');
  const text = $('status-text');
  const time = $('status-time');
  const r = store.latest();
  let state: string;
  if (failure) {
    state = 'error';
    text.textContent = failure;
    time.textContent = '';
  } else if (!r) {
    state = 'waiting';
    text.textContent = 'Se așteaptă prima citire';
    time.textContent = '';
  } else {
    const stale = store.isStale(Date.now());
    state = stale ? 'stale' : demo ? 'demo' : 'live';
    const ago = Math.max(0, Math.round((Date.now() - Date.parse(r.ts)) / 1000));
    text.textContent = stale ? `Fără semnal de ${agoText(ago)}` : demo ? 'Date demo' : 'În direct';
    time.textContent = new Date(r.ts).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  box.dataset.state = state;
  stage.dataset.stale = String(state === 'stale');
}

async function refreshToday() {
  try {
    buckets = await source.fetchToday5min();
    renderCharts();
    renderLive();
  } catch {
    /* keep the last good data on screen */
  }
}

async function boot() {
  try {
    const [latest, b, d] = await Promise.all([source.fetchLatest(), source.fetchToday5min(), source.fetchDaily(90)]);
    if (latest) store.push(latest);
    buckets = b;
    daily = d;
  } catch (e) {
    failure = e instanceof Error && e.message.startsWith('Missing VITE_')
      ? 'Neconectat: adaugă cheile Supabase'
      : 'Nu pot ajunge la baza de date';
  }
  renderLive();
  renderCharts();
  if (failure) return;

  source.subscribeLive(
    (r) => {
      if (store.push(r)) {
        renderLive();
        renderCharts();
      }
    },
    async () => {
      try {
        const latest = await source.fetchLatest();
        if (latest) store.push(latest);
        renderLive();
      } catch {
        /* next tick will recover */
      }
    },
  );
  setInterval(renderStatus, 1000);
  setInterval(refreshToday, 60_000);
}

void boot();
