import { DAILY_ROUNDS } from '../game/state';
import { RANKS } from '../game/rank';
import { BANDS, CLIMB, COMBO_MAX, COMBO_STEP } from '../game/scoring';
import type { Band } from '../game/types';
import { ENDLESS_TIME_LIMIT, TIME_LIMIT } from '../puzzles/rounds';
import { dataLink, el } from './dom';

const num = new Intl.NumberFormat('en-US');

/** What each band is called on the card (as the popups say it). */
const BAND_NAME: Record<Band, string> = {
  perfect: 'Bullseye (exact)',
  great: 'So close',
  good: 'Nice',
  ok: 'Not bad',
  bad: 'Off',
  miss: 'Way off',
};

const signed = (m: number) => (m >= 0 ? `+${num.format(m)} m` : `−${num.format(-m)} m`);

/** A short rules sheet: round types, scoring, combo and ranks. Text only, no practice round. */
export class HowToPanel {
  readonly root = el('div', 'card end howto');

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  show(onClose: () => void): void {
    const head = el('div', 'card-head');
    head.append(el('span', '', 'How to play'), el('span', 'card-title', `${DAILY_ROUNDS} questions a day`));

    const intro = el('p', 'howto-intro',
      `Everyone gets the same ${DAILY_ROUNDS} League of Legends questions each day, and every answer is a number. The closer you get, the higher your airship climbs: from the smog of Zaun up to Piltover and the stars.`);

    const kinds = el('div', 'howto-kinds');
    for (const [title, text, example, secs] of [
      ['Name it', 'You get a number. Name the champion, item or monster closest to it: type and pick from the list.', 'Which item costs closest to 2,850 gold?', TIME_LIMIT.name],
      ['How much?', 'You get a champion, item or monster. Type its number.', 'How much does Infinity Edge cost?', TIME_LIMIT.guess],
    ] as const) {
      const k = el('div', 'howto-kind');
      k.append(el('b', '', title), el('p', '', text), el('p', 'howto-example', example), el('p', 'howto-time', `${secs} seconds`));
      kinds.append(k);
    }

    const bands = el('ul', 'howto-bands');
    for (const b of BANDS) {
      const li = el('li');
      li.append(el('i', `sq band-${b}`), el('span', '', BAND_NAME[b]), el('b', CLIMB[b] >= 0 ? 'up' : 'down', signed(CLIMB[b])));
      bands.append(li);
    }

    const combo = el('p', '',
      `Combo: bullseye, so-close and nice answers in a row climb ${Math.round(COMBO_STEP * 100)}% more each, up to ×${COMBO_MAX}. Anything worse breaks it.`);
    const time = el('p', '',
      'When the clock runs out, whatever is in the box counts; an empty box is "way off". Reloading mid-round counts as time up.');
    const ranks = el('p', 'howto-ranks', `Ranks: ${RANKS.map(([m, n]) => `${n} (${num.format(m)} m)`).join(' · ')}`);
    const endless = el('p', '',
      `Endless mode: questions keep coming (${ENDLESS_TIME_LIMIT.name} and ${ENDLESS_TIME_LIMIT.guess} seconds, getting shorter) and the airship sinks faster after every answer. Stay up as long as you can.`);
    const data = el('p', 'card-note', 'Only champions and items of the current patch count. ');
    data.append(dataLink('Look up any answer in the data'));

    const ok = el('button', 'btn primary', 'Got it');
    ok.addEventListener('click', () => { this.hide(); onClose(); }, { once: true });
    const row = el('div', 'end-actions');
    row.append(ok);

    this.root.replaceChildren(head, intro, kinds, el('h3', 'howto-h', 'Scoring'), bands, combo, time, ranks, endless, data, row);
    this.root.hidden = false;
    ok.focus({ preventScroll: true });
    this.root.scrollTop = 0;
  }
}
