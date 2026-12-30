import { sound } from '../audio/sound';
import { parseNumber } from '../game/number';
import { champions, items, meta, monsters } from '../data';
import { comboMultiplier } from '../game/scoring';
import type { Scored } from '../game/state';
import { NameIndex, type Searchable } from '../game/search';
import type { Band } from '../game/types';
import type { Answer, Round } from '../puzzles/rounds';
import { askOf, itemLabel, valuesOf, type NameableTemplate } from '../puzzles/templates';
import { el } from './dom';
import { iconEl, type IconPool } from './icons';

const champIndex = new NameIndex(champions);
// mode items show their mode ("Sword of Blossoming Dawn (ARAM)"); search still matches the name
const itemIndex = new NameIndex(items.map((i) => ({ id: i.id, name: itemLabel(i) })));
const monsterIndex = new NameIndex(monsters);
const patch = meta.patch.split('.').slice(0, 2).join('.');

const NAME_POOL: Record<NameableTemplate['pool'], { index: NameIndex<Searchable>; placeholder: string; icons: IconPool }> = {
  champion: { index: champIndex, placeholder: 'Champion name…', icons: 'champion' },
  item: { index: itemIndex, placeholder: 'Item name…', icons: 'item' },
  monster: { index: monsterIndex, placeholder: 'Monster or minion…', icons: 'monster' },
};

const BAND_TEXT: Record<Band, string> = {
  perfect: 'BULLSEYE! Exact!',
  great: 'So close!',
  good: 'Nice!',
  ok: 'Not bad.',
  bad: 'Off…',
  miss: 'Way off!',
};

/**
 * Portrait phones: while typing, the card sits right on top of the keyboard
 * and the stage sits at the top of what is visible (both from visualViewport:
 * a phone may pan the view toward a newly focused box, so neither follows the
 * page). The stage fills the room left above the card, the airship in its
 * middle. Nothing scrolls, so the question never leaves the screen.
 * One dock for the page: moving from one question's box to the next (endless,
 * or an answer sent with Enter) keeps it in place instead of a blink.
 */
let stageDock: (free: number | null) => number = (free) => free ?? 0;
/** How the stage fills the room above the keyboard card (the flight view sizes and zooms it). */
export function onStageDock(fn: (free: number | null) => number): void {
  stageDock = fn;
}

const dock = (() => {
  const vv = window.visualViewport;
  let card: HTMLElement | null = null;
  let leaving = 0;
  const place = () => {
    if (!card) return;
    if (window.scrollY) window.scrollTo(0, 0);
    const top = vv ? vv.offsetTop : 0;
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const wrap = document.getElementById('wrap');
    if (wrap) wrap.style.top = `${Math.round(top)}px`;
    // the stage takes the room above the card (the airship in its middle), and the
    // card sits right below it: on the keyboard, or under the stage when there is none
    const stage = stageDock(bottom - top - card.offsetHeight);
    card.style.top = `${Math.round(top + stage)}px`;
  };
  const stop = () => {
    if (!card) return;
    document.body.classList.remove('typing');
    card.style.top = '';
    const wrap = document.getElementById('wrap');
    if (wrap) wrap.style.top = '';
    stageDock(null);
    vv?.removeEventListener('resize', place);
    vv?.removeEventListener('scroll', place);
    card = null;
  };
  return {
    start(c: HTMLElement): void {
      clearTimeout(leaving);
      if (document.body.dataset.layout !== 'stack') return;
      if (!card) {
        vv?.addEventListener('resize', place);
        vv?.addEventListener('scroll', place);
      }
      card = c;
      document.body.classList.add('typing');
      place();
      requestAnimationFrame(place);
    },
    /** A box lost focus: let go unless the next box takes it right away. */
    leave(): void {
      clearTimeout(leaving);
      leaving = window.setTimeout(() => {
        if (!(document.activeElement instanceof HTMLInputElement && card?.contains(document.activeElement))) stop();
      }, 120);
    },
    place: () => requestAnimationFrame(place),
    /** Typing is over right away (an answer was sent): no wait for the next box. */
    end: () => {
      clearTimeout(leaving);
      stop();
    },
  };
})();

