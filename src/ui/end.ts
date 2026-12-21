import { GAME_NAME } from '../game/name';
import { msUntilNextDay } from '../game/daily';
import { RANKS, rankFor, shareText, SQUARE } from '../game/rank';
import type { RoundLog } from '../game/replay';
import { BANDS } from '../game/scoring';
import type { Stats } from '../game/storage';
import type { Band } from '../game/types';
import type { PracticeSummary } from '../game/practice';
import { shareAtLeast, type RoundStats } from '../online/roundStats';
import { dataLink, el } from './dom';

const num = new Intl.NumberFormat('en-US');

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // older browsers / insecure context: fall back to a hidden textarea
    const ta = el('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/**
 * Share the result text: the share sheet on touch devices (Messenger,
 * Discord…), the clipboard elsewhere. The link in it unfurls into the
 * preview picture. Returns the button's new label.
 */
async function shareResult(text: string): Promise<string> {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text });
      return 'Shared!';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'Share';
    }
  }
  return (await copy(text)) ? 'Copied!' : 'Copy failed';
}

const hms = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};

/**
 * The result row drawn with CSS squares (emoji look washed out in the game
 * font); the copied text uses the emoji from `SQUARE`.
 */
function squares(bands: readonly Band[]): HTMLElement {
  const row = el('div', 'end-squares');
  row.setAttribute('aria-label', bands.map((b) => SQUARE[b]).join(''));
  for (const b of bands) row.append(el('i', `sq band-${b}`));
  return row;
}

