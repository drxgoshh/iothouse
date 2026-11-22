import type { Bucket } from '../data/types';

const formatters = new Map<number, Intl.NumberFormat>();

// Romanian number format: decimal comma, no thousands separator (so 1003 hPa stays 1003).
export function formatNumber(v: number, digits: number): string {
  let f = formatters.get(digits);
  if (!f) {
    f = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
    formatters.set(digits, f);
  }
  return f.format(v);
}

export function describeRain(rain: number): string {
  if (rain < 0.06) return 'Uscat';
  if (rain < 0.45) return 'Umed';
  return 'Plouă';
}

export function describeAir(haze: number): string {
  if (haze < 0.25) return 'Curat';
  if (haze < 0.6) return 'Acceptabil';
  return 'Slab';
}

// Pressure change over the last hour of 5-minute buckets.
export function pressureTrend(buckets: Bucket[]): string {
  const pts = buckets.filter((b) => b.pressure_pa !== null);
  const now = pts.at(-1)?.pressure_pa;
  const before = pts.at(-13)?.pressure_pa;
  if (now == null || before == null) return 'tendința apare după o oră';
  const d = (now - before) / 100;
  if (Math.abs(d) < 0.5) return 'stabilă în ultima oră';
  return `${d > 0 ? 'în creștere' : 'în scădere'} cu ${formatNumber(Math.abs(d), 1)} hPa / h`;
}

export function agoText(seconds: number): string {
  return seconds < 120 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}
