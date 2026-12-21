import { describe, expect, it } from 'vitest';
import { champions, items } from '../data';
import { evaluate, hasPerfect, makeGuessRound, makeNameRound, type GuessRound, type NameRound } from '../puzzles/rounds';
import { canName, CLOSEST_TEMPLATES, MONSTERS_FROM, valuesOf, type NameableTemplate } from '../puzzles/templates';
import { mulberry32 } from '../render/random';
import { bandFor, climbFor, CLIMB, nextCombo } from './scoring';
import { NameIndex, normalize } from './search';
import { CATEGORY_BLOCK, DAILY_ROUNDS, ENDLESS_START, Game, questionKey, RoundSource, SINK, sinkRate } from './state';

const tpl = (id: string) => CLOSEST_TEMPLATES.find((t) => t.id === id)!;
const nameable = (id: string) => tpl(id) as NameableTemplate;
const item = (name: string) => items.find((i) => i.name === name)!;

describe('skin, skin line and region templates', () => {
  it('are guess-only and have plenty of sensible subjects', () => {
    for (const id of ['skin-year', 'skin-cost', 'skin-line', 'region-size']) {
      const t = tpl(id);
      expect(canName(t), id).toBe(false);
      expect(valuesOf(t).length, id).toBeGreaterThanOrEqual(10);
    }
  });

  it('use real data', () => {
    const v = (id: string, name: string) => valuesOf(tpl(id)).find((s) => s.name === name)?.value;
    expect(v('skin-year', 'Dynasty Ahri')).toBe(2011);
    // price tiers are evened out: 1350 RP is no longer the answer to most questions
    const tiers = new Map<number, number>();
    for (const s of valuesOf(tpl('skin-cost'))) tiers.set(s.value, (tiers.get(s.value) ?? 0) + 1);
    expect(tiers.get(1350)).toBe(tiers.get(975));
    expect(tiers.size).toBeGreaterThanOrEqual(5);
    expect(v('skin-line', 'Star Guardian')).toBeGreaterThan(10);
    expect(v('skin-line', 'Legacy')).toBeUndefined();
    expect(v('region-size', 'Ionia')).toBeGreaterThan(15);
    expect(v('lore-height', 'Jinx')).toBe(160);
    expect(v('lore-height', 'Galio')).toBeUndefined();
    expect(v('lore-giant', 'Galio')).toBe(49);
    expect(v('lore-age', 'Annie')).toBe(9);
    expect(v('lore-height', 'Mel')).toBe(172); // official Arcane height
    expect(v('lore-age', 'Leona')).toBeUndefined(); // Aspect host: left out
    expect(v('lore-age', 'Nasus')).toBeGreaterThan(3000);
  });

  it('are never picked for name rounds', () => {
    const src = new RoundSource(mulberry32(5));
    for (let i = 0; i < 60; i += 2) expect(canName(src.get(i).template)).toBe(true);
  });
});

describe('normalize', () => {
  it('ignores case, accents and punctuation', () => {
    expect(normalize("Kai'Sa")).toBe('kaisa');
    expect(normalize('Nunu & Willump')).toBe('nunuwillump');
    expect(normalize('ÁRVÍZtűrő')).toBe('arvizturo');
  });
});

describe('NameIndex', () => {
  const champs = new NameIndex(champions);
  const its = new NameIndex(items);

  it('finds by prefix, accent- and case-insensitive', () => {
    expect(champs.search('kais')[0].name).toBe("Kai'Sa");
    expect(champs.search('KAÍ')[0].name).toBe("Kai'Sa");
  });

  it('ranks whole-name prefixes before later words', () => {
    const r = its.search('edge').map((i) => i.name);
    expect(r).toContain('Infinity Edge');
    expect(r.indexOf('Edge of Night')).toBeLessThan(r.indexOf('Infinity Edge'));
  });

  it('leaves out excluded ids and finds exact names', () => {
    const ahri = champs.exact('ahri')!;
    expect(ahri.name).toBe('Ahri');
    expect(champs.search('ahri', new Set([ahri.id]))).toHaveLength(0);
  });
});

