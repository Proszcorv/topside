import { BANDS } from '../game/scoring';
import type { Band } from '../game/types';
import { online, rpc } from './api';

/** How many players landed each band on each round of one daily. */
export interface RoundStats {
  /** Players who sent the day. */
  players: number;
  /** rounds[i][b]: players with band BANDS[b] on round i + 1. */
  rounds: number[][];
}

/** Fewer players than this and the shares mean little: show nothing. */
export const MIN_PLAYERS = 5;

interface Row {
  round: number;
  band: number;
  players: number;
}

/** The server's rows (round 1–7, band digit 0–5, count) as a 7×6 table. */
export function toRoundStats(rows: readonly Row[]): RoundStats {
  const rounds = Array.from({ length: 7 }, () => BANDS.map(() => 0));
  for (const r of rows) {
    const round = Number(r.round);
    const band = Number(r.band);
    if (round >= 1 && round <= 7 && band >= 0 && band < BANDS.length) rounds[round - 1][band] = Number(r.players) || 0;
  }
  const players = Math.max(0, ...rounds.map((c) => c.reduce((a, b) => a + b, 0)));
  return { players, rounds };
}

/** Percent of players at `band` or better on one round (0–100, rounded). */
export function shareAtLeast(counts: readonly number[], band: Band): number {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return 0;
  const upTo = BANDS.indexOf(band);
  const good = counts.slice(0, upTo + 1).reduce((a, b) => a + b, 0);
  return Math.round((good / total) * 100);
}

/** A day's per-round stats, or null (offline, SQL not run, or too few players). */
export async function fetchRoundStats(day: string): Promise<RoundStats | null> {
  if (!online) return null;
  const res = await rpc<Row[]>('daily_round_stats', { p_day: day });
  if (!res.ok || !Array.isArray(res.data)) return null;
  const stats = toRoundStats(res.data);
  return stats.players >= MIN_PLAYERS ? stats : null;
}
