import { beforeEach, describe, expect, it } from 'vitest';
import { archiveDays } from './archive';
import { LAUNCH_DAY } from './daily';
import { replayDaily } from './replay';
import { DAILY_ROUNDS } from './state';
import { loadArchive, loadDaily, loadHistory, loadStats, saveArchive, savedDays } from './storage';

/** A Map-backed localStorage, so the storage helpers run under Node. */
function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe('archive', () => {
  beforeEach(() => {
    (globalThis as { localStorage?: Storage }).localStorage = fakeStorage();
  });

  it('offers every day from the first puzzle to yesterday, never today', () => {
    const days = archiveDays('2026-12-19');
    expect(days[0]).toBe('2026-12-18');
    expect(days.at(-1)).toBe(LAUNCH_DAY);
    expect(days).not.toContain('2026-12-19');
    expect(archiveDays(LAUNCH_DAY)).toEqual([]);
  });

  it('keeps its flights out of the daily saves, the history and the stats', () => {
    const day = '2026-12-14';
    const answers = Array.from({ length: DAILY_ROUNDS }, () => ({ value: 1 }));
    saveArchive({ day, answers });
    expect(loadArchive(day).answers).toHaveLength(DAILY_ROUNDS);
    expect(savedDays()).toEqual([]);
    expect(loadDaily(day).answers).toEqual([]);
    expect(loadHistory()).toEqual({});
    expect(loadStats().played).toBe(0);
    expect(localStorage.length).toBe(1);
    expect(localStorage.key(0)).toBe(`leghajo:archive:${day}`);
  });

  it('plays the same rounds as that day\'s daily', () => {
    const day = '2026-12-14';
    const answers = Array.from({ length: DAILY_ROUNDS }, () => null);
    const { log } = replayDaily(day, answers);
    expect(log).toHaveLength(DAILY_ROUNDS);
    expect(log.every((l) => l.out.band === 'miss')).toBe(true);
  });
});
