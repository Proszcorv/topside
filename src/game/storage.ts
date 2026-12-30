import type { Answer } from '../puzzles/rounds';
import type { Chosen } from './cosmetics';
import { addDays } from './daily';
import type { Band } from './types';

const PREFIX = 'leghajo:';

/** Today's progress, so a reload can neither replay nor skip a round. */
export interface DailySave {
  day: string;
  answers: Answer[];
  /** Index of the round last shown; if it has no answer yet, a reload counts it as timed out. */
  started: number;
}

/** Index of a round that was shown but never answered (the page was reloaded or closed), or null. */
export function cutOffRound(s: DailySave): number | null {
  return s.started >= 0 && s.started === s.answers.length ? s.started : null;
}

/** What the player reads about a round lost that way. */
export const cutOffText = (index: number): string =>
  `Round ${index + 1} counts as time up: the page was reloaded or closed before you answered.`;

export interface Stats {
  lastDay: string | null;
  streak: number;
  bestStreak: number;
  played: number;
  bestAltitude: number;
  endlessBest: number;
  /** Longest endless run, in seconds. */
  endlessBestTime: number;
}

const EMPTY_STATS: Stats = { lastDay: null, streak: 0, bestStreak: 0, played: 0, bestAltitude: 0, endlessBest: 0, endlessBestTime: 0 };

/** localStorage may be missing or blocked (private mode, file://); then nothing is kept. */
function read<T>(key: string): T | null {
  try {
    const s = localStorage.getItem(PREFIX + key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

let onWrite: ((key: string) => void) | null = null;

/** Be told of every save written (the profile sync uses it). */
export function watchWrites(fn: (key: string) => void): void {
  onWrite = fn;
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // storage unavailable or full: the game still works, it just forgets
  }
  onWrite?.(PREFIX + key);
}

/** Whether the how-to-play sheet was shown once (it opens by itself on the first visit). */
export function seenHowTo(): boolean {
  return read<boolean>('howto') === true;
}

export function markHowTo(): void {
  write('howto', true);
}

export function loadDaily(day: string): DailySave {
  const s = read<DailySave>(`daily:${day}`);
  return s && s.day === day && Array.isArray(s.answers) ? s : { day, answers: [], started: -1 };
}

export function saveDaily(s: DailySave): void {
  write(`daily:${s.day}`, s);
}

export function clearDaily(day: string): void {
  try {
    localStorage.removeItem(`${PREFIX}daily:${day}`);
  } catch {
    // ignore
  }
}

export function loadStats(): Stats {
  return { ...EMPTY_STATS, ...read<Partial<Stats>>('stats') };
}

export function saveStats(s: Stats): void {
  write('stats', s);
}

/** Stats after finishing `day`'s puzzle; finishing the same day twice changes nothing. */
export function recordDaily(s: Stats, day: string, altitude: number): Stats {
  if (s.lastDay === day) return s;
  const streak = s.lastDay === addDays(day, -1) ? s.streak + 1 : 1;
  return {
    ...s,
    lastDay: day,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    played: s.played + 1,
    bestAltitude: Math.max(s.bestAltitude, altitude),
  };
}

/** One finished daily, kept for the history calendar. */
export interface DayRecord {
  altitude: number;
  bands: Band[];
}

export type History = Record<string, DayRecord>;

export function loadHistory(): History {
  const h = read<History>('history');
  return h && typeof h === 'object' ? h : {};
}

/** Keep `day`'s result; the first record of a day wins (a replay cannot change it). */
export function recordHistory(day: string, rec: DayRecord): History {
  const h = loadHistory();
  if (!h[day]) {
    h[day] = rec;
    write('history', h);
  }
  return h;
}

/** Days with a saved daily in storage, finished or not (for rebuilding history). */
export function savedDays(): string[] {
  const days: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(`${PREFIX}daily:`)) days.push(k.slice(PREFIX.length + 6));
    }
  } catch {
    // no storage
  }
  return days.sort();
}

/**
 * A past day's puzzle played from the archive. Kept apart from the daily
 * saves (its own key prefix): an archive flight counts nowhere, neither in
 * the streak, the stats and the history nor online.
 */
export interface ArchiveSave {
  day: string;
  answers: Answer[];
}

/** Endless: how often each category and question type came up, over all runs (this device). */
export function loadEndlessSeen(): Record<string, number> {
  return read<Record<string, number>>('endlessSeen') ?? {};
}

export function saveEndlessSeen(seen: Record<string, number>): void {
  write('endlessSeen', seen);
}

export function loadArchive(day: string): ArchiveSave {
  const s = read<ArchiveSave>(`archive:${day}`);
  return s && s.day === day && Array.isArray(s.answers) ? s : { day, answers: [] };
}

export function saveArchive(s: ArchiveSave): void {
  write(`archive:${s.day}`, s);
}

/** The ship decorations the player switched on (see cosmetics.ts; locked ones stay off). */
export function loadCosmetics(): Chosen {
  const c = read<Chosen>('cosmetics');
  return c && typeof c === 'object' ? c : {};
}

/**
 * Keep a choice, stamped with its time so the newest one wins across devices.
 * Always later than the choice it replaces, even if another device's clock is ahead.
 */
export function saveCosmetics(c: Chosen, now = Date.now()): void {
  const before = loadCosmetics().at;
  write('cosmetics', { ...c, at: Math.max(now, (typeof before === 'number' ? before : 0) + 1) });
}
