import { getClient } from './client';
import type { Bucket, DailyRow, Reading } from './types';

export async function fetchLatest(): Promise<Reading | null> {
  const { data, error } = await getClient()
    .from('readings_live').select('*').order('id', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data as Reading | null;
}

export async function fetchToday5min(): Promise<Bucket[]> {
  const { data, error } = await getClient().from('readings_live_5min').select('*');
  if (error) throw error;
  return (data ?? []) as Bucket[];
}

export async function fetchDaily(days: number): Promise<DailyRow[]> {
  const { data, error } = await getClient()
    .from('readings_daily').select('*').order('day', { ascending: false }).limit(days);
  if (error) throw error;
  return ((data ?? []) as DailyRow[]).reverse();
}

export function subscribeLive(onRow: (r: Reading) => void, onReconnect: () => void): () => void {
  const client = getClient();
  let subscribedBefore = false;
  const channel = client
    .channel('readings-live')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'readings_live' },
      (payload) => onRow(payload.new as Reading))
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      if (subscribedBefore) onReconnect();
      subscribedBefore = true;
    });
  return () => { void client.removeChannel(channel); };
}
