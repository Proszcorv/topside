import { NAME_PATTERN, savedName, setName } from '../online/api';
import {
  createGroup, groupDay, groupLink, GROUP_NAME_PATTERN, joinGroup, leaveGroup, MAX_GROUPS, myGroups, normalizeCode,
  type Group, type GroupRow,
} from '../online/groups';
import { el } from './dom';

const num = new Intl.NumberFormat('en-US');

/** A small form: one text box and a button, with a status line under it. */
export function inlineForm(o: { label: string; placeholder: string; button: string; value?: string; maxLength: number; onSubmit: (v: string, status: (s: string) => void) => Promise<void> | void }): HTMLElement {
  const wrap = el('div', 'grp-form');
  const form = el('form', 'lb-name');
  const input = el('input');
  input.value = o.value ?? '';
  input.placeholder = o.placeholder;
  input.maxLength = o.maxLength;
  input.setAttribute('aria-label', o.label);
  input.autocomplete = 'off';
  const btn = el('button', 'btn', o.button);
  btn.type = 'submit';
  const status = el('span', 'lb-status');
  form.append(input, btn);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    btn.disabled = true;
    try {
      await o.onSubmit(input.value, (s) => (status.textContent = s));
    } finally {
      btn.disabled = false;
    }
  });
  wrap.append(el('span', 'grp-label', o.label), form, status);
  return wrap;
}

/** The name the groups see: the leaderboard name, asked for once. */
function nameForm(onSaved: () => void): HTMLElement {
  return inlineForm({
    label: 'Your name (your groups and the leaderboard see it)',
    placeholder: 'Your name',
    button: 'Save',
    value: savedName(),
    maxLength: 16,
    onSubmit: async (v, status) => {
      if (!NAME_PATTERN.test(v.trim())) return status('2-16 letters, digits, spaces, _ . -');
      status('Saving…');
      await setName(v);
      status('Saved.');
      onSaved();
    },
  });
}

/**
 * Friend groups: each group's results of the day, invite links, and making
 * or joining a group. Shown only when the group SQL is installed.
 */
export class GroupsPanel {
  readonly root = el('div', 'card end groups');

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** The groups and their results of `day`; `base` is the game's address for invite links. */
  show(o: { day: string; dayLabel: string; base: string; onMember?: (code: string, name: string) => void; onBack: () => void }): void {
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Groups'), el('span', 'card-title', o.dayLabel));
    const body = el('div', 'grp-body');
    body.append(el('p', 'lb-msg', 'Loading…'));
    const back = el('button', 'btn primary', 'Back');
    back.addEventListener('click', o.onBack, { once: true });
    const row = el('div', 'end-actions');
    row.append(back);
    this.root.replaceChildren(head, body, row);
    this.root.hidden = false;
    this.root.scrollTop = 0;

    const reload = async () => {
      const groups = await myGroups();
      if (this.root.hidden) return;
      if (groups === null) {
        body.replaceChildren(el('p', 'lb-msg', 'Groups cannot be reached right now.'));
        return;
      }
      const parts: HTMLElement[] = [];
      if (!savedName()) parts.push(nameForm(() => void reload()));
      else parts.push(el('p', 'card-note', `You show up as "${savedName()}": change it in Profile on the menu.`));
      if (!groups.length) parts.push(el('p', 'card-note', 'Make a private group for your friends and send them the link: you will see each other\'s daily results here.'));
      for (const g of groups) parts.push(await this.group(g, o, () => void reload()));
      if (groups.length < MAX_GROUPS) {
        parts.push(
          inlineForm({
            label: 'New group', placeholder: 'Group name', button: 'Create', maxLength: 24,
            onSubmit: async (v, status) => {
              if (!GROUP_NAME_PATTERN.test(v.trim())) return status('2-24 letters, digits, spaces, _ . -');
              status('Creating…');
              const r = await createGroup(v);
              if (!r.ok) return status(r.error);
              await reload();
            },
          }),
          inlineForm({
            label: 'Join with a code', placeholder: 'ABC234', button: 'Join', maxLength: 8,
            onSubmit: async (v, status) => {
              const code = normalizeCode(v);
              if (!code) return status('A code has 6 letters and digits.');
              status('Joining…');
              const r = await joinGroup(code);
              if (!r.ok) return status(r.error);
              await reload();
            },
          }),
        );
      } else parts.push(el('p', 'card-note', `You can be in ${MAX_GROUPS} groups at most.`));
      if (this.root.hidden) return;
      body.replaceChildren(...parts);
    };
    void reload();
  }

