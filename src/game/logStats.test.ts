import { describe, expect, it } from 'vitest';
import type { Answer } from '../puzzles/rounds';
import { dailyGame } from './dailyRounds';
import { logFromBands, logStats } from './logStats';
import { replayDaily } from './replay';
import type { History } from './storage';

/** A day's answers: exact numbers for the guess rounds, time-outs for the rest. */
function guessesOnly(day: string): Answer[] {
  const g = dailyGame(day);
  const answers: Answer[] = [];
  while (true) {
    const r = g.current;
    const a: Answer = r.kind === 'guess' ? { value: r.subject.value } : null;
    answers.push(a);
    g.answer(a);
    if (g.done) return answers;
    g.next();
  }
}

describe('flight log stats', () => {
  it('counts bullseyes, clean days, combos and categories', () => {
    const day = '2026-12-10';
    const answers = guessesOnly(day);
    const { game } = replayDaily(day, answers);
    const history: History = {
      [day]: { altitude: game.altitude, bands: [...game.bands] },
      '2026-12-09': { altitude: 2000, bands: ['great', 'good', 'ok', 'great', 'good', 'ok', 'great'] },
    };
    const s = logStats(history, [{ day, answers }]);
    const guesses = answers.filter((a) => a !== null).length;
    expect(s.bullseyes).toBe(guesses);
    expect(s.clean).toBe(1); // the made-up day has no bad or miss
    expect(s.bestCombo).toBe(1); // guesses alternate with time-outs
    expect(s.categories.reduce((n, c) => n + c.answers, 0)).toBe(7);
    expect(s.categories.reduce((n, c) => n + c.perfect, 0)).toBe(guesses);
    // one answer per category is too few to call any the strongest
    expect(s.strongest).toBeUndefined();
  });

  it('names the strongest and weakest category from enough answers', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'];
    const s = logStats({}, days.map((day) => ({ day, answers: guessesOnly(day) })));
    expect(s.strongest).toBeDefined();
    expect(s.weakest).toBeDefined();
    expect(s.strongest).not.toBe(s.weakest);
    expect(s.categories[0].good / s.categories[0].answers).toBeGreaterThanOrEqual(s.categories.at(-1)!.good / s.categories.at(-1)!.answers);
  });

  it('skips a day that cannot be replayed', () => {
    expect(logStats({}, [{ day: '2026-12-10', answers: [{ id: 'no-such-thing' }] }]).categories).toEqual(expect.any(Array));
  });
});

describe('a group member\'s flight log', () => {
  it('rebuilds the same stats from the bands alone', () => {
    const history: History = {};
    const saves = ['2026-12-10', '2026-12-12', '2026-12-19'].map((day) => {
      const answers = guessesOnly(day);
      const { game } = replayDaily(day, answers);
      history[day] = { altitude: game.altitude, bands: [...game.bands] };
      return { day, answers };
    });
    expect(logFromBands(history)).toEqual(logStats(history, saves));
  });
});
