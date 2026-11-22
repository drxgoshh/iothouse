import type { Bucket, Reading } from '../data/types';
import type { AnchorName, HouseScene } from '../house/scene';
import { toVisuals } from '../house/visuals';

const el = (id: string) => document.getElementById(id) as HTMLElement;
const num = (v: number | null, digits: number) => (v === null ? '—' : v.toFixed(digits));

export function describeRain(rain: number): string {
  if (rain < 0.06) return 'Dry';
  if (rain < 0.45) return 'Damp';
  return 'Raining';
}

export function describeAir(haze: number): string {
  if (haze < 0.25) return 'Clean';
  if (haze < 0.6) return 'Fair';
  return 'Poor';
}

// Pressure change over the last hour of 5-minute buckets.
export function pressureTrend(buckets: Bucket[]): string {
  const pts = buckets.filter((b) => b.pressure_pa !== null);
  const now = pts.at(-1)?.pressure_pa;
  const before = pts.at(-13)?.pressure_pa;
  if (now == null || before == null) return 'trend after an hour';
  const d = (now - before) / 100;
  if (Math.abs(d) < 0.5) return 'steady over 1 h';
  return `${d > 0 ? 'rising' : 'falling'} ${Math.abs(d).toFixed(1)} hPa / h`;
}

export function renderReadings(r: Reading | null, trend: string): void {
  const tone = (anchor: string, t: string) => {
    const c = document.querySelector<HTMLElement>(`.callout[data-anchor="${anchor}"]`);
    if (c) c.dataset.tone = t;
  };
  if (!r) {
    for (const id of ['v-temp', 'v-rain', 'v-pressure', 'v-air']) el(id).textContent = '—';
    el('s-temp').textContent = 'Humidity —';
    el('s-rain').textContent = 'sensor —';
    el('s-pressure').textContent = '—';
    el('s-air').textContent = 'sensor —';
    return;
  }
  const v = toVisuals(r);
  el('v-temp').textContent = r.temp_c === null ? '—' : `${r.temp_c.toFixed(1)} °C`;
  el('s-temp').textContent = `Humidity ${r.humidity === null ? '—' : `${r.humidity.toFixed(0)} %`}`;
  el('v-rain').textContent = describeRain(v.rain);
  el('s-rain').textContent = `sensor ${r.rain_raw}`;
  tone('roof', v.rain >= 0.06 ? 'rain' : '');
  el('v-pressure').textContent = r.pressure_pa === null ? '—' : `${num(r.pressure_pa / 100, 0)} hPa`;
  el('s-pressure').textContent = r.pressure_pa === null ? 'sensor not responding' : trend;
  el('v-air').textContent = r.air_warming ? 'Warming up' : describeAir(v.haze);
  el('s-air').textContent = r.air_warming ? 'settles in about a minute' : `sensor ${r.air_raw}`;
  tone('door', !r.air_warming && v.haze >= 0.6 ? 'smoke' : '');
}

// Thin leader lines from each callout to its part of the house.
export function createLeaders(stage: HTMLElement, scene: HouseScene): void {
  const NS = 'http://www.w3.org/2000/svg';
  const layer = document.getElementById('leader-lines')!;
  const items = [...stage.querySelectorAll<HTMLElement>('.callout')].map((callout) => {
    const g = document.createElementNS(NS, 'g');
    const line = document.createElementNS(NS, 'line');
    const ring = document.createElementNS(NS, 'circle');
    const pin = document.createElementNS(NS, 'circle');
    ring.setAttribute('class', 'ring');
    ring.setAttribute('r', '7');
    pin.setAttribute('class', 'pin');
    pin.setAttribute('r', '2.5');
    g.append(line, ring, pin);
    layer.append(g);
    return { callout, g, line, ring, pin, anchor: callout.dataset.anchor as AnchorName, slot: callout.dataset.slot ?? '' };
  });

  let starts: Array<{ x: number; y: number }> = [];
  const measure = () => {
    const sr = stage.getBoundingClientRect();
    starts = items.map(({ callout, slot }) => {
      const r = callout.getBoundingClientRect();
      const left = slot.endsWith('l');
      const top = slot.startsWith('t');
      return { x: (left ? r.left + 10 : r.right - 10) - sr.left, y: (top ? r.bottom + 5 : r.top - 5) - sr.top };
    });
  };
  new ResizeObserver(measure).observe(stage);
  new MutationObserver(measure).observe(stage, { childList: true, subtree: true, characterData: true });
  measure();

  scene.onFrame(() => {
    items.forEach((it, i) => {
      const s = starts[i];
      if (!s) return;
      const p = scene.project(it.anchor);
      it.line.setAttribute('x1', String(s.x));
      it.line.setAttribute('y1', String(s.y));
      it.line.setAttribute('x2', String(p.x));
      it.line.setAttribute('y2', String(p.y));
      it.ring.setAttribute('cx', String(p.x));
      it.ring.setAttribute('cy', String(p.y));
      it.pin.setAttribute('cx', String(p.x));
      it.pin.setAttribute('cy', String(p.y));
      it.g.dataset.hidden = String(!p.facing);
    });
  });
}
