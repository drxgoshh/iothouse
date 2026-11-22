import type { Reading } from '../data/types';

const CAPACITY = 200;
const STALE_MS = 15_000;

export class LiveStore {
  private rows: Reading[] = [];

  push(r: Reading): boolean {
    const last = this.rows.at(-1);
    if (last && r.id <= last.id) return false;
    this.rows.push(r);
    if (this.rows.length > CAPACITY) this.rows.shift();
    return true;
  }

  latest(): Reading | null {
    return this.rows.at(-1) ?? null;
  }

  recent(): Reading[] {
    return [...this.rows];
  }

  isStale(nowMs: number): boolean {
    const last = this.latest();
    return !last || nowMs - Date.parse(last.ts) > STALE_MS;
  }
}