/** End-of-run panels, shown in the card's place. */
export class EndScreen {
  readonly root = el('div', 'card end');
  private timer = 0;
  /** Where the comparison with other players goes once it arrives. */
  private compare: HTMLElement | null = null;
  /** % of today's players beaten, once known (for the shared text). */
  private better: number | undefined;
  /** The rows of "Round by round", for the per-round stats once they arrive. */
  private roundRows: HTMLElement[] = [];
  /** The day number those rows belong to (late stats for another day are dropped). */
  private roundsDay = 0;

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    clearInterval(this.timer);
    this.root.hidden = true;
  }

  /**
   * Everyone's results per round, kept small: a thin bar under each row of
   * "Round by round" (folded by default) and the share that got Nice or better.
   */
  setRoundStats(day: number, stats: RoundStats): void {
    if (day !== this.roundsDay || this.root.hidden) return;
    this.roundRows.forEach((li, i) => {
      const counts = stats.rounds[i];
      const total = counts?.reduce((a, b) => a + b, 0) ?? 0;
      if (!total || li.querySelector('.rs')) return;
      const bar = el('div', 'rs-bar');
      counts.forEach((n, b) => {
        if (!n) return;
        const seg = el('i', `band-${BANDS[b]}`);
        seg.style.flexGrow = String(n);
        bar.append(seg);
      });
      const pct = shareAtLeast(counts, 'good');
      const row = el('div', 'rs');
      row.title = `${pct}% of ${num.format(total)} players got Nice or better on this round`;
      row.append(bar, el('span', 'rs-pct', `all: ${pct}% nice+`));
      li.append(row);
    });
  }

  /** Show how the result compares with other players (a line under the rank). */
  setCompare(text: string, better?: number): void {
    if (this.compare) this.compare.textContent = text;
    this.better = better;
  }

  daily(opts: { day: number; altitude: number; bands: readonly Band[]; log: readonly RoundLog[]; stats: Stats; streak: number; onEndless: () => void; onLog: () => void; onMenu: () => void; onGroups?: () => void; onProfile?: () => void }): void {
    const r = this.open();
    this.better = undefined;
    this.roundsDay = opts.day;
    const combo = Math.max(0, ...opts.log.map((l) => l.out.combo));
    const textNow = () => shareText({ day: opts.day, altitude: opts.altitude, bands: opts.bands, url: location.origin + location.pathname, streak: opts.streak, combo, better: this.better });

    const head = el('div', 'card-head');
    head.append(el('span', '', `${GAME_NAME} #${opts.day}`), el('span', 'card-title', 'Daily complete'));
    const stats = el('div', 'end-stats');
    for (const [v, k] of [
      [opts.stats.played, 'played'],
      [opts.streak, 'streak'],
      [opts.stats.bestStreak, 'best streak'],
      [num.format(opts.stats.bestAltitude), 'best (m)'],
    ] as const) {
      const d = el('div');
      d.append(el('b', '', String(v)), el('span', '', k));
      stats.append(d);
    }

    const shareBtn = el('button', 'btn primary', 'Share');
    shareBtn.addEventListener('click', async () => {
      shareBtn.textContent = await shareResult(textNow());
      setTimeout(() => (shareBtn.textContent = 'Share'), 1600);
    });
    const endless = el('button', 'btn', 'Endless');
    endless.addEventListener('click', opts.onEndless, { once: true });
    const log = el('button', 'btn', 'Flight log');
    log.addEventListener('click', opts.onLog, { once: true });
    const menu = el('button', 'btn', 'Menu');
    menu.addEventListener('click', opts.onMenu, { once: true });
    const row = el('div', 'end-actions');
    row.append(menu, log, endless, shareBtn);
    this.compare = el('p', 'end-compare');

    const next = el('p', 'card-note');
    const tick = () => (next.textContent = `Next puzzle in ${hms(msUntilNextDay())}`);
    tick();
    this.timer = window.setInterval(tick, 1000);

    const groups = el('button', 'btn menu-log end-groups', 'See how your groups flew today →');
    groups.hidden = !opts.onGroups;
    if (opts.onGroups) groups.addEventListener('click', opts.onGroups, { once: true });
    // a quiet word for players without a profile
    const keep = el('p', 'end-keep');
    if (opts.onProfile) {
      const make = el('button', 'menu-link', 'make a profile');
      make.addEventListener('click', opts.onProfile, { once: true });
      keep.append('Want to keep your streak safe and fly on any device? ', make, '.');
    }
    r.append(
      head,
      el('div', 'end-rank', rankFor(opts.altitude)),
      el('div', 'card-target', `${num.format(opts.altitude)} m`),
      squares(opts.bands),
      this.compare,
      groups,
      highlights(opts.altitude, opts.log),
      rounds(opts.log, (this.roundRows = [])),
      stats,
      row,
      keep,
      next,
      dataLink('Check the answers in the data'),
    );
    shareBtn.focus();
  }

  /** A past day flown from the archive: the same result, but no share, stats or comparison. */
  archive(opts: { day: number; date: string; altitude: number; bands: readonly Band[]; log: readonly RoundLog[]; onArchive: () => void; onMenu: () => void }): void {
    const r = this.open();
    this.roundsDay = opts.day;
    const head = el('div', 'card-head');
    head.append(el('span', '', `Archive #${opts.day}`), el('span', 'card-title', opts.date));
    const list = el('button', 'btn primary', 'Archive');
    list.addEventListener('click', opts.onArchive, { once: true });
    const menu = el('button', 'btn', 'Menu');
    menu.addEventListener('click', opts.onMenu, { once: true });
    const row = el('div', 'end-actions');
    row.append(menu, list);
    r.append(
      head,
      el('div', 'end-rank', rankFor(opts.altitude)),
      el('div', 'card-target', `${num.format(opts.altitude)} m`),
      squares(opts.bands),
      highlights(opts.altitude, opts.log),
      rounds(opts.log, (this.roundRows = [])),
      el('p', 'card-note', 'Archive flights do not count for your streak, stats or the leaderboard.'),
      row,
      dataLink('Check the answers in the data'),
    );
    list.focus();
  }

  /** The end of a practice run: how the answers landed. Nothing of it is kept. */
  practice(opts: { category: string; summary: PracticeSummary; bestCombo: number; onAgain: () => void; onOther: () => void; onMenu: () => void }): void {
    const r = this.open();
    const s = opts.summary;
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Practice'), el('span', 'card-title', opts.category));
    const bands = el('ul', 'practice-bands');
    for (const b of BANDS) {
      const li = el('li');
      li.append(el('i', `sq band-${b}`), `${b} ${s.counts[b]}`);
      bands.append(li);
    }
    const again = el('button', 'btn primary', 'Again');
    again.addEventListener('click', opts.onAgain, { once: true });
    const other = el('button', 'btn', 'Categories');
    other.addEventListener('click', opts.onOther, { once: true });
    const menu = el('button', 'btn', 'Menu');
    menu.addEventListener('click', opts.onMenu, { once: true });
    const row = el('div', 'end-actions');
    row.append(menu, other, again);
    r.append(
      head,
      el('div', 'end-rank', s.answers ? `${s.goodPct}% nice or better` : 'No answers yet'),
      el('p', 'card-line', `${plural(s.answers, 'answer')}${opts.bestCombo >= 2 ? ` · longest combo ${opts.bestCombo}` : ''}`),
      bands,
      el('p', 'card-note', 'Practice runs are not saved and do not count anywhere.'),
      row,
      dataLink('Check the answers in the data'),
    );
    again.focus();
  }

  endless(opts: { seconds: number; answers: number; peak: number; bestSeconds: number; newBest: boolean; onAgain: () => void; onMenu: () => void; onBoard?: () => void; onProfile?: () => void }): void {
    const r = this.open();
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Endless mode'), el('span', 'card-title', plural(opts.answers, 'answer')));
    const again = el('button', 'btn primary', 'Again');
    again.addEventListener('click', opts.onAgain, { once: true });
    const menu = el('button', 'btn', 'Menu');
    menu.addEventListener('click', opts.onMenu, { once: true });
    const row = el('div', 'end-actions');
    row.append(menu);
    if (opts.onBoard) {
      const board = el('button', 'btn', 'Leaderboard');
      board.addEventListener('click', opts.onBoard, { once: true });
      row.append(board);
    }
    row.append(again);
    this.compare = el('p', 'end-compare');
    const keep = el('p', 'end-keep');
    if (opts.onProfile) {
      const make = el('button', 'menu-link', 'Make a profile');
      make.addEventListener('click', opts.onProfile, { once: true });
      keep.append(make, ' to get on the leaderboard.');
    }
    r.append(
      head,
      el('div', 'end-rank', 'Your airship sank into the sewer!'),
      el('p', 'card-q', 'You lasted'),
      el('div', 'card-target', clock(opts.seconds)),
      el('p', 'card-line', `${plural(opts.answers, 'answer')} · highest point ${num.format(opts.peak)} m`),
      el('p', 'card-note', opts.newBest ? 'New record!' : `Record: ${clock(opts.bestSeconds)}`),
      this.compare,
      keep,
      dataLink('Check the answers in the data'),
      row,
    );
    again.focus();
  }

  private open(): HTMLElement {
    this.roundRows = [];
    this.roundsDay = 0;
    clearInterval(this.timer);
    this.root.replaceChildren();
    this.root.hidden = false;
    return this.root;
  }
}

