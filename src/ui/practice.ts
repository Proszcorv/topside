import type { Category } from '../puzzles/templates';
import { el } from './dom';

/** Picks the category to practice. */
export class PracticePanel {
  readonly root = el('div', 'card end practice');

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  show(o: { categories: readonly { category: Category; types: number }[]; onPick: (c: Category) => void; onBack: () => void }): void {
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Practice'), el('span', 'card-title', 'Pick a category'));
    const intro = el('p', 'card-note', 'Questions from one category for as long as you like, with the daily clock. No sinking, no record: stop whenever you want.');
    const grid = el('div', 'practice-cats');
    for (const c of o.categories) {
      const b = el('button', 'btn practice-cat');
      b.type = 'button';
      b.append(el('b', '', c.category), el('span', '', `${c.types} question ${c.types === 1 ? 'type' : 'types'}`));
      b.addEventListener('click', () => o.onPick(c.category), { once: true });
      grid.append(b);
    }
    const back = el('button', 'btn primary', 'Back');
    back.addEventListener('click', o.onBack, { once: true });
    const row = el('div', 'end-actions');
    row.append(back);
    this.root.replaceChildren(head, intro, grid, row);
    this.root.hidden = false;
    this.root.scrollTop = 0;
    (grid.firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });
  }
}
