import type { Answer, Round } from '../puzzles/rounds';
import { mulberry32 } from '../render/random';
import { seedFor } from './daily';
import { DAILY_ROUNDS, Game, type Scored } from './state';

export interface RoundLog {
  round: Round;
  out: Scored;
}

/** Play a day's saved answers again: the same seed gives the same rounds. */
export function replayDaily(day: string, answers: readonly Answer[]): { game: Game; log: RoundLog[] } {
  const game = new Game(mulberry32(seedFor(day)), { total: DAILY_ROUNDS });
  const log: RoundLog[] = [];
  for (const a of answers) {
    const round = game.current;
    log.push({ round, out: game.answer(a) });
    if (game.done) break;
    game.next();
  }
  return { game, log };
}
