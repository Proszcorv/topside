import { leaderboard, NAME_PATTERN, savedName, setName, type LeaderRow } from '../online/api';
import type { Account } from '../online/account';
import { clock } from './end';
import { el } from './dom';

const num = new Intl.NumberFormat('en-US');

/** Monday 00:00 of this week (local time). */
function weekStart(now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Endless leaderboard: each player's longest run, this week or all time. */
export class LeaderboardPanel {
  readonly root = el('div', 'card end leaderboard');
  private range: 'week' | 'all' = 'week';

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  show(o: { accounts: boolean; account: Account | null; onProfile: () => void; onBack: () => void }): void {
    const onBack = o.onBack;
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Endless leaderboard'), el('span', 'card-title', 'longest flights'));

    const tabs = el('div', 'lb-tabs');
    const list = el('ol', 'lb-list');
    const load = async () => {
      for (const b of tabs.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.range === this.range));
      list.replaceChildren(el('li', 'lb-msg', 'Loading…'));
      const rows = await leaderboard(this.range === 'week' ? weekStart() : new Date(0));
      if (this.root.hidden) return;
      list.replaceChildren(...(rows === null ? [el('li', 'lb-msg', 'The leaderboard cannot be reached right now.')] : rows.length ? rows.map(row) : [el('li', 'lb-msg', 'No runs yet. Be the first!')]));
    };
    for (const [range, label] of [['week', 'This week'], ['all', 'All time']] as const) {
      const b = el('button', 'btn', label);
      b.dataset.range = range;
      b.addEventListener('click', () => {
        this.range = range;
        void load();
      });
      tabs.append(b);
    }

    // with profiles, the name is the profile's
    if (o.accounts) {
      const note = el('div', 'lb-profile');
      if (o.account) note.append(el('span', 'lb-status', `You show up as ${o.account.username}.`));
      else {
        const make = el('button', 'menu-link', 'Make a profile');
        make.addEventListener('click', o.onProfile, { once: true });
        note.append(el('span', 'lb-status', 'Only profiles show here. '), make);
      }
      const back = el('button', 'btn primary', 'Back');
      back.addEventListener('click', onBack, { once: true });
      const actions = el('div', 'end-actions');
      actions.append(back);
      this.root.replaceChildren(head, tabs, list, note, actions);
      this.root.hidden = false;
      void load();
      return;
    }

    // before profiles: the name shown on the board
    const form = el('form', 'lb-name');
    const input = el('input');
    input.value = savedName();
    input.placeholder = 'Your name';
    input.maxLength = 16;
    input.setAttribute('autocomplete', 'nickname');
    input.setAttribute('aria-label', 'Your name on the leaderboard');
    const save = el('button', 'btn', 'Save');
    save.type = 'submit';
    const status = el('span', 'lb-status', input.value ? '' : 'Runs show as "Anonymous flyer" until you pick a name.');
    form.append(input, save);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!NAME_PATTERN.test(input.value.trim())) {
        status.textContent = '2-16 letters, digits, spaces, _ . -';
        return;
      }
      status.textContent = 'Saving…';
      await setName(input.value);
      status.textContent = 'Saved.';
      void load();
    });

    const back = el('button', 'btn primary', 'Back');
    back.addEventListener('click', onBack, { once: true });
    const actions = el('div', 'end-actions');
    actions.append(back);

    this.root.replaceChildren(head, tabs, list, form, status, actions);
    this.root.hidden = false;
    void load();
  }
}

function row(r: LeaderRow, i: number): HTMLElement {
  const li = el('li', r.mine ? 'mine' : '');
  li.append(el('span', 'lb-pos', String(i + 1)), el('span', 'lb-who', r.name), el('b', 'lb-time', clock(r.seconds)), el('span', 'lb-more', `${r.answers} ans · ${num.format(r.peak)} m`));
  return li;
}