describe('bandFor', () => {
  it('maps relative deviation to six bands', () => {
    expect(bandFor('name', 0, 200)).toBe('perfect');
    expect(bandFor('name', 1, 200)).toBe('great');
    expect(bandFor('name', 20, 200)).toBe('great');
    expect(bandFor('name', -200, 200)).toBe('good');
    expect(bandFor('name', 500, 200)).toBe('ok');
    expect(bandFor('name', 1000, 200)).toBe('bad');
    expect(bandFor('name', 1001, 200)).toBe('miss');
  });

  it('is more lenient for guessing a number', () => {
    expect(bandFor('guess', 60, 200)).toBe('great');
    expect(bandFor('name', 60, 200)).toBe('good');
  });

  it('keeps perfect for the exact value only', () => {
    expect(bandFor('guess', 0, 2)).toBe('perfect');
    expect(bandFor('guess', 1, 4)).toBe('great');
    expect(bandFor('guess', -2, 200)).toBe('great');
  });
});

describe('endless sinking', () => {
  it('speeds up with every answer, up to a cap', () => {
    expect(sinkRate(0)).toBe(SINK.start);
    expect(sinkRate(10)).toBeGreaterThan(sinkRate(5));
    expect(sinkRate(1000)).toBe(SINK.max);
    // it keeps speeding up: 40 answers in, it sinks several times faster than at 10
    expect(sinkRate(40) / sinkRate(10)).toBeGreaterThan(5);
  });

  it('drains altitude down to the bottom', () => {
    const g = new Game(mulberry32(1), { total: Infinity, startAltitude: 100 });
    expect(g.drain(60)).toBe(false);
    expect(g.altitude).toBe(40);
    expect(g.drain(60)).toBe(true);
    expect(g.altitude).toBe(0);
  });
});

describe('combo', () => {
  it('builds on perfect/great/good answers and breaks on anything worse', () => {
    let c = 0;
    c = nextCombo(c, 'perfect');
    c = nextCombo(c, 'great');
    c = nextCombo(c, 'good');
    expect(c).toBe(3);
    expect(nextCombo(c, 'ok')).toBe(0);
  });

  it('multiplies climbs only, up to ×2', () => {
    expect(climbFor('perfect', 1)).toBe(CLIMB.perfect);
    expect(climbFor('perfect', 3)).toBe(Math.round(CLIMB.perfect * 1.5));
    expect(climbFor('good', 10)).toBe(CLIMB.good * 2);
    expect(climbFor('miss', 5)).toBe(CLIMB.miss);
  });
});

describe('name rounds', () => {
  it('always have a perfect answer, for every nameable template', () => {
    for (const t of CLOSEST_TEMPLATES.filter(canName)) {
      const rng = mulberry32(7);
      for (let i = 0; i < 50; i++) expect(hasPerfect(makeNameRound(t, rng)), t.id).toBe(true);
    }
  });

  it('score an answer and list the best ones', () => {
    const round: NameRound = { kind: 'name', template: nameable('item-gold'), target: 3500 };
    const out = evaluate(round, { id: item('Infinity Edge').id });
    expect(out.band).toBe('perfect');
    expect(out.best.names[0]).toBe('Infinity Edge');
    expect(evaluate(round, { id: item('Boots').id }).band).toBe('miss');
    expect(evaluate(round, null)).toMatchObject({ band: 'miss', mine: null });
  });
});

describe('guess rounds', () => {
  it('score a typed number against the real value', () => {
    const ie = item('Infinity Edge');
    const round: GuessRound = { kind: 'guess', template: tpl('item-gold'), subject: { id: ie.id, name: ie.name, value: ie.gold } };
    expect(evaluate(round, { value: 3500 }).band).toBe('perfect');
    expect(evaluate(round, { value: 3450 }).band).toBe('great');
    expect(evaluate(round, { value: 3300 }).band).toBe('good');
    expect(evaluate(round, { value: 3000 }).band).toBe('ok');
    expect(evaluate(round, { value: 1000 }).band).toBe('miss');
    expect(evaluate(round, null).band).toBe('miss');
  });

  it('do not ask about the same subject twice', () => {
    const t = tpl('champ-range');
    const avoid = new Set(champions.slice(1).map((c) => c.id));
    expect(makeGuessRound(t, mulberry32(1), avoid).subject.id).toBe(champions[0].id);
  });
});

