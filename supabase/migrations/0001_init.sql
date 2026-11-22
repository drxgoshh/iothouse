create table readings_live (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  temp_c real check (temp_c between -40 and 85),
  humidity real check (humidity between 0 and 100),
  pressure_pa real check (pressure_pa between 30000 and 110000),
  air_raw integer not null check (air_raw between 0 and 4095),
  rain_raw integer not null check (rain_raw between 0 and 4095),
  air_warming boolean not null default false
);
create index readings_live_ts_idx on readings_live (ts);

create table readings_daily (
  day date primary key,
  n integer not null,
  temp_c_median double precision,
  temp_c_min real,
  temp_c_max real,
  humidity_median double precision,
  humidity_min real,
  humidity_max real,
  pressure_pa_median double precision,
  pressure_pa_min real,
  pressure_pa_max real,
  air_raw_median double precision,
  air_raw_min integer,
  air_raw_max integer,
  rain_raw_median double precision,
  rain_raw_min integer,
  rain_raw_max integer
);

alter table readings_live enable row level security;
alter table readings_daily enable row level security;
create policy anon_insert_live on readings_live for insert to anon with check (true);
create policy anon_select_live on readings_live for select to anon using (true);
create policy anon_select_daily on readings_daily for select to anon using (true);
revoke all on readings_live from anon;
grant select, insert on readings_live to anon;
revoke all on readings_daily from anon;
grant select on readings_daily to anon;

create view readings_live_5min with (security_invoker = true) as
select
  date_bin('5 minutes', ts, timestamptz '2000-01-01 00:00:00+00') as bucket,
  avg(temp_c)::real as temp_c,
  avg(humidity)::real as humidity,
  avg(pressure_pa)::real as pressure_pa,
  (avg(air_raw) filter (where not air_warming))::real as air_raw,
  avg(rain_raw)::real as rain_raw
from readings_live
where ts >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc')
group by 1
order by 1;
revoke all on readings_live_5min from anon;
grant select on readings_live_5min to anon;

create function rollup_day(d date) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into readings_daily (day, n, temp_c_median, temp_c_min, temp_c_max, humidity_median, humidity_min, humidity_max, pressure_pa_median, pressure_pa_min, pressure_pa_max, air_raw_median, air_raw_min, air_raw_max, rain_raw_median, rain_raw_min, rain_raw_max)
  select d, count(*)::integer,
    percentile_cont(0.5) within group (order by temp_c),
    min(temp_c),
    max(temp_c),
    percentile_cont(0.5) within group (order by humidity),
    min(humidity),
    max(humidity),
    percentile_cont(0.5) within group (order by pressure_pa),
    min(pressure_pa),
    max(pressure_pa),
    percentile_cont(0.5) within group (order by air_raw) filter (where not air_warming),
    min(air_raw) filter (where not air_warming),
    max(air_raw) filter (where not air_warming),
    percentile_cont(0.5) within group (order by rain_raw),
    min(rain_raw),
    max(rain_raw)
  from readings_live
  where (ts at time zone 'utc')::date = d
  having count(*) > 0
  on conflict (day) do update set
    n = excluded.n,
    temp_c_median = excluded.temp_c_median,
    temp_c_min = excluded.temp_c_min,
    temp_c_max = excluded.temp_c_max,
    humidity_median = excluded.humidity_median,
    humidity_min = excluded.humidity_min,
    humidity_max = excluded.humidity_max,
    pressure_pa_median = excluded.pressure_pa_median,
    pressure_pa_min = excluded.pressure_pa_min,
    pressure_pa_max = excluded.pressure_pa_max,
    air_raw_median = excluded.air_raw_median,
    air_raw_min = excluded.air_raw_min,
    air_raw_max = excluded.air_raw_max,
    rain_raw_median = excluded.rain_raw_median,
    rain_raw_min = excluded.rain_raw_min,
    rain_raw_max = excluded.rain_raw_max;

  delete from readings_live where (ts at time zone 'utc')::date = d;
end $$;

do $$
declare r text;
begin
  revoke execute on function rollup_day(date) from public;
  for r in select rolname from pg_roles where rolname in ('anon', 'authenticated') loop
    execute format('revoke execute on function rollup_day(date) from %I', r);
  end loop;
end $$;

alter publication supabase_realtime add table readings_live;

select cron.schedule(
  'rollup-yesterday',
  '5 0 * * *',
  $cron$select rollup_day((now() at time zone 'utc')::date - 1)$cron$
);
