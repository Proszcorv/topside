import type { Answer, Round } from '../puzzles/rounds';
import { dailyGame } from './dailyRounds';
import type { Game, Scored } from './state';

export interface RoundLog {
  round: Round;
  out: Scored;
}

/** Play a day's saved answers again: the same seed gives the same rounds. */
export function replayDaily(day: string, answers: readonly Answer[]): { game: Game; log: RoundLog[] } {
  const game = dailyGame(day);
  const log: RoundLog[] = [];
  for (const a of answers) {
    const round = game.current;
    log.push({ round, out: game.answer(a) });
    if (game.done) break;
    game.next();
  }
  return { game, log };
}