describe('RoundSource', () => {
  const sig = (seed: number) => {
    const s = new RoundSource(mulberry32(seed));
    return Array.from({ length: DAILY_ROUNDS }, (_, i) => {
      const r = s.get(i);
      return `${r.kind}:${r.template.id}:${r.kind === 'name' ? r.target : r.subject.id}`;
    });
  };

  it('is deterministic for a seed', () => {
    expect(sig(42)).toEqual(sig(42));
    expect(sig(42)).not.toEqual(sig(43));
  });

  it('alternates name and guess rounds without repeating a template in a row', () => {
    const a = sig(42);
    a.forEach((s, i) => expect(s.split(':')[0]).toBe(i % 2 ? 'guess' : 'name'));
    for (let i = 1; i < a.length; i++) expect(a[i].split(':')[1]).not.toBe(a[i - 1].split(':')[1]);
  });
});

describe('Game', () => {
  it('daily: climbs, ends after the last round, never below 0', () => {
    const g = new Game(mulberry32(1), { total: DAILY_ROUNDS });
    g.answer(null);
    expect(g.altitude).toBe(0);
    expect(() => g.answer(null)).toThrow();
    for (let i = 1; i < DAILY_ROUNDS; i++) {
      g.next();
      g.answer(null);
    }
    expect(g.done).toBe(true);
    expect(g.bands).toHaveLength(DAILY_ROUNDS);
  });

  it('endless: ends when the ship falls back into the sewer', () => {
    const g = new Game(mulberry32(1), { total: Infinity, startAltitude: ENDLESS_START });
    let n = 0;
    while (!g.done) {
      g.answer(null);
      g.next();
      n++;
    }
    expect(n).toBe(Math.ceil(ENDLESS_START / -CLIMB.miss));
  });
});

describe('categories', () => {
  it('a daily never repeats a category, and move speed is never a name round', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const src = new RoundSource(mulberry32(seed));
      const rounds = Array.from({ length: CATEGORY_BLOCK }, (_, i) => src.get(i));
      const cats = rounds.map((r) => r.template.category);
      expect(new Set(cats).size, cats.join()).toBe(CATEGORY_BLOCK);
      for (const r of rounds) if (r.kind === 'name') expect(r.template.id).not.toBe('champ-ms');
    }
  });

  it('item stats count a missing stat as 0', () => {
    const armor = valuesOf(tpl('item-armor'));
    expect(armor.find((s) => s.name === 'Thornmail')?.value).toBeGreaterThan(0);
    expect(armor.find((s) => s.name === 'Infinity Edge')?.value).toBe(0);
    expect(valuesOf(tpl('item-armor'), true).every((s) => s.value > 0)).toBe(true);
  });
});

describe('replayDaily', () => {
  it('rebuilds the same rounds and outcomes from saved answers', async () => {
    const { replayDaily } = await import('./replay');
    const { game, log } = replayDaily('2026-12-11', Array(7).fill(null));
    expect(game.done).toBe(true);
    expect(log).toHaveLength(7);
    expect(log.every((l) => l.out.band === 'miss')).toBe(true);
    // the first round is the same one a fresh daily starts with
    const again = replayDaily('2026-12-11', [null]);
    expect(again.log[0].round.template.id).toBe(log[0].round.template.id);
  });
});

