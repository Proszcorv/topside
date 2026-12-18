import { dayNumber } from '../game/daily';
import { rankFor } from '../game/rank';
import type { History } from '../game/storage';
import { el } from './dom';

const num = new Intl.NumberFormat('en-US');
const dateFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** What the player did with one past day. */
export interface ArchiveDay {
  day: string;
  /** Answers given in the archive (out of `rounds`), and the altitude once finished. */
  answered: number;
  altitude?: number;
}

/**
 * The list of past puzzles. Each day shows the daily result (if it was flown
 * on the day) and the archive replay's, which counts nowhere.
 */
export class ArchivePanel {
  readonly root = el('div', 'card end archive');

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  show(o: { days: readonly ArchiveDay[]; rounds: number; history: History; onPick: (day: string) => void; onBack: () => void }): void {
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Archive'), el('span', 'card-title', `${o.days.length} past ${o.days.length === 1 ? 'puzzle' : 'puzzles'}`));
    const intro = el('p', 'card-note', 'Fly the puzzles of earlier days. Just for fun: archive flights do not count for your streak, stats or the leaderboard.');

    const list = el('ul', 'archive-list');
    for (const d of o.days) {
      const rec = o.history[d.day];
      const btn = el('button', 'archive-day');
      btn.type = 'button';
      const what: string[] = [];
      if (rec) what.push(`daily ${num.format(rec.altitude)} m`);
      if (d.altitude !== undefined) what.push(`archive ${num.format(d.altitude)} m`);
      else if (d.answered > 0) what.push(`archive ${d.answered}/${o.rounds}`);
      const best = Math.max(rec?.altitude ?? -1, d.altitude ?? -1);
      btn.append(
        el('b', 'archive-no', `#${dayNumber(d.day)}`),
        el('span', 'archive-date', dateFmt.format(new Date(`${d.day}T12:00:00Z`))),
        el('span', 'archive-what', what.length ? what.join(' · ') : 'not flown'),
      );
      if (best >= 0) btn.title = rankFor(best);
      if (rec || d.altitude !== undefined) btn.classList.add('flown');
      btn.addEventListener('click', () => o.onPick(d.day), { once: true });
      const li = el('li');
      li.append(btn);
      list.append(li);
    }
    if (!o.days.length) list.append(el('li', 'log-info', 'No past puzzles yet: come back tomorrow.'));

    const back = el('button', 'btn primary', 'Back');
    back.addEventListener('click', o.onBack, { once: true });
    const row = el('div', 'end-actions');
    row.append(back);

    this.root.replaceChildren(head, intro, list, row);
    this.root.hidden = false;
    this.root.scrollTop = 0;
    back.focus({ preventScroll: true });
  }
}
