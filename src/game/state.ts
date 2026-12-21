import { evaluate, hasPerfect, makeGuessRound, makeNameRound, type Answer, type Outcome, type Round } from '../puzzles/rounds';
import { canName, CLOSEST_TEMPLATES, valuesOf, type ClosestTemplate } from '../puzzles/templates';
import { climbFor, nextCombo } from './scoring';
import type { Band } from './types';

export const DAILY_ROUNDS = 7;
/** Where an endless run starts: in Zaun, with some room above the sludge. */
export const ENDLESS_START = 400;

/**
 * Streams rounds from one seeded generator, so the same seed always gives the
 * same sequence. Name and guess rounds alternate (name first); a template is
 * never used twice in a row, the same subject is never asked twice, and the
 * rounds of one block (a daily) all come from different categories.
 * `avoid` holds the previous days' question types and questions: fresh types
 * are preferred while one is left, and those exact questions never repeat.
 */
/** Within each block of this many rounds (a whole daily), no category repeats. */
export const CATEGORY_BLOCK = 7;
/** Name rounds of a daily from FRESH_FROM (the 1st, 3rd and 5th); the rest are guess rounds. */
export const FRESH_NAME_ROUNDS = 3;

/** Question types and exact questions to keep out of a daily. */
export interface Avoid {
  templates: ReadonlySet<string>;
  questions: ReadonlySet<string>;
}
const NO_AVOID: Avoid = { templates: new Set(), questions: new Set() };

/** Identifies one question: its type plus the target or the subject. */
export function questionKey(r: Round): string {
  return `${r.template.id}=${r.kind === 'name' ? r.target : r.subject.id}`;
}

export class RoundSource {
  private readonly rounds: Round[] = [];
  private readonly asked = new Set<string>();
  private readonly recent: string[] = [];
  /** Categories already used in the current block of CATEGORY_BLOCK rounds. */
  private readonly usedCategories = new Set<string>();

  constructor(
    private readonly rng: () => number,
    private readonly avoid: Avoid = NO_AVOID,
    /** The question types it may ask (a daily: those of its day, see templatesFor). */
    private readonly templates: readonly ClosestTemplate[] = CLOSEST_TEMPLATES,
    /**
     * Endless: how often each category (`cat:<name>`) and question type was asked,
     * over all runs. The least asked come first, and this counts every new round.
     */
    private readonly seen?: Record<string, number>,
    /** Name targets weighted against crowded values (see makeNameRound); endless always is. */
    private readonly spreadTargets = false,
    /** Daily (from FRESH_FROM): how often each category, question type and question came in the last days (see makeFresh). */
    private readonly fresh?: Readonly<Record<string, number>>,
  ) {}

  /**
   * Daily from FRESH_FROM: new questions first. Three name rounds (1st, 3rd,
   * 5th); each round takes one of the categories asked least in the last days
   * (a little chance among the near-least, so days differ), then its least
   * asked question type, then a question not asked in those days. A category
   * with none left gives way to another; a repeat comes only when no category
   * of the day has a fresh question.
   */
  private makeFresh(i: number, counts: Readonly<Record<string, number>>): Round {
    const n = (k: string) => counts[k] ?? 0;
    const naming = i % 2 === 0 && i < FRESH_NAME_ROUNDS * 2;
    const fits = (t: ClosestTemplate) => !naming || canName(t);
    const spent = new Set<string>();
    for (let tries = 0; ; tries++) {
      const open = this.templates.filter((t) => fits(t) && !this.usedCategories.has(t.category));
      let pool = open.filter((t) => !spent.has(t.category));
      const lastResort = !pool.length;
      if (lastResort) pool = open.length ? open : this.templates.filter(fits);
      const cats = [...new Set(pool.map((t) => t.category))];
      const low = Math.min(...cats.map((c) => n(`cat:${c}`)));
      const category = this.pick(cats.filter((c) => n(`cat:${c}`) <= low + 1));
      const inCat = pool.filter((t) => t.category === category);
      const lowT = Math.min(...inCat.map((t) => n(t.id)));
      const t = this.pick(inCat.filter((x) => n(x.id) === lowT));
      const isNew = (q: string) => n(`q:${t.id}=${q}`) === 0;
      const round = naming && canName(t)
        ? makeNameRound(t, this.rng, true, (v) => isNew(String(v)))
        : makeGuessRound(t, this.rng, this.asked, (id) => isNew(id));
      if (!hasPerfect(round) && tries < 40) continue;
      if (n(`q:${questionKey(round)}`) > 0 && !lastResort && tries < 40) {
        // every question of this type was asked lately; another type or category
        if (inCat.every((x) => x === t || n(x.id) > lowT)) spent.add(category);
        continue;
      }
      if (round.kind === 'guess') this.asked.add(round.subject.id);
      this.usedCategories.add(category);
      return round;
    }
  }

