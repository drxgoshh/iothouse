import type { Reading } from '../data/types';

// Starting calibration for raw 12-bit ADC values. Adjust against real readings.
export const RAIN_DRY = 4095;
export const RAIN_WET = 1200;
export const AIR_CLEAN = 2200;
export const AIR_BAD = 3600;

export type HouseVisuals = { rain: number; haze: number };

const unit = (v: number) => Math.min(1, Math.max(0, v));

export function toVisuals(r: Reading): HouseVisuals {
  return {
    rain: unit((RAIN_DRY - r.rain_raw) / (RAIN_DRY - RAIN_WET)),
    haze: r.air_warming ? 0 : unit((r.air_raw - AIR_CLEAN) / (AIR_BAD - AIR_CLEAN)),
  };
}
