import { writeFileSync } from "fs";

type Duration = { n: number; sum: number; max: number };

const started = Date.now();
const durations = new Map<string, Duration>();
const events = new Map<string, number>();

export function recordMs(name: string, ms: number): void {
  const row = durations.get(name) ?? { n: 0, sum: 0, max: 0 };
  row.n += 1;
  row.sum += ms;
  if (ms > row.max) row.max = ms;
  durations.set(name, row);
}

export function recordCount(name: string, n = 1): void {
  events.set(name, (events.get(name) ?? 0) + n);
}

export function timed<T>(name: string, work: () => T): T {
  const t = Date.now();
  try {
    return work();
  } finally {
    recordMs(name, Date.now() - t);
  }
}

export async function timedAsync<T>(name: string, work: () => Promise<T>): Promise<T> {
  const t = Date.now();
  try {
    return await work();
  } finally {
    recordMs(name, Date.now() - t);
  }
}

export function timingsSnapshot(): {
  elapsedMs: number;
  durations: Record<string, { n: number; avg: number; max: number }>;
  events: Record<string, number>;
} {
  return {
    elapsedMs: Date.now() - started,
    durations: Object.fromEntries([...durations].map(([name, row]) => [
      name,
      { n: row.n, avg: row.n ? Math.round((row.sum / row.n) * 10) / 10 : 0, max: row.max },
    ])),
    events: Object.fromEntries(events),
  };
}

export function writeTimings(file: string): void {
  writeFileSync(file, JSON.stringify(timingsSnapshot(), null, 2));
}
