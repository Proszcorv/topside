import { clock } from '../ui/end';
import { describe, expect, it } from 'vitest';
import { addDays, dayNumber, LAUNCH_DAY, msUntilNextDay, seedFor, todayKey } from './daily';
import { rankFor, shareText } from './rank';
import { cutOffRound, recordDaily, type Stats } from './storage';

describe('daily seed', () => {
  it('uses the Budapest date', () => {
    // 23:30 UTC on 11 Dec is already 12 Dec in Budapest (UTC+1)
    expect(todayKey(new Date('2026-12-11T23:30:00Z'))).toBe('2026-12-12');
    expect(todayKey(new Date('2026-12-11T22:30:00Z'))).toBe('2026-12-11');
    // summer time (UTC+2)
    expect(todayKey(new Date('2027-07-01T22:30:00Z'))).toBe('2027-07-02');
  });

  it('numbers days from launch and steps over month ends', () => {
    expect(dayNumber(LAUNCH_DAY)).toBe(1);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(dayNumber('2027-01-01')).toBe(22);
  });

  it('gives each day its own stable seed', () => {
    expect(seedFor('2026-12-11')).toBe(seedFor('2026-12-11'));
    expect(seedFor('2026-12-11')).not.toBe(seedFor('2026-12-12'));
  });

  it('counts down to Budapest midnight', () => {
    expect(msUntilNextDay(new Date('2026-12-11T22:00:00Z'))).toBe(3_600_000);
  });
});

describe('stats', () => {
  const empty: Stats = { lastDay: null, streak: 0, bestStreak: 0, played: 0, bestAltitude: 0, endlessBest: 0, endlessBestTime: 0 };

  it('extends the streak on consecutive days and resets after a gap', () => {
    let s = recordDaily(empty, '2026-12-11', 900);
    s = recordDaily(s, '2026-12-12', 1200);
    expect(s).toMatchObject({ streak: 2, bestStreak: 2, played: 2, bestAltitude: 1200 });
    expect(recordDaily(s, '2026-12-12', 2000)).toBe(s);
    s = recordDaily(s, '2026-12-14', 100);
    expect(s).toMatchObject({ streak: 1, bestStreak: 2, played: 3 });
  });
});

describe('rank and share', () => {
  it('ranks by altitude', () => {
    expect(rankFor(0)).toBe('Stuck in the sewer');
    expect(rankFor(1000)).toBe('Out of the smog');
    expect(rankFor(2299)).toBe('Above Piltover');
    expect(rankFor(2300)).toBe('To the stars');
  });

  it('shares without spoilers', () => {
    const bands = ['perfect', 'great', 'good', 'ok', 'bad', 'miss'] as const;
    const t = shareText({ day: 3, altitude: 1520, bands, url: 'https://example.test/' });
    expect(t.split('\n')).toEqual(['Topside #3 – 1,520 m', '🌟🟦🟨🟩🟫⬛', '🏙️ Out of the smog', 'https://example.test/']);
    const full = shareText({ day: 3, altitude: 2400, bands, url: 'https://example.test/', streak: 5, combo: 3, better: 72 });
    expect(full.split('\n')).toEqual(['Topside #3 – 2,400 m', '🌟🟦🟨🟩🟫⬛', '✨ To the stars', '🔥 5-day streak · ⚡ 3 in a row', "📈 Better than 72% of today's flyers", 'https://example.test/']);
    // a 1-day streak and a 1-long combo add nothing
    expect(shareText({ day: 3, altitude: 100, bands, url: 'u', streak: 1, combo: 1 }).split('\n')).toHaveLength(4);
  });
});

describe('clock', () => {
  it('formats run times', () => {
    expect(clock(41)).toBe('0:41');
    expect(clock(125.7)).toBe('2:05');
    expect(clock(3725)).toBe('1:02:05');
  });
});

describe('a round cut off by a reload', () => {
  const save = (answers: number, started: number) => ({ day: '2026-12-30', answers: Array(answers).fill(null), started });
  it('is the round shown without an answer', () => {
    expect(cutOffRound(save(0, 0))).toBe(0);
    expect(cutOffRound(save(6, 6))).toBe(6);
  });
  it('is none between rounds, before the start and after the end', () => {
    expect(cutOffRound(save(0, -1))).toBeNull();
    expect(cutOffRound(save(3, 2))).toBeNull();
    expect(cutOffRound(save(7, 6))).toBeNull();
  });
});