describe('daily variety', () => {
  it('replays every day already played exactly as it was', async () => {
    const { dailyGame } = await import('./dailyRounds');
    // question keys of the first dailies, as they were played
    const PLAYED: Record<string, string[]> = {
      '2026-12-11': ['champ-hp=545', 'region-size=region:Bilgewater', 'item-gold=1250', 'champ-skins=Volibear', 'item-ad=15', 'lore-height=height:Corki', 'champ-year=2009'],
      '2026-12-12': ['champ-range=225', 'lore-giant=height:Trundle', 'champ-year=2022', 'item-mr=3050', 'item-gold=3200', 'region-size=region:Bandle City', 'champ-skins=22'],
      '2026-12-13': ['item-gold=3250', 'champ-year=Braum', 'champ-skins=3', 'lore-age=age:Fiora', 'item-mr=80', 'lore-giant=height:Ornn', 'champ-hp=540'],
      '2026-12-14': ['champ-range=175', 'item-hp=446656', 'item-gold=2700', 'region-size=region:Ionia', 'champ-year=2023', 'lore-giant=height:Chogath', 'champ-skins=20'],
      '2026-12-15': ['champ-year=2016', 'item-gold=3087', 'item-armor=40', 'lore-age=age:Caitlyn', 'champ-skins=11', 'lore-height=height:Seraphine', 'champ-hp=615'],
      '2026-12-16': ['champ-hp=640', 'lore-height=height:Talon', 'item-ad=45', 'lore-age=age:Akali', 'champ-skins=3', 'champ-year=Jayce', 'item-gold=350'],
      '2026-12-17': ['champ-year=2022', 'skin-cost=Nautilus-5', 'item-mr=45', 'lore-height=height:Neeko', 'champ-range=450', 'region-size=region:Demacia', 'item-gold=1250'],
      '2026-12-18': ['item-hp=450', 'champ-year=Smolder', 'champ-hp=595', 'region-size=region:Bandle City', 'champ-skins=19', 'lore-giant=height:Cassiopeia', 'item-gold=300'],
      '2026-12-19': ['monster-xp=10', 'champ-ms=MonkeyKing', 'item-mr=55', 'lore-height=height:Naafiri', 'champ-year=2013', 'rift-rules=rift:death-timer-1', 'champ-skins=1'],
      '2026-12-20': ['item-hp=50', 'skin-cost=Seraphine-69', 'monster-gold=35', 'lore-age=age:Kassadin', 'item-gold=3000', 'champ-range=Gragas', 'champ-year=2016'],
      '2026-12-21': ['monster-ms=350', 'lore-height=height:Jayce', 'item-armor=65', 'rift-rules=rift:inhibitor-respawn', 'champ-hp=583', 'buff-amount=buff:ocean-soul-heal', 'champ-skins=15'],
      '2026-12-22': ['monster-xp=120', 'item-ap=3152', 'item-gold=3333', 'skin-cost=Kayn-20', 'champ-year=2019', 'region-size=region:Shurima', 'champ-range=300'],
      '2026-12-23': ['champ-skins=5', 'lore-height=height:Leblanc', 'champ-hp=558', 'item-mr=443193', 'monster-gold=55', 'rift-rules=rift:stealth-ward-sight', 'champ-year=2018'],
    };
    for (const [day, want] of Object.entries(PLAYED)) {
      const g = dailyGame(day);
      const got: string[] = [];
      for (let i = 0; i < DAILY_ROUNDS; i++) {
        got.push(questionKey(g.current));
        g.answer(null);
        if (!g.done) g.next();
      }
      expect(got, day).toEqual(want);
    }
  });

  it('asks Monsters, Buffs and Rift questions only from MONSTERS_FROM', async () => {
    const { dailyGame } = await import('./dailyRounds');
    const { addDays } = await import('./daily');
    const cats = (day: string) => {
      const g = dailyGame(day);
      const out: string[] = [];
      for (let i = 0; i < DAILY_ROUNDS; i++) {
        out.push(g.current.template.category);
        g.answer(null);
        if (!g.done) g.next();
      }
      return out;
    };
    const NEW = ['Monsters', 'Buffs', 'The Rift'];
    for (let d = 1; d <= 20; d++) expect(cats(addDays(MONSTERS_FROM, -d)).filter((c) => NEW.includes(c))).toEqual([]);
    let seen = 0;
    for (let d = 0; d < 20; d++) seen += cats(addDays(MONSTERS_FROM, d)).filter((c) => NEW.includes(c)).length;
    expect(seen).toBeGreaterThan(15);
  });

  it('asks Summoner spells questions only from SPELLS_FROM', async () => {
    const { dailyGame } = await import('./dailyRounds');
    const { addDays } = await import('./daily');
    const { SPELLS_FROM } = await import('../puzzles/templates');
    const cats = (day: string) => Array.from({ length: DAILY_ROUNDS }, (_, i) => dailyGame(day).roundAt(i).template.category);
    for (let d = 1; d <= 20; d++) expect(cats(addDays(SPELLS_FROM, -d))).not.toContain('Summoner spells');
    let seen = 0;
    for (let d = 0; d < 20; d++) seen += cats(addDays(SPELLS_FROM, d)).filter((c) => c === 'Summoner spells').length;
    expect(seen).toBeGreaterThan(5);
  });

  it('never repeats a question from the two days before', async () => {
    const { dailyGame, VARIETY_FROM } = await import('./dailyRounds');
    const { addDays } = await import('./daily');
    const keys = (day: string) => {
      const g = dailyGame(day);
      return Array.from({ length: DAILY_ROUNDS }, (_, i) => questionKey(g.roundAt(i)));
    };
    let shared = 0;
    for (let d = 2; d < 40; d++) {
      const day = addDays(VARIETY_FROM, d);
      const today = keys(day);
      const before = [...keys(addDays(day, -1)), ...keys(addDays(day, -2))];
      expect(today.filter((k) => before.includes(k))).toEqual([]);
      const types = (ks: string[]) => ks.map((k) => k.split('=')[0]);
      shared += types(today).filter((t) => types(keys(addDays(day, -1))).includes(t)).length;
    }
    // fewer than three of seven question types carry over from yesterday on average
    expect(shared / 38).toBeLessThan(3);
  });
});

