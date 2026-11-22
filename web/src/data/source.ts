import type { Bucket, DailyRow, Reading } from './types';

export type DataSource = {
  fetchLatest(): Promise<Reading | null>;
  fetchToday5min(): Promise<Bucket[]>;
  fetchDaily(days: number): Promise<DailyRow[]>;
  subscribeLive(onRow: (r: Reading) => void, onReconnect: () => void): () => void;
};
