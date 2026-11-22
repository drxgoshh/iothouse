import { describe, expect, it } from 'vitest';
import type { Bucket } from '../data/types';
import { agoText, describeAir, describeRain, formatNumber, pressureTrend } from './format';

const bucket = (pressure: number | null): Bucket => ({
  bucket: '2026-01-01T00:00:00Z', temp_c: 20, humidity: 40, pressure_pa: pressure, air_raw: 1000, rain_raw: 4095,
});

describe('formatNumber', () => {
  it('uses a decimal comma', () => {
    expect(formatNumber(23.64, 1)).toBe('23,6');
  });
  it('does not group thousands, so a pressure of 1003 stays readable', () => {
    expect(formatNumber(1003.2, 0)).toBe('1003');
  });
  it('keeps trailing zeros for fixed digits', () => {
    expect(formatNumber(21, 1)).toBe('21,0');
  });
});

describe('describeRain', () => {
  it('names dry, damp and raining in Romanian', () => {
    expect(describeRain(0)).toBe('Uscat');
    expect(describeRain(0.2)).toBe('Umed');
    expect(describeRain(0.8)).toBe('Plouă');
  });
});

describe('describeAir', () => {
  it('names clean, fair and poor air in Romanian', () => {
    expect(describeAir(0.1)).toBe('Curat');
    expect(describeAir(0.4)).toBe('Acceptabil');
    expect(describeAir(0.9)).toBe('Slab');
  });
});

describe('pressureTrend', () => {
  const series = (now: number, before: number) => [bucket(before), ...Array(11).fill(bucket(before)), bucket(now)];
  it('asks for an hour of data when there is not enough', () => {
    expect(pressureTrend([bucket(100000)])).toBe('tendința apare după o oră');
  });
  it('reports a steady pressure', () => {
    expect(pressureTrend(series(100010, 100000))).toBe('stabilă în ultima oră');
  });
  it('reports rising and falling with a decimal comma', () => {
    expect(pressureTrend(series(100120, 100000))).toBe('în creștere cu 1,2 hPa / h');
    expect(pressureTrend(series(99880, 100000))).toBe('în scădere cu 1,2 hPa / h');
  });
});

describe('agoText', () => {
  it('shows seconds under two minutes and minutes after', () => {
    expect(agoText(45)).toBe('45 s');
    expect(agoText(119)).toBe('119 s');
    expect(agoText(150)).toBe('3 min');
  });
});