/** A few facts about the flight: best answer, longest combo, distance to the next rank. */
function highlights(altitude: number, log: readonly RoundLog[]): HTMLElement {
  const p = el('p', 'end-highlights');
  const facts: string[] = [];
  let best = -1;
  log.forEach((l, i) => {
    if (best < 0 || BANDS.indexOf(l.out.band) < BANDS.indexOf(log[best].out.band) || (l.out.band === log[best].out.band && l.out.climb > log[best].out.climb)) best = i;
  });
  if (best >= 0) facts.push(`Best: round ${best + 1}, ${log[best].out.band} (${signed(log[best].out.climb)} m)`);
  const combo = Math.max(0, ...log.map((l) => l.out.combo));
  if (combo >= 2) facts.push(`Longest combo: ${combo}`);
  const next = RANKS.find(([min]) => min > altitude);
  facts.push(next ? `${num.format(next[0] - altitude)} m short of "${next[1]}"` : 'Top rank reached!');
  p.textContent = facts.join(' · ');
  return p;
}

const signed = (n: number) => (n > 0 ? `+${num.format(n)}` : num.format(n));

/** Round by round: the question, your answer, the right one and the meters it gave. */
function rounds(log: readonly RoundLog[], rows: HTMLElement[] = []): HTMLElement {
  const box = el('details', 'end-rounds');
  box.append(el('summary', '', 'Round by round'));
  const list = el('ol');
  for (const { round, out } of log) {
    const t = round.template;
    const li = el('li', `band-${out.band}`);
    const what = round.kind === 'guess' ? `${round.subject.name}?` : `name one: ${t.format(round.target)}`;
    const yours = out.mine ? `${out.mine.name ? `${out.mine.name} ` : ''}${t.format(out.mine.value)}` : 'no answer';
    const right = round.kind === 'guess' ? t.format(out.best.value) : `${out.best.names[0] ?? ''}${out.best.count > 1 ? ` +${out.best.count - 1}` : ''} ${t.format(out.best.value)}`;
    const top = el('div', 'r-top');
    top.append(el('i', `sq band-${out.band}`), el('span', 'r-cat', t.title), el('span', 'r-what', what), el('b', 'r-climb', `${signed(out.climb)} m`));
    const bottom = el('div', 'r-bottom');
    bottom.append(el('span', 'k', 'you '), yours, el('span', 'k', ' · answer '), right);
    li.append(top, bottom);
    list.append(li);
    rows.push(li);
  }
  box.append(list);
  return box;
}

/** Seconds as m:ss (or h:mm:ss for very long runs). */
export function clock(seconds: number): string {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