  /** The least asked of `list` (all of it without counts), by `key`. */
  /**
   * Endless: the least asked category, then its least asked question type.
   * Name and guess rounds do not alternate here (guess-only categories would
   * come half as often); a nameable type takes turns between the two instead.
   */
  private makeSpread(seen: Record<string, number>): Round {
    for (let tries = 0; ; tries++) {
      let pool = this.templates.filter((t) => !this.recent.includes(t.id));
      if (!pool.length) pool = [...this.templates];
      let cats = [...new Set(pool.map((t) => t.category))];
      const unused = cats.filter((c) => !this.usedCategories.has(c));
      if (unused.length) cats = unused;
      const category = this.pick(this.leastSeen(cats, (c) => `cat:${c}`));
      const t = this.pick(this.leastSeen(pool.filter((x) => x.category === category), (x) => x.id));
      const naming = canName(t) && (seen[t.id] ?? 0) % 2 === 0;
      if (!naming && valuesOf(t, true).every((v) => this.asked.has(v.id))) {
        for (const v of valuesOf(t, true)) this.asked.delete(v.id);
      }
      // the least asked question of this type, over all runs
      const n = (q: string) => seen[`q:${t.id}=${q}`] ?? 0;
      const least = (keys: string[]) => Math.min(...keys.map(n));
      let round: Round;
      if (naming && canName(t)) {
        const targets = [...new Set(valuesOf(t, true).map((v) => String(v.value)))];
        const min = least(targets);
        round = makeNameRound(t, this.rng, true, (v) => n(String(v)) === min);
      } else {
        const ids = valuesOf(t, true).filter((v) => !this.asked.has(v.id)).map((v) => v.id);
        const min = least(ids);
        round = makeGuessRound(t, this.rng, this.asked, (id) => n(id) === min);
      }
      if (!hasPerfect(round) && tries < 20) continue;
      seen[`q:${questionKey(round)}`] = (seen[`q:${questionKey(round)}`] ?? 0) + 1;
      if (round.kind === 'guess') this.asked.add(round.subject.id);
      this.usedCategories.add(category);
      seen[`cat:${category}`] = (seen[`cat:${category}`] ?? 0) + 1;
      seen[t.id] = (seen[t.id] ?? 0) + 1;
      this.recent.push(t.id);
      if (this.recent.length > 2) this.recent.shift();
      return round;
    }
  }

  private leastSeen<T>(list: T[], key: (x: T) => string): T[] {
    if (!this.seen || !list.length) return list;
    const n = (x: T) => this.seen![key(x)] ?? 0;
    const min = Math.min(...list.map(n));
    return list.filter((x) => n(x) === min);
  }

  get(i: number): Round {
    while (this.rounds.length <= i) this.rounds.push(this.make(this.rounds.length));
    return this.rounds[i];
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rng() * list.length)];
  }

  private make(i: number): Round {
    if (i % CATEGORY_BLOCK === 0) this.usedCategories.clear();
    if (this.seen) return this.makeSpread(this.seen);
    if (this.fresh) return this.makeFresh(i, this.fresh);
    const naming = i % 2 === 0;
    let eligible = (t: ClosestTemplate) => !this.recent.includes(t.id) && (!naming || canName(t));
    // A narrow template list (practice: one category) may have nothing left
    // under those rules; then repeats and guess rounds are allowed. A daily
    // always has a choice, so its rounds never take this path.
    if (!this.templates.some(eligible)) {
      const loose = (t: ClosestTemplate) => !naming || canName(t);
      eligible = this.templates.some(loose) ? loose : () => true;
    }
    const fresh = (t: ClosestTemplate) => eligible(t) && !this.avoid.templates.has(t.id);
    const nameable = new Set(this.templates.filter(canName).map((t) => t.category));
    // name rounds still to come in this block, and categories left for them
    const blockEnd = i - (i % CATEGORY_BLOCK) + CATEGORY_BLOCK;
    let namesLeft = 0;
    for (let j = i + 1; j < blockEnd; j++) if (j % 2 === 0) namesLeft++;
    const freeNameable = [...nameable].filter((c) => !this.usedCategories.has(c)).length;

    let retries = 0;
    for (;;) {
      let cats = [...new Set(this.templates.filter(eligible).map((t) => t.category))]
        .filter((c) => !this.usedCategories.has(c));
      // a guess round leaves enough nameable categories for the name rounds ahead
      if (!naming && freeNameable <= namesLeft) {
        const others = cats.filter((c) => !nameable.has(c));
        if (others.length) cats = others;
      }
      if (!cats.length) cats = [...new Set(this.templates.filter(eligible).map((t) => t.category))];
      // prefer categories that still have a question type the last days did not ask
      const freshCats = cats.filter((c) => this.templates.some((x) => fresh(x) && x.category === c));
      const category = this.pick(freshCats.length ? freshCats : cats);
      const inCat = this.templates.filter((x) => eligible(x) && x.category === category);
      const freshInCat = inCat.filter(fresh);
      const t = this.pick(freshInCat.length ? freshInCat : inCat);
      // every subject of this type asked already (long practice runs): they may come again
      if (!(naming && canName(t)) && valuesOf(t, true).every((v) => this.asked.has(v.id))) {
        for (const v of valuesOf(t, true)) this.asked.delete(v.id);
      }
      const round = naming && canName(t) ? makeNameRound(t, this.rng, this.spreadTargets) : makeGuessRound(t, this.rng, this.asked);
      if (!hasPerfect(round)) continue;
      if (this.avoid.questions.has(questionKey(round)) && ++retries < 20) continue;
      if (round.kind === 'guess') this.asked.add(round.subject.id);
      this.usedCategories.add(category);
      this.recent.push(t.id);
      if (this.recent.length > 2) this.recent.shift();
      return round;
    }
  }
}