  /** One group: its standings for the day, the invite link and a way out. */
  private async group(g: Group, o: { day: string; base: string; onMember?: (code: string, name: string) => void }, changed: () => void): Promise<HTMLElement> {
    const box = el('section', 'grp');
    const title = el('div', 'grp-title');
    title.append(el('b', '', g.name), el('span', 'grp-code', `${g.code} · ${g.members} ${g.members === 1 ? 'member' : 'members'}`));
    const rows = await groupDay(g.code, o.day);
    const list = el('ol', 'lb-list');
    if (rows === null) list.append(el('li', 'lb-msg', 'Results cannot be reached right now.'));
    else rows.forEach((r, i) => list.append(memberRow(r, i, o.onMember && (() => o.onMember!(g.code, r.name)))));

    const link = el('button', 'btn', 'Copy invite link');
    link.addEventListener('click', async () => {
      const url = groupLink(g.code, o.base);
      try {
        await navigator.clipboard.writeText(url);
        link.textContent = 'Copied!';
      } catch {
        link.textContent = url;
      }
      setTimeout(() => (link.textContent = 'Copy invite link'), 1800);
    });
    const leave = el('button', 'btn', 'Leave');
    leave.addEventListener('click', async () => {
      if (leave.dataset.sure !== '1') {
        leave.dataset.sure = '1';
        leave.textContent = 'Sure? Leave';
        return;
      }
      leave.disabled = true;
      await leaveGroup(g.code);
      changed();
    });
    const actions = el('div', 'grp-actions');
    actions.append(leave, link);
    box.append(title, list, actions);
    return box;
  }

  /** Asked by an invite link (?group=CODE): join this group? */
  invite(g: Group, full: boolean, onDone: (joined: boolean) => void): void {
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Group invite'), el('span', 'card-title', g.name));
    const status = el('p', 'lb-status');
    const join = el('button', 'btn primary', 'Join');
    const no = el('button', 'btn', 'Not now');
    no.addEventListener('click', () => onDone(false), { once: true });
    join.addEventListener('click', async () => {
      join.disabled = true;
      status.textContent = 'Joining…';
      const r = await joinGroup(g.code);
      if (r.ok) return onDone(true);
      status.textContent = r.error;
      join.disabled = false;
    });
    const row = el('div', 'end-actions');
    row.append(no, join);
    const parts: HTMLElement[] = [
      head,
      el('p', 'card-q', `You were invited to "${g.name}" (${g.members} ${g.members === 1 ? 'member' : 'members'}).`),
      el('p', 'card-note', 'Group members see each other\'s daily altitude and colored squares, never the answers.'),
    ];
    if (!savedName()) parts.push(nameForm(() => {}));
    if (full) {
      parts.push(el('p', 'card-note', `You are in ${MAX_GROUPS} groups already: leave one first.`));
      join.disabled = true;
    }
    parts.push(status, row);
    this.root.replaceChildren(...parts);
    this.root.hidden = false;
    join.focus();
  }
}

/** A member's line; with `open`, the name opens their flight log. */
function memberRow(r: GroupRow, i: number, open?: () => void): HTMLElement {
  const li = el('li', `grp-row${r.mine ? ' mine' : ''}`);
  const squares = el('span', 'grp-sq');
  for (const b of r.bands ?? []) squares.append(el('i', `sq band-${b}`));
  let who: HTMLElement = el('span', 'lb-who', r.name);
  if (open) {
    who = el('button', 'lb-who grp-who', r.name);
    who.title = `See ${r.name}'s flight log`;
    who.addEventListener('click', open);
  }
  li.append(
    el('span', 'lb-pos', r.altitude === null ? '–' : String(i + 1)),
    who,
    el('b', 'lb-time', r.altitude === null ? 'not flown' : `${num.format(r.altitude)} m`),
    squares,
  );
  return li;
}
