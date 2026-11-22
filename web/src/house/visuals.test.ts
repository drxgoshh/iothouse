import { describe, expect, it } from 'vitest';
import type { Reading } from '../data/types';
import { AIR_BAD, AIR_CLEAN, RAIN_DRY, RAIN_WET, toVisuals } from './visuals';

const r = (over: Partial<Reading>): Reading => ({
  id: 1, ts: '2026-01-01T00:00:00Z', temp_c: 20, humidity: 40, pressure_pa: 100000,
  air_raw: AIR_CLEAN, rain_raw: RAIN_DRY, air_warming: false, ...over,
});

describe('toVisuals', () => {
  it('has no rain when dry and full rain when wet', () => {
    expect(toVisuals(r({ rain_raw: RAIN_DRY })).rain).toBe(0);
    expect(toVisuals(r({ rain_raw: RAIN_WET })).rain).toBe(1);
  });

  it('clamps rain outside the calibrated range', () => {
    expect(toVisuals(r({ rain_raw: 0 })).rain).toBe(1);
    expect(toVisuals(r({ rain_raw: 4095 + 500 })).rain).toBe(0);
  });

  it('maps haze between clean and bad air and clamps', () => {
    expect(toVisuals(r({ air_raw: AIR_CLEAN })).haze).toBe(0);
    expect(toVisuals(r({ air_raw: AIR_BAD })).haze).toBe(1);
    expect(toVisuals(r({ air_raw: 0 })).haze).toBe(0);
    expect(toVisuals(r({ air_raw: 9999 })).haze).toBe(1);
  });

  it('shows no haze while the air sensor is warming up', () => {
    expect(toVisuals(r({ air_raw: AIR_BAD, air_warming: true })).haze).toBe(0);
  });
});
