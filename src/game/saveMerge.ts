import { addDays } from './daily';

/**
 * Merging the saves of two devices of one profile. Saves are raw
 * localStorage strings keyed as in storage.ts ('leghajo:…'). Only progress
 * is merged; device settings (sound, the rules sheet seen…) stay put.
 */

const P = 'leghajo:';

/** Whether a key is progress that follows the profile. */
export function isSynced(key: string): boolean {
  return (
    key.startsWith(`${P}daily:`) ||
    key.startsWith(`${P}archive:`) ||
    key === `${P}history` ||
    key === `${P}stats` ||
    key === `${P}sent` ||
    key === `${P}cosmetics`
  );
}

export type Saves = Record<string, string>;

function parse<T>(s: string | undefined): T | null {
  if (s === undefined) return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

const answers = (s: string | undefined) => {
  const v = parse<{ answers?: unknown[]; started?: number }>(s);
  return { n: Array.isArray(v?.answers) ? v.answers.length : -1, started: typeof v?.started === 'number' ? v.started : -1 };
};

/** Of two saves of one day, the one further along (more answers, then a later round started). */
function further(a: string | undefined, b: string | undefined): string | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  const x = answers(a);
  const y = answers(b);
  if (y.n !== x.n) return y.n > x.n ? b : a;
  return y.started > x.started ? b : a;
}

/** When a ship design was picked (0: not known). */
const pickedAt = (s: string): number => {
  const at = parse<{ at?: unknown }>(s)?.at;
  return typeof at === 'number' ? at : 0;
};

interface StatsLike {
  lastDay: string | null;
  streak: number;
  bestStreak: number;
  played: number;
  bestAltitude: number;
  endlessBest: number;
  endlessBestTime: number;
}

/** The longest run of days in a row, and the run that ends on the last day. */
export function runs(days: string[]): { longest: number; last: number } {
  let longest = 0;
  let cur = 0;
  let prev: string | null = null;
  for (const d of days) {
    cur = prev !== null && addDays(prev, 1) === d ? cur + 1 : 1;
    longest = Math.max(longest, cur);
    prev = d;
  }
  return { longest, last: cur };
}

/** The two devices' progress as one: every day flown on either counts. */
export function mergeSaves(local: Saves, remote: Saves): Saves {
  const out: Saves = {};
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)].filter(isSynced));
  for (const k of keys) {
    if (k.startsWith(`${P}daily:`) || k.startsWith(`${P}archive:`)) {
      const v = further(local[k], remote[k]);
      if (v !== undefined) out[k] = v;
    }
  }

  // the history: every day of both (a day's first record stands)
  const history = { ...(parse<Record<string, { altitude: number }>>(remote[`${P}history`]) ?? {}), ...(parse<Record<string, { altitude: number }>>(local[`${P}history`]) ?? {}) };
  if (Object.keys(history).length) out[`${P}history`] = JSON.stringify(history);

  // the stats: the daily part from the merged history, the rest the best of both
  const a = parse<Partial<StatsLike>>(local[`${P}stats`]);
  const b = parse<Partial<StatsLike>>(remote[`${P}stats`]);
  if (a || b) {
    const days = Object.keys(history).sort();
    const r = runs(days);
    const max = (f: keyof StatsLike) => Math.max(Number(a?.[f] ?? 0) || 0, Number(b?.[f] ?? 0) || 0);
    const lastDays = [a?.lastDay, b?.lastDay, days[days.length - 1]].filter((d): d is string => typeof d === 'string').sort();
    const lastDay = lastDays[lastDays.length - 1] ?? null;
    // the streak that ends on the last day: from the history when it has that day
    const streak = days.length && days[days.length - 1] === lastDay ? r.last : (a?.lastDay === lastDay ? a?.streak : b?.streak) ?? 0;
    const stats: StatsLike = {
      lastDay,
      streak,
      bestStreak: Math.max(max('bestStreak'), r.longest, streak),
      played: Math.max(max('played'), days.length),
      bestAltitude: Math.max(max('bestAltitude'), ...Object.values(history).map((h) => Number(h?.altitude) || 0)),
      endlessBest: max('endlessBest'),
      endlessBestTime: max('endlessBestTime'),
    };
    out[`${P}stats`] = JSON.stringify(stats);
  }

  // the days sent online: both
  const sent = [...new Set([...(parse<string[]>(remote[`${P}sent`]) ?? []), ...(parse<string[]>(local[`${P}sent`]) ?? [])])].sort().slice(-60);
  if (sent.length) out[`${P}sent`] = JSON.stringify(sent);

  // the ship design: the one picked last (without a time, from before 2026-12-30: this device's)
  const mine = local[`${P}cosmetics`];
  const theirs = remote[`${P}cosmetics`];
  const cos = mine === undefined || (theirs !== undefined && pickedAt(theirs) > pickedAt(mine)) ? theirs : mine;
  if (cos !== undefined) out[`${P}cosmetics`] = cos;
  return out;
}

/** Whether two sets of saves hold the same (key order aside). */
export function sameSaves(a: Saves, b: Saves): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}
