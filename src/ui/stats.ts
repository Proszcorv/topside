import { addDays, dayNumber } from '../game/daily';
import { MIN_ANSWERS, type LogStats } from '../game/logStats';
import { RANKS, rankFor, SQUARE } from '../game/rank';
import { BANDS } from '../game/scoring';
import type { History, Stats } from '../game/storage';
import type { Band } from '../game/types';
import { clock } from './end';
import { el } from './dom';
import { DESIGNS, type Chosen, type Progress } from '../game/cosmetics';

const num = new Intl.NumberFormat('en-US');
const WEEKS = 6;

/** Index of the rank an altitude reached (0 = sewer … 4 = stars). */
const tierOf = (alt: number): number => {
  let t = 0;
  RANKS.forEach(([min], i) => {
    if (alt >= min) t = i;
  });
  return t;
};

/** Monday-first weekday of a YYYY-MM-DD key (0 = Monday). */
const weekday = (key: string): number => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;

/** The flight log: streaks, a calendar of past dailies, band totals and endless records. */
export class StatsPanel {
  readonly root = el('div', 'card end flight-log');

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  show(o: {
    today: string; stats: Stats; history: History; streak: number; log: LogStats;
    /** Your own log: the ship designs to pick from. Absent for another player's log. */
    ship?: { progress: Progress; chosen: Chosen; onToggle: (id: 'design', value: string) => void };
    /** Another player's log (a group member): their name. */
    who?: string;
    onBack: () => void;
  }): void {
    const days = Object.keys(o.history).sort();
    const alts = days.map((d) => o.history[d].altitude);
    const avg = alts.length ? Math.round(alts.reduce((a, b) => a + b, 0) / alts.length) : 0;

    const head = el('div', 'card-head');
    head.append(el('span', '', o.who ? `${o.who}'s flight log` : 'Flight log'), el('span', 'card-title', `${days.length} ${days.length === 1 ? 'flight' : 'flights'}`));

    const stats = el('div', 'end-stats five');
    for (const [v, k] of [
      [days.length, 'played'],
      [o.streak, 'streak'],
      [o.stats.bestStreak, 'best streak'],
      [num.format(alts.length ? Math.max(...alts) : 0), 'best (m)'],
      [num.format(avg), 'average (m)'],
    ] as const) {
      const d = el('div');
      d.append(el('b', '', String(v)), el('span', '', k));
      stats.append(d);
    }

    // calendar: the last WEEKS weeks, Monday first, colored by the rank reached
    const info = el('p', 'log-info', 'Pick a day to see its flight.');
    const cal = el('div', 'log-cal');
    for (const d of ['M', 'T', 'W', 'T', 'F', 'S', 'S']) cal.append(el('span', 'log-dow', d));
    const start = addDays(o.today, -(weekday(o.today) + 7 * (WEEKS - 1)));
    for (let i = 0; i < WEEKS * 7; i++) {
      const day = addDays(start, i);
      const rec = o.history[day];
      const future = day > o.today;
      const cell = el('button', `log-day${rec ? ` tier-${tierOf(rec.altitude)}` : ''}${day === o.today ? ' today' : ''}${future ? ' future' : ''}`);
      cell.type = 'button';
      cell.textContent = String(Number(day.slice(8)));
      cell.disabled = future;
      const label = rec ? `${day}: ${num.format(rec.altitude)} m, ${rankFor(rec.altitude)}` : `${day}: not flown`;
      cell.title = label;
      cell.setAttribute('aria-label', label);
      cell.addEventListener('click', () => {
        cal.querySelectorAll('.on').forEach((c) => c.classList.remove('on'));
        cell.classList.add('on');
        info.replaceChildren();
        if (!rec) {
          info.textContent = dayNumber(day) >= 1 ? `#${dayNumber(day)} · ${day} · not flown` : `${day} · before launch`;
          return;
        }
        info.append(
          el('b', '', `${dayNumber(day) >= 1 ? `#${dayNumber(day)} · ` : ''}${num.format(rec.altitude)} m`),
          ` ${rankFor(rec.altitude)} `,
          el('span', 'log-sq', rec.bands.map((b) => SQUARE[b]).join('')),
        );
      });
      cal.append(cell);
    }

    const legend = el('div', 'log-legend');
    RANKS.forEach(([min, name], i) => {
      const item = el('span');
      item.append(el('i', `log-swatch tier-${i}`), `${name} (${num.format(min)}+)`);
      legend.append(item);
    });

    // how every answer so far landed
    const counts = new Map<Band, number>(BANDS.map((b) => [b, 0]));
    for (const d of days) for (const b of o.history[d].bands) counts.set(b, (counts.get(b) ?? 0) + 1);
    const most = Math.max(1, ...counts.values());
    const bars = el('div', 'log-bars');
    for (const b of BANDS) {
      const n = counts.get(b) ?? 0;
      const row = el('div', 'log-bar');
      const fill = el('i', `sq band-${b}`);
      fill.style.width = `${Math.max(4, (n / most) * 100)}%`;
      row.append(el('span', 'log-band', b), el('span', 'log-track'), el('span', 'log-n', String(n)));
      row.children[1].append(fill);
      bars.append(row);
    }

    // highlights: bullseyes, the best combo, flights without a bad answer
    const high = el('div', 'end-stats three');
    for (const [v, k] of [
      [o.log.bullseyes, 'bullseyes'],
      [o.log.bestCombo, 'best combo'],
      [o.log.clean, 'clean flights'],
    ] as const) {
      const d = el('div');
      d.append(el('b', '', num.format(v)), el('span', '', k));
      high.append(d);
    }
    high.title = 'Clean flight: a daily without an "off" or "way off" answer';

    // categories: share of bullseye / so close / nice answers
    const cats = el('div', 'log-cats');
    if (o.log.categories.length) {
      const verdict = el('p', 'log-info');
      verdict.textContent = o.log.strongest
        ? `Strongest: ${o.log.strongest}${o.log.weakest ? ` · weakest: ${o.log.weakest}` : ''}`
        : `Strongest and weakest show up after ${MIN_ANSWERS} answers in a category.`;
      cats.append(verdict);
      for (const c of o.log.categories) {
        const row = el('div', `log-bar${c.category === o.log.strongest ? ' best' : c.category === o.log.weakest ? ' worst' : ''}`);
        const pct = Math.round((c.good / c.answers) * 100);
        const fill = el('i', 'log-fill');
        fill.style.width = `${Math.max(3, pct)}%`;
        const track = el('span', 'log-track');
        track.append(fill);
        row.title = `${c.category}: ${c.good} of ${c.answers} answers nice or better, ${c.perfect} bullseye${c.perfect === 1 ? '' : 's'}`;
        row.append(el('span', 'log-band log-cat', c.category), track, el('span', 'log-n', `${pct}%`));
        cats.append(row);
      }
    } else cats.append(el('p', 'log-info', o.who ? 'No dailies to show yet.' : 'Fly a daily to see your categories.'));

    // ship designs: each earned by a daily achievement, one worn at a time
    const ship = el('div', 'log-ship');
    const own = o.ship;
    const wearing = own ? (DESIGNS.find((d) => d.id === own.chosen.design && d.unlocked(own.progress))?.id ?? '') : '';
    const rows: { id: string; name: string; open: boolean; note: string }[] = !own ? [] : [
      { id: '', name: 'Wooden', open: true, note: 'the plain ship' },
      ...DESIGNS.map((d) => {
        const open = d.unlocked(own.progress);
        return { id: d.id, name: d.name, open, note: open ? 'unlocked' : d.need };
      }),
    ];
    for (const r of rows) {
      const label = el('label', `log-cosmetic${r.open ? '' : ' locked'}`);
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'log-design';
      radio.disabled = !r.open;
      radio.checked = r.id === wearing;
      radio.addEventListener('change', () => radio.checked && own?.onToggle('design', r.id));
      label.append(radio, el('b', '', r.name), el('span', '', r.note));
      ship.append(label);
    }

    const endless = el('p', 'card-line');
    endless.append(
      el('span', 'k', 'Endless record: '),
      o.stats.endlessBestTime > 0 ? `${clock(o.stats.endlessBestTime)} · highest ${num.format(Math.round(o.stats.endlessBest))} m` : 'no run yet',
    );

    const back = el('button', 'btn primary', 'Back');
    back.addEventListener('click', o.onBack, { once: true });
    const row = el('div', 'end-actions');
    row.append(back);

    this.root.replaceChildren(head, stats, el('h3', 'log-h', 'Daily flights'), cal, info, legend, el('h3', 'log-h', 'Highlights'), high, el('h3', 'log-h', 'All answers'), bars, el('h3', 'log-h', 'By category (nice or better)'), cats, ...(own ? [el('h3', 'log-h', 'Your airship'), ship] : []), endless, row);
    this.root.hidden = false;
    // Back is at the very end: focus it without scrolling the title and calendar away
    back.focus({ preventScroll: true });
    this.root.scrollTop = 0;
  }
}
