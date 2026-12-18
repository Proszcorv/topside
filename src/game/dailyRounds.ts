import { templatesFor } from '../puzzles/templates';
import { mulberry32 } from '../render/random';
import { addDays, seedFor } from './daily';
import { DAILY_ROUNDS, Game, questionKey, RoundSource, type Avoid } from './state';

/**
 * From this day on a daily steers away from the previous days' question
 * types and questions. Days before it keep their original rounds, so saved
 * answers still replay to the same results.
 */
export const VARIETY_FROM = '2026-12-19';
/** How many earlier days a daily looks back at. */
const LOOKBACK = 2;

const roundsMemo = new Map<string, string[][]>();

/** Template ids and question keys of a day's rounds. */
function dayRounds(day: string): string[][] {
  const hit = roundsMemo.get(day);
  if (hit) return hit;
  const src = new RoundSource(mulberry32(seedFor(day)), dailyAvoid(day), templatesFor(day));
  const out: string[][] = [[], []];
  for (let i = 0; i < DAILY_ROUNDS; i++) {
    const r = src.get(i);
    out[0].push(r.template.id);
    out[1].push(questionKey(r));
  }
  roundsMemo.set(day, out);
  return out;
}

/** What a day's daily should not repeat: the last LOOKBACK days' rounds. */
export function dailyAvoid(day: string): Avoid | undefined {
  if (day < VARIETY_FROM) return undefined;
  const templates = new Set<string>();
  const questions = new Set<string>();
  for (let k = 1; k <= LOOKBACK; k++) {
    const prev = addDays(day, -k);
    const [t, q] = dayRounds(prev);
    // only yesterday's types count as stale; questions stay out for longer
    if (k === 1) t.forEach((x) => templates.add(x));
    q.forEach((x) => questions.add(x));
  }
  return { templates, questions };
}

/** A fresh game of a day's daily. */
export function dailyGame(day: string): Game {
  return new Game(mulberry32(seedFor(day)), { total: DAILY_ROUNDS, avoid: dailyAvoid(day), templates: templatesFor(day) });
}