describe('endless question spread', () => {
  it('asks the least asked categories and types first, across runs', () => {
    const seen: Record<string, number> = {};
    const cats = new Set(CLOSEST_TEMPLATES.map((t) => t.category));
    const kinds = { name: 0, guess: 0 };
    for (let run = 0; run < 6; run++) {
      const g = new Game(mulberry32(run + 1), { total: Infinity, startAltitude: 100_000, seen });
      for (let i = 0; i < 9; i++) {
        kinds[g.current.kind]++;
        g.answer(null);
        g.next();
      }
    }
    const counts = [...cats].map((c) => seen[`cat:${c}`] ?? 0);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2);
    for (const c of cats) {
      const n = CLOSEST_TEMPLATES.filter((t) => t.category === c).map((t) => seen[t.id] ?? 0);
      expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(2);
    }
    // the same question (Fiora's age) does not come back while others are fresh
    const q = Object.entries(seen).filter(([k]) => k.startsWith('q:')).map(([, v]) => v);
    expect(Math.max(...q)).toBe(1);
    // both directions still come up plenty
    expect(Math.min(kinds.name, kinds.guess)).toBeGreaterThan(15);
  });
});

describe('daily spread (from SPREAD_FROM)', () => {
  it('keeps exact questions out for a month, and crowded name targets rare', async () => {
    const { dailyGame, SPREAD_FROM } = await import('./dailyRounds');
    const { addDays } = await import('./daily');
    const keys = (day: string) => {
      const g = dailyGame(day);
      return Array.from({ length: DAILY_ROUNDS }, (_, i) => g.roundAt(i));
    };
    const seen = new Map<string, string>();
    let repeats = 0;
    let years2009 = 0;
    let yearRounds = 0;
    for (let d = 0; d < 120; d++) {
      const day = addDays(SPREAD_FROM, d);
      for (const r of keys(day)) {
        const k = questionKey(r);
        const last = seen.get(k);
        if (last && addDays(last, 30) > day) repeats++;
        seen.set(k, day);
        if (r.kind === 'name' && r.template.id === 'champ-year') {
          yearRounds++;
          if (r.target === 2009) years2009++;
        }
      }
    }
    // a narrow question type may run out of fresh questions (20 tries), rarely
    expect(repeats).toBeLessThanOrEqual(5);
    expect(yearRounds).toBeGreaterThan(0);
    expect(years2009).toBeLessThanOrEqual(Math.max(1, yearRounds / 10));
  });
});

describe('daily fresh questions (from FRESH_FROM)', () => {
  it('repeats no question within 30 days, spreads the categories and keeps three name rounds', async () => {
    const { dailyGame, FRESH_FROM } = await import('./dailyRounds');
    const { addDays } = await import('./daily');
    const { CATEGORIES } = await import('../puzzles/templates');
    const seen = new Map<string, string>();
    const days = new Map<string, number>();
    let repeats = 0;
    const N = 120;
    for (let d = 0; d < N; d++) {
      const day = addDays(FRESH_FROM, d);
      const g = dailyGame(day);
      const rounds = Array.from({ length: DAILY_ROUNDS }, (_, i) => g.roundAt(i));
      expect(rounds.map((r) => r.kind).join(), day).toBe('name,guess,name,guess,name,guess,guess');
      expect(new Set(rounds.map((r) => r.template.category)).size, day).toBe(DAILY_ROUNDS);
      for (const r of rounds) {
        const k = questionKey(r);
        const last = seen.get(k);
        if (last && addDays(last, 30) > day) repeats++;
        seen.set(k, day);
        days.set(r.template.category, (days.get(r.template.category) ?? 0) + 1);
      }
    }
    expect(repeats).toBe(0);
    // no category every day, none left out: each comes on 35-75% of the days
    for (const c of CATEGORIES) {
      expect(days.get(c) ?? 0, c).toBeGreaterThan(N * 0.35);
      expect(days.get(c) ?? 0, c).toBeLessThan(N * 0.75);
    }
  });
});