function keyboardDock(card: HTMLElement, input: HTMLInputElement): void {
  input.addEventListener('focus', () => dock.start(card));
  // the suggestion chips change the card's height
  input.addEventListener('input', dock.place);
  input.addEventListener('blur', () => dock.leave());
}

const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

const signed = (m: number) => (m >= 0 ? `+${m} m` : `−${-m} m`);


/**
 * A brass pressure gauge that counts down the time left: the needle swings
 * from the left stop to the red zone on the right.
 */
class Gauge {
  readonly root = el('div', 'gauge');
  private readonly needle: SVGLineElement;
  private readonly secs = el('span', 'gauge-secs');
  private raf = 0;

  constructor() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 14');
    svg.innerHTML = `
      <path d="M2 13 A10 10 0 0 1 22 13" fill="#0f0d0a" stroke="#8a6420" stroke-width="2"/>
      <path d="M18.6 6.4 A10 10 0 0 1 22 13" fill="none" stroke="#c0392b" stroke-width="2"/>
      <circle cx="12" cy="13" r="1.6" fill="#d7a64a"/>`;
    this.needle = document.createElementNS(ns, 'line');
    for (const [k, v] of Object.entries({ x1: '12', y1: '13', x2: '12', y2: '5', stroke: '#f3ead6', 'stroke-width': '1.4' })) {
      this.needle.setAttribute(k, v);
    }
    svg.appendChild(this.needle);
    this.root.append(svg, this.secs);
    this.root.setAttribute('role', 'timer');
  }

  start(seconds: number, onEnd: () => void): void {
    const t0 = performance.now();
    let lastShown = -1;
    const tick = (now: number) => {
      const left = Math.max(0, seconds - (now - t0) / 1000);
      const k = 1 - left / seconds;
      this.needle.setAttribute('transform', `rotate(${-90 + 180 * k} 12 13)`);
      const s = Math.ceil(left);
      if (s !== lastShown) {
        lastShown = s;
        this.secs.textContent = String(s);
        this.root.classList.toggle('low', left <= 3);
        if (left <= 3 && s > 0) sound.tick(s === 1);
        this.root.setAttribute('aria-label', `${s} seconds left`);
      }
      if (left <= 0) {
        this.raf = 0;
        onEnd();
      } else {
        this.raf = requestAnimationFrame(tick);
      }
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}

/** The question card over the right side of the stage. */
export class RoundCard {
  readonly root = el('div', 'card');
  private gauge: Gauge | null = null;
  /** Endless: one line about the previous answer, kept above the next question. */
  private recap: HTMLElement | null = null;
  /** One quiet line above the next question only (a round lost to a reload; endless: where the right answer shows). */
  private hint: HTMLElement | null = null;

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    this.gauge?.stop();
    this.root.hidden = true;
    this.recap = null;
    this.hint = null;
  }

  /** Show a line above the next question. */
  setHint(text: string): void {
    this.hint = el('p', 'card-hint', text);
  }

  /** Endless: remember how the last answer did, to show above the next question. */
  setRecap(round: Round, out: Scored, hint?: string): void {
    this.hint = hint ? el('p', 'card-hint', hint) : null;
    const t = round.template;
    const right = round.kind === 'guess'
      ? `: ${t.format(out.best.value)}`
      : `Best: ${out.best.names.slice(0, 2).join(', ')} – ${t.format(out.best.value)}`;
    const mine = out.mine ? `You: ${out.mine.name ? `${out.mine.name} – ` : ''}${t.format(out.mine.value)}` : 'No answer';
    const p = el('p', `card-recap band-${out.band}`);
    p.append(el('b', '', ` ${signed(out.climb)}`), el('span', '', `  ${right} · ${mine}`));
    this.recap = p;
  }

  /**
   * Show a round. `onAnswer` gets the answer, or null when the time runs out;
   * `seconds` is the time limit (null: no limit).
   */
  ask(round: Round, label: string, seconds: number | null, onAnswer: (a: Answer) => void): void {
    const t = round.template;
    const r = this.root;
    this.gauge?.stop();
    r.replaceChildren();
    r.hidden = false;

    let done = false;
    const finish = (a: Answer) => {
      if (done) return;
      done = true;
      this.gauge?.stop();
      input.disabled = true;
      onAnswer(a);
    };

    const head = el('div', 'card-head');
    head.append(el('span', 'card-kind', `${label} · ${round.kind === 'name' ? 'Name it' : 'How much?'}`), el('span', 'card-title', t.title));

    // A real form, so the phone keyboard's Go/Enter key submits it in every
    // browser (some Android keyboards send no usable Enter keydown).
    const box = el('form', 'card-input');
    box.noValidate = true;
    const input = el('input');
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.enterKeyHint = 'go';
    box.append(input);
    let submit: () => void = () => {};
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!input.disabled) submit();
    });

    // what the box holds when the time runs out counts as the answer
    let typed: () => Answer = () => null;
    if (round.kind === 'name') {
      r.append(head, el('p', 'card-q', t.question), el('div', 'card-target', t.format(round.target)), box);
      const pool = NAME_POOL[round.template.pool];
      // a name with no value for this question (Baron Nashor has no move speed) is no answer:
      // the box shakes red, says so, and the clock keeps running
      const valued = new Set(valuesOf(round.template).map((v) => v.id));
      const noData = el('p', 'card-nodata');
      noData.setAttribute('role', 'status');
      const answer = (id: string) => {
        if (valued.has(id)) return finish({ id });
        noData.textContent = `No data for ${input.value} here: pick another.`;
        box.querySelector('.suggest')?.replaceChildren();
        input.setAttribute('aria-expanded', 'false');
        box.classList.remove('nodata');
        void box.offsetWidth; // restart the shake
        box.classList.add('nodata');
        sound.nope();
      };
      input.addEventListener('input', () => {
        box.classList.remove('nodata');
        noData.textContent = '';
      });
      const current = this.nameInput(pool.index, pool.icons, input, box, t.question, answer);
      box.after(noData);
      input.placeholder = pool.placeholder;
      typed = () => {
        const id = current();
        return id && valued.has(id) ? { id } : null;
      };
      submit = () => {
        const id = current();
        if (id) answer(id);
      };
    } else {
      r.append(head, el('div', 'card-target subject', round.subject.name), el('p', 'card-q', askOf(t, round.subject)), box);
      // 'decimal' gives phones a dot or comma key (passive gold is 20.4)
      input.inputMode = 'decimal';
      input.placeholder = 'Type a number…';
      input.setAttribute('aria-label', askOf(t, round.subject));
      if (t.unit) box.append(el('span', 'card-unit', t.unit));
      box.classList.add('number');
      typed = () => {
        const v = parseNumber(input.value);
        return v === null ? null : { value: v };
      };
      submit = () => {
        const a = typed();
        if (a) finish(a);
      };
    }

    const go = el('button', 'btn card-go', 'Go');
    go.type = 'submit';
    go.setAttribute('aria-label', 'Submit answer');
    box.append(go);

    if (this.hint) r.prepend(this.hint);
    this.hint = null;
    if (this.recap) r.prepend(this.recap);
    r.append(el('p', 'card-note',
      t.note ?? (t.pool === 'item'
        ? `Summoner's Rift, ARAM and Arena items of patch ${patch} count.`
        : `Champions and stats as of patch ${patch}.`)));

    keyboardDock(r, input);

    if (seconds !== null) {
      this.gauge = new Gauge();
      head.prepend(this.gauge.root);
      this.gauge.start(seconds, () => finish(typed()));
    }
    input.focus();
  }

  /**
   * Autocomplete over champion or item names. Returns what Enter would pick
   * right now (the highlighted suggestion or an exact name), or null.
   */
  private nameInput(
    index: NameIndex<Searchable>, icons: IconPool, input: HTMLInputElement, box: HTMLElement, label: string, choose: (id: string) => void,
  ): () => string | null {
    const list = el('ul', 'suggest');
    list.id = 'suggest-list';
    list.setAttribute('role', 'listbox');
    box.append(list);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-label', label);

    let hits: Searchable[] = [];
    let active = 0;
    let query = '';
    /** Search again if the box changed without an input event (IME, odd keyboards). */
    const refresh = () => {
      if (input.value === query) return;
      query = input.value;
      hits = index.search(query);
      active = 0;
      render();
    };
    const pick = (h: Searchable) => {
      input.value = h.name;
      hits = [];
      render();
      choose(h.id);
    };
    const render = () => {
      list.replaceChildren(
        ...hits.map((h, i) => {
          const li = el('li', i === active ? 'on' : '');
          const icon = iconEl(icons, h.id);
          if (icon) li.append(icon);
          li.append(el('span', '', h.name));
          li.id = `sg-${i}`;
          li.setAttribute('role', 'option');
          li.setAttribute('aria-selected', String(i === active));
          li.addEventListener('mousedown', (e) => {
            e.preventDefault();
            pick(h);
          });
          return li;
        }),
      );
      input.setAttribute('aria-expanded', String(hits.length > 0));
      if (hits.length) input.setAttribute('aria-activedescendant', `sg-${active}`);
      else input.removeAttribute('aria-activedescendant');
    };

    input.addEventListener('input', refresh);
    input.addEventListener('compositionend', refresh);
    input.addEventListener('keyup', refresh);
    input.addEventListener('keydown', (e) => {
      if (input.disabled) return;
      if (e.key === 'ArrowDown' && hits.length) {
        active = (active + 1) % hits.length;
        render();
        e.preventDefault();
      } else if (e.key === 'ArrowUp' && hits.length) {
        active = (active - 1 + hits.length) % hits.length;
        render();
        e.preventDefault();
      } else if (e.key === 'Escape') {
        hits = [];
        render();
      }
    });
    return () => {
      refresh();
      if (!input.value.trim()) return null;
      const h = hits[active] ?? index.exact(input.value);
      if (h) input.value = h.name;
      return h?.id ?? null;
    };
  }

  /** Show how the answer did; `onNext` continues, `stop` (practice) adds a button to end. */
  result(round: Round, out: Scored, nextLabel: string, onNext: () => void, stop?: { label: string; onClick: () => void }): void {
    const t = round.template;
    // phones: back up to the stage to watch the airship climb or fall
    dock.end();
    if (document.body.dataset.layout === 'stack') window.scrollTo({ top: 0, behavior: smooth() });
    this.root.querySelector('.suggest')?.replaceChildren();
    const res = el('div', `card-result band-${out.band}`);
    const verdict = el('div', 'card-verdict');
    verdict.append(el('b', '', out.mine ? BAND_TEXT[out.band] : "Time's up!"), el('span', 'card-climb', signed(out.climb)));
    res.append(verdict);
    if (out.combo > 1) res.append(el('p', 'card-combo', `Combo ×${out.combo} · climb ×${comboMultiplier(out.combo)}`));

    const line = (k: string, v: string) => {
      const p = el('p', 'card-line');
      p.append(el('span', 'k', k), v);
      res.append(p);
    };
    if (out.mine) line('You: ', `${out.mine.name ? `${out.mine.name} – ` : ''}${t.format(out.mine.value)}`);

    if (round.kind === 'guess') {
      line('Answer: ', t.format(out.best.value));
    } else if (out.band !== 'perfect' || out.best.count > 1) {
      const more = out.best.count > out.best.names.length ? ` (+${out.best.count - out.best.names.length})` : '';
      line('Best: ', `${out.best.names.join(', ')}${more} – ${t.format(out.best.value)}`);
    }

    const next = el('button', 'btn card-next', nextLabel);
    next.addEventListener('click', onNext, { once: true });
    if (stop) {
      const end = el('button', 'btn', stop.label);
      end.addEventListener('click', stop.onClick, { once: true });
      const row = el('div', 'card-buttons');
      row.append(end, next);
      res.append(row);
    } else res.append(next);
    this.root.querySelector('.card-note')?.remove();
    this.root.append(res);
    next.focus();
  }
}
