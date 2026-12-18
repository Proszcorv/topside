import { GAME_NAME } from '../game/name';
import { msUntilNextDay } from '../game/daily';
import { RANKS, rankFor, shareText, SQUARE } from '../game/rank';
import type { RoundLog } from '../game/replay';
import { BANDS } from '../game/scoring';
import type { Stats } from '../game/storage';
import type { Band } from '../game/types';
import { dataLink, el } from './dom';
import { cardBlob, drawShareCard } from './shareImage';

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
 * Share the result picture: the phone's share sheet where it takes files,
 * else the clipboard, else a download. Returns the button's new label.
 */
async function shareImage(canvas: HTMLCanvasElement, name: string, text: string): Promise<string> {
  const blob = await cardBlob(canvas);
  if (!blob) return 'Image failed';
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'Shared!';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'Share image';
    }
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return 'Image copied!';
  } catch {
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return 'Image saved';
  }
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

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    clearInterval(this.timer);
    this.root.hidden = true;
  }

  /** Show how the result compares with other players (a line under the rank). */
  setCompare(text: string, better?: number): void {
    if (this.compare) this.compare.textContent = text;
    this.better = better;
  }

  daily(opts: { day: number; altitude: number; bands: readonly Band[]; log: readonly RoundLog[]; stats: Stats; streak: number; stage?: HTMLCanvasElement; onEndless: () => void; onLog: () => void }): void {
    const r = this.open();
    this.better = undefined;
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

    const copyBtn = el('button', 'btn', 'Copy text');
    copyBtn.addEventListener('click', async () => {
      copyBtn.textContent = (await copy(textNow())) ? 'Copied!' : 'Copy failed';
      setTimeout(() => (copyBtn.textContent = 'Copy text'), 1600);
    });
    const share = el('div', 'end-actions');
    if (opts.stage) {
      const stage = opts.stage;
      const imgBtn = el('button', 'btn primary', 'Share image');
      imgBtn.addEventListener('click', async () => {
        const card = drawShareCard(stage, { day: opts.day, altitude: opts.altitude, bands: opts.bands, streak: opts.streak, site: location.host + location.pathname.replace(/\/(index\.html)?$/, '') });
        imgBtn.textContent = await shareImage(card, `${GAME_NAME.toLowerCase()}-${opts.day}.png`, textNow());
        setTimeout(() => (imgBtn.textContent = 'Share image'), 1600);
      });
      share.append(imgBtn);
    } else copyBtn.classList.add('primary');
    share.append(copyBtn);
    const endless = el('button', 'btn', 'Endless');
    endless.addEventListener('click', opts.onEndless, { once: true });
    const log = el('button', 'btn', 'Flight log');
    log.addEventListener('click', opts.onLog, { once: true });
    const row = el('div', 'end-actions');
    row.append(log, endless);
    this.compare = el('p', 'end-compare');

    const next = el('p', 'card-note');
    const tick = () => (next.textContent = `Next puzzle in ${hms(msUntilNextDay())}`);
    tick();
    this.timer = window.setInterval(tick, 1000);

    r.append(
      head,
      el('div', 'end-rank', rankFor(opts.altitude)),
      el('div', 'card-target', `${num.format(opts.altitude)} m`),
      squares(opts.bands),
      this.compare,
      highlights(opts.altitude, opts.log),
      rounds(opts.log),
      stats,
      share,
      row,
      next,
      dataLink('Check the answers in the data'),
    );
    (share.firstElementChild as HTMLElement).focus();
  }

  endless(opts: { seconds: number; answers: number; peak: number; bestSeconds: number; newBest: boolean; onAgain: () => void; onDaily: () => void; onBoard?: () => void }): void {
    const r = this.open();
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Endless mode'), el('span', 'card-title', plural(opts.answers, 'answer')));
    const again = el('button', 'btn primary', 'Again');
    again.addEventListener('click', opts.onAgain, { once: true });
    const daily = el('button', 'btn', 'Daily result');
    daily.addEventListener('click', opts.onDaily, { once: true });
    const row = el('div', 'end-actions');
    row.append(daily);
    if (opts.onBoard) {
      const board = el('button', 'btn', 'Leaderboard');
      board.addEventListener('click', opts.onBoard, { once: true });
      row.append(board);
    }
    row.append(again);
    this.compare = el('p', 'end-compare');
    r.append(
      head,
      el('div', 'end-rank', 'Your airship sank into the sewer!'),
      el('p', 'card-q', 'You lasted'),
      el('div', 'card-target', clock(opts.seconds)),
      el('p', 'card-line', `${plural(opts.answers, 'answer')} · highest point ${num.format(opts.peak)} m`),
      el('p', 'card-note', opts.newBest ? 'New record!' : `Record: ${clock(opts.bestSeconds)}`),
      this.compare,
      dataLink('Check the answers in the data'),
      row,
    );
    again.focus();
  }

  private open(): HTMLElement {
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
function rounds(log: readonly RoundLog[]): HTMLElement {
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
