export type Sensor = 'temp_c' | 'humidity' | 'pressure_pa' | 'air_raw' | 'rain_raw';

export type Reading = {
  id: number;
  ts: string;
  temp_c: number | null;
  humidity: number | null;
  pressure_pa: number | null;
  air_raw: number;
  rain_raw: number;
  air_warming: boolean;
};

export type Bucket = { bucket: string } & Record<Sensor, number | null>;

export type DailyRow = { day: string; n: number } & Record<`${Sensor}_${'median' | 'min' | 'max'}`, number | null>;
