import { describe, expect, it } from 'vitest';
import type { Reading } from '../data/types';
import { LiveStore } from './store';

const row = (id: number, ts = '2026-01-01T00:00:00Z'): Reading => ({
  id, ts, temp_c: 20, humidity: 40, pressure_pa: 100000, air_raw: 1000, rain_raw: 4095, air_warming: false,
});

describe('LiveStore', () => {
  it('ignores a duplicate id', () => {
    const s = new LiveStore();
    expect(s.push(row(5))).toBe(true);
    expect(s.push(row(5))).toBe(false);
    expect(s.recent()).toHaveLength(1);
  });

  it('ignores an older id', () => {
    const s = new LiveStore();
    s.push(row(5));
    expect(s.push(row(4))).toBe(false);
    expect(s.latest()?.id).toBe(5);
  });

  it('keeps only the last 200 rows', () => {
    const s = new LiveStore();
    for (let i = 1; i <= 250; i++) s.push(row(i));
    expect(s.recent()).toHaveLength(200);
    expect(s.recent()[0]?.id).toBe(51);
  });

  it('is stale when empty', () => {
    expect(new LiveStore().isStale(0)).toBe(true);
  });

  it('turns stale just after 15 s without a tick', () => {
    const s = new LiveStore();
    const t0 = Date.parse('2026-01-01T00:00:00Z');
    s.push(row(1, '2026-01-01T00:00:00Z'));
    expect(s.isStale(t0 + 14_999)).toBe(false);
    expect(s.isStale(t0 + 15_001)).toBe(true);
  });
});
