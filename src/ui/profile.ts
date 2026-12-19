import { NAME_PATTERN, savedName, setName } from '../online/api';
import {
  checkPassword, checkUsername, createAccount, nextRename, renameAccount, setPassword, signIn, signOut,
  type Account,
} from '../online/account';
import { el } from './dom';
import { inlineForm } from './groups';

export interface ProfileOptions {
  /** Whether profiles are installed on the server (accounts.sql). */
  accounts: boolean;
  /** The profile this device is signed in to. */
  account: Account | null;
  /** Shown over the forms, e.g. why a profile is asked for. */
  reason?: string;
  /** After creating a profile (the player stays the same). */
  onCreated: () => void;
  /** After signing in or out: the player and progress changed. */
  onSwitched: () => void;
  onBack: () => void;
}

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' });

/** A form with labelled fields (so password managers know them), a button and a status line. */
function fieldsForm(o: {
  title: string;
  fields: { name: string; label: string; type: 'text' | 'password'; autocomplete: string; value?: string; maxLength: number }[];
  button: string;
  onSubmit: (v: Record<string, string>, status: (s: string) => void) => Promise<void> | void;
}): HTMLElement {
  const wrap = el('div', 'pf-step');
  const form = el('form', 'pf-form');
  const inputs: HTMLInputElement[] = [];
  for (const f of o.fields) {
    const label = el('label', 'pf-field');
    const input = el('input');
    input.name = f.name;
    input.type = f.type;
    input.autocomplete = f.autocomplete as AutoFill;
    input.maxLength = f.maxLength;
    input.value = f.value ?? '';
    input.spellcheck = false;
    input.autocapitalize = 'off';
    label.append(el('span', '', f.label), input);
    inputs.push(input);
    form.append(label);
  }
  const btn = el('button', 'btn primary', o.button);
  btn.type = 'submit';
  const status = el('p', 'lb-status');
  form.append(btn);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    btn.disabled = true;
    try {
      await o.onSubmit(Object.fromEntries(inputs.map((i) => [i.name, i.value])), (s) => (status.textContent = s));
    } finally {
      btn.disabled = false;
    }
  });
  wrap.append(el('span', 'grp-label', o.title), form, status);
  return wrap;
}

/**
 * The player's profile: a username and a password, no email. Signed out it
 * offers to make one or sign in; signed in, the name (once a week), the
 * password and signing out.
 */
export class ProfilePanel {
  readonly root = el('div', 'card end profile');

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  show(o: ProfileOptions): void {
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Profile'), el('span', 'card-title', o.account ? o.account.username : ''));
    const back = el('button', 'btn', 'Back');
    back.addEventListener('click', o.onBack, { once: true });
    const row = el('div', 'end-actions');
    row.append(back);

    const parts: HTMLElement[] = [head];
    if (o.reason) parts.push(el('p', 'card-q', o.reason));
    if (!o.accounts) parts.push(this.oldName());
    else if (o.account) parts.push(...this.signedIn(o, o.account));
    else parts.push(...this.signedOut(o));
    parts.push(row);
    this.root.replaceChildren(...parts);
    this.root.hidden = false;
    this.root.scrollTop = 0;
    (this.root.querySelector<HTMLInputElement>('input') ?? back).focus();
  }

  /** Before profiles are installed: just the name. */
  private oldName(): HTMLElement {
    return inlineForm({
      label: 'Your name: your groups and the leaderboard see it',
      placeholder: 'Your name',
      button: 'Save',
      value: savedName(),
      maxLength: 16,
      onSubmit: async (v, status) => {
        if (!NAME_PATTERN.test(v.trim())) return status('2-16 letters, digits, spaces, _ . -');
        status('Saving…');
        await setName(v);
        status('Saved.');
      },
    });
  }

  private signedOut(o: ProfileOptions): HTMLElement[] {
    const intro = el(
      'p',
      'card-note',
      'A profile keeps your streak and flight log on every device you sign in on, and puts you on the leaderboard and in groups. No email needed: just a name and a password. Keep the password safe, as without an email it cannot be sent to you.',
    );
    const create = fieldsForm({
      title: 'Make a profile',
      fields: [
        { name: 'u', label: 'Name (others see it)', type: 'text', autocomplete: 'username', value: savedName(), maxLength: 16 },
        { name: 'p', label: 'Password', type: 'password', autocomplete: 'new-password', maxLength: 72 },
      ],
      button: 'Make profile',
      onSubmit: async (v, status) => {
        const bad = checkUsername(v.u) ?? checkPassword(v.p);
        if (bad) return status(bad);
        status('Making your profile…');
        const r = await createAccount(v.u, v.p);
        if (!r.ok) return status(r.error);
        status('Done! You are signed in.');
        o.onCreated();
      },
    });
    const sign = fieldsForm({
      title: 'Have a profile? Sign in',
      fields: [
        { name: 'u', label: 'Name', type: 'text', autocomplete: 'username', maxLength: 16 },
        { name: 'p', label: 'Password', type: 'password', autocomplete: 'current-password', maxLength: 72 },
      ],
      button: 'Sign in',
      onSubmit: async (v, status) => {
        if (!v.u.trim() || !v.p) return status('Type your name and password.');
        status('Signing in…');
        const r = await signIn(v.u, v.p);
        if (!r.ok) return status(r.error);
        status('Signed in! Loading your progress…');
        o.onSwitched();
      },
    });
    return [intro, create, sign];
  }

  private signedIn(o: ProfileOptions, a: Account): HTMLElement[] {
    const info = el('p', 'card-note', `Signed in as ${a.username}. Your progress follows you to every device you sign in on.`);

    const next = nextRename(a);
    const rename = next
      ? (() => {
          const box = el('div', 'pf-step');
          box.append(el('span', 'grp-label', 'Name'), el('p', 'card-note', `You can change your name again on ${dateFmt.format(next)}.`));
          return box;
        })()
      : fieldsForm({
          title: 'Change your name (once a week)',
          fields: [{ name: 'u', label: 'New name', type: 'text', autocomplete: 'username', value: a.username, maxLength: 16 }],
          button: 'Change name',
          onSubmit: async (v, status) => {
            const bad = checkUsername(v.u);
            if (bad) return status(bad);
            if (v.u.trim() === a.username) return status('That is your name already.');
            status('Saving…');
            const r = await renameAccount(v.u);
            if (!r.ok) return status(r.error);
            this.show({ ...o, account: r.data });
          },
        });

    const pass = fieldsForm({
      title: 'Change your password',
      fields: [{ name: 'p', label: 'New password', type: 'password', autocomplete: 'new-password', maxLength: 72 }],
      button: 'Change password',
      onSubmit: async (v, status) => {
        const bad = checkPassword(v.p);
        if (bad) return status(bad);
        status('Saving…');
        const r = await setPassword(v.p);
        status(r.ok ? 'Password changed.' : r.error);
      },
    });

    const out = el('button', 'menu-link pf-out', 'Sign out of this device');
    out.addEventListener('click', () => {
      if (out.dataset.sure !== '1') {
        out.dataset.sure = '1';
        out.textContent = 'Sure? Your progress stays with the profile: sign out';
        return;
      }
      signOut();
      o.onSwitched();
    });
    return [info, rename, pass, out];
  }
}