export interface GameOptions {
  /** Number of rounds; Infinity for endless (ends when the ship hits the sludge). */
  total: number;
  startAltitude?: number;
  /** Daily: what the previous days asked (see dailyAvoid). */
  avoid?: Avoid;
  /** Daily: the question types of its day (see templatesFor); endless uses all. */
  templates?: readonly ClosestTemplate[];
  /** Practice: never ends by itself, not even at the bottom (the player stops it). */
  open?: boolean;
  /** Endless: the question counts over all runs (see RoundSource). */
  seen?: Record<string, number>;
  /** Daily (from SPREAD_FROM): name targets weighted against crowded values. */
  spreadTargets?: boolean;
  /** Daily (from FRESH_FROM): counts of the last days, see RoundSource.makeFresh. */
  fresh?: Readonly<Record<string, number>>;
}

/**
 * Endless sinking speed (m/s): it starts once the first answer is in and
 * grows by `growth` with every answer, so it speeds up faster and faster:
 * about 27 m/s after 10 answers, 54 after 20, 107 after 30, 210 after 40.
 * Even a run of great answers cannot keep up for long.
 */
export const SINK = { start: 14, growth: 1.07, max: 600 };

export function sinkRate(answers: number): number {
  return Math.min(SINK.max, SINK.start * SINK.growth ** answers);
}

/** An outcome with what it earned: meters (combo included) and the combo after it. */
export interface Scored extends Outcome {
  climb: number;
  combo: number;
}

/** One playthrough: the rounds, the answers so far and the altitude they earned. */
export class Game {
  readonly total: number;
  /** Practice: the game never ends by itself. */
  readonly open: boolean;
  index = 0;
  altitude: number;
  /** Highest altitude reached so far. */
  peak: number;
  readonly bands: Band[] = [];
  readonly answers: Answer[] = [];
  /** Perfect/good answers in a row (see scoring.ts). */
  combo = 0;
  private answered = false;
  private readonly source: RoundSource;

  constructor(rng: () => number, opts: GameOptions) {
    this.source = new RoundSource(rng, opts.avoid, opts.templates, opts.seen, opts.spreadTargets, opts.fresh);
    this.total = opts.total;
    this.open = opts.open ?? false;
    this.altitude = opts.startAltitude ?? 0;
    this.peak = this.altitude;
  }

  get endless(): boolean {
    return !Number.isFinite(this.total);
  }

  get current(): Round {
    return this.source.get(this.index);
  }

  /** Round `i` without playing up to it (the rounds do not depend on the answers). */
  roundAt(i: number): Round {
    return this.source.get(i);
  }

  get isAnswered(): boolean {
    return this.answered;
  }

  /** Daily: all rounds answered. Endless: the ship fell back into the sewer. */
  get done(): boolean {
    if (!this.answered || this.open) return false;
    return this.endless ? this.altitude <= 0 : this.index === this.total - 1;
  }

  answer(a: Answer): Scored {
    if (this.answered) throw new Error('round already answered');
    const out = evaluate(this.current, a);
    this.answered = true;
    this.answers.push(a);
    this.bands.push(out.band);
    this.combo = nextCombo(this.combo, out.band);
    const climb = climbFor(out.band, this.combo);
    this.altitude = Math.max(0, this.altitude + climb);
    this.peak = Math.max(this.peak, this.altitude);
    return { ...out, climb, combo: this.combo };
  }

  /** Endless: the ship loses height over time. Returns true once it hits the bottom. */
  drain(meters: number): boolean {
    this.altitude = Math.max(0, this.altitude - meters);
    return this.altitude <= 0;
  }

  next(): void {
    if (!this.answered || this.done) return;
    this.index++;
    this.answered = false;
  }
}
