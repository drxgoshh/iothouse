import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');

// Stand-ins for what a real Supabase project provides.
const supabaseStubs = `
  create role anon nologin;
  create schema cron;
  create function cron.schedule(name text, sched text, cmd text) returns bigint
    language sql as $$ select 1::bigint $$;
  create publication supabase_realtime;
  grant usage on schema public to anon;
  alter default privileges in schema public grant all on tables to anon;
  alter default privileges in schema public grant all on functions to anon;
`;

let db: PGlite;
beforeEach(async () => {
  db = new PGlite();
  await db.exec(supabaseStubs);
  await db.exec(migration);
});

const day = '2026-01-10';
const insert = (ts: string, f: Record<string, unknown> = {}) => {
  const row = { temp_c: 20, humidity: 50, pressure_pa: 101000, air_raw: 1000, rain_raw: 4000, air_warming: false, ...f };
  return db.query(
    `insert into readings_live (ts, temp_c, humidity, pressure_pa, air_raw, rain_raw, air_warming)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [ts, row.temp_c, row.humidity, row.pressure_pa, row.air_raw, row.rain_raw, row.air_warming],
  );
};
const daily = async () => (await db.query<any>('select * from readings_daily order by day')).rows;

describe('rollup_day', () => {
  it('computes median, min and max per sensor', async () => {
    for (const [i, v] of [1, 2, 3, 100].entries()) await insert(`${day}T10:0${i}:00Z`, { air_raw: v });
    await db.exec(`select rollup_day('${day}')`);
    const [r] = await daily();
    expect(Number(r.air_raw_median)).toBe(2.5);
    expect(r.air_raw_min).toBe(1);
    expect(r.air_raw_max).toBe(100);
    expect(r.n).toBe(4);
  });

  it('excludes warm-up rows from air stats but not from other sensors', async () => {
    await insert(`${day}T10:00:00Z`, { air_raw: 4000, air_warming: true, temp_c: 30 });
    await insert(`${day}T10:01:00Z`, { air_raw: 1000, temp_c: 10 });
    await db.exec(`select rollup_day('${day}')`);
    const [r] = await daily();
    expect(Number(r.air_raw_max)).toBe(1000);
    expect(Number(r.temp_c_max)).toBe(30);
  });

  it('deletes only the rolled-up day from the live table', async () => {
    await insert(`${day}T23:59:59Z`);
    await insert('2026-01-11T00:00:01Z');
    await db.exec(`select rollup_day('${day}')`);
    const left = await db.query<any>('select ts from readings_live');
    expect(left.rows).toHaveLength(1);
  });

  it('is idempotent when run twice', async () => {
    await insert(`${day}T10:00:00Z`, { air_raw: 7 });
    await db.exec(`select rollup_day('${day}')`);
    const first = await daily();
    await db.exec(`select rollup_day('${day}')`);
    expect(await daily()).toEqual(first);
  });

  it('writes nothing for a day with no rows', async () => {
    await db.exec(`select rollup_day('${day}')`);
    expect(await daily()).toHaveLength(0);
  });
});

describe('anon access', () => {
  const asAnon = async (sql: string) => {
    await db.exec('set role anon');
    try { return await db.query(sql); } finally { await db.exec('reset role'); }
  };

  it('can insert and read live readings', async () => {
    await asAnon(`insert into readings_live (air_raw, rain_raw) values (1, 2)`);
    expect((await asAnon('select * from readings_live')).rows).toHaveLength(1);
  });

  it('is stopped by range check constraints', async () => {
    await expect(asAnon(`insert into readings_live (humidity, air_raw, rain_raw) values (150, 1, 2)`)).rejects.toThrow(/check/i);
  });

  it('cannot update or delete live readings', async () => {
    await insert(`${day}T10:00:00Z`);
    await expect(asAnon(`update readings_live set air_raw = 1`)).rejects.toThrow();
    await expect(asAnon(`delete from readings_live`)).rejects.toThrow();
  });

  it('can read but not write daily rows', async () => {
    await insert(`${day}T10:00:00Z`);
    await db.exec(`select rollup_day('${day}')`);
    expect((await asAnon('select * from readings_daily')).rows).toHaveLength(1);
    await expect(asAnon(`delete from readings_daily`)).rejects.toThrow();
    await expect(asAnon(`insert into readings_daily (day, n) values ('2026-02-01', 1)`)).rejects.toThrow();
  });

  it('cannot call rollup_day', async () => {
    await expect(asAnon(`select rollup_day('${day}')`)).rejects.toThrow(/permission/i);
  });
});

describe('readings_live_5min', () => {
  it('averages today-only rows into 5 minute buckets', async () => {
    const now = new Date();
    const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
    await insert(new Date(base.getTime() + 60_000).toISOString(), { air_raw: 100 });
    await insert(new Date(base.getTime() + 120_000).toISOString(), { air_raw: 300 });
    await insert('2020-01-01T00:01:00Z', { air_raw: 999 });
    const rows = (await db.query<any>('select * from readings_live_5min')).rows;
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].air_raw)).toBe(200);
  });
});
