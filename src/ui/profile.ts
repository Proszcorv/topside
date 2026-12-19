import { NAME_PATTERN, savedName, setName } from '../online/api';
import { claimLink, createLink, deviceLink, hasProgress, LINK_MINUTES } from '../online/link';
import { el } from './dom';
import { inlineForm } from './groups';

export interface ProfileOptions {
  /** The game's address, for the device link. */
  base: string;
  /** Whether link.sql is installed (else the device part is left out). */
  linking: boolean;
  /** A code from a ?link= address, filled in and asked about at once. */
  code?: string;
  onBack: () => void;
}

/**
 * The player's own corner: the name the groups and the leaderboard see, and
 * an optional way to fly with the same progress on another device.
 */
export class ProfilePanel {
  readonly root = el('div', 'card end profile');
  private timer = 0;

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  hide(): void {
    clearInterval(this.timer);
    this.root.hidden = true;
  }

  show(o: ProfileOptions): void {
    clearInterval(this.timer);
    const head = el('div', 'card-head');
    head.append(el('span', '', 'Profile'));

    const name = inlineForm({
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

    const back = el('button', 'btn primary', 'Back');
    back.addEventListener('click', o.onBack, { once: true });
    const row = el('div', 'end-actions');
    row.append(back);

    const parts: HTMLElement[] = [head, name];
    if (o.linking) parts.push(el('h3', 'log-h', 'Play on your phone too'), this.devices(o));
    parts.push(row);
    this.root.replaceChildren(...parts);
    this.root.hidden = false;
    this.root.scrollTop = 0;
    if (o.code) this.root.querySelector<HTMLButtonElement>('.pf-use')?.focus();
    else back.focus();
  }

  /** Get a code here, or use one from the other device. */
  private devices(o: ProfileOptions): HTMLElement {
    const box = el('div', 'pf-devices');
    box.append(
      el(
        'p',
        'card-note',
        'Optional. Want the same streak, groups and flight log on your phone and your computer? Get a code on the device you have played on, then enter it on the other one.',
      ),
    );

    // 1. this device gives a code
    const give = el('div', 'pf-step');
    const get = el('button', 'btn', 'Get a code');
    const shown = el('div', 'pf-code-box');
    shown.hidden = true;
    get.addEventListener('click', async () => {
      get.disabled = true;
      get.textContent = 'Getting a code…';
      const r = await createLink();
      get.disabled = false;
      get.textContent = 'Get a new code';
      if (!r.ok) {
        shown.hidden = false;
        shown.replaceChildren(el('p', 'lb-status', r.error));
        return;
      }
      this.showCode(shown, r.data, deviceLink(r.data, o.base));
    });
    give.append(el('span', 'grp-label', 'On the device you have played on'), get, shown);

    // 2. this device takes a code
    const take = el('div', 'pf-step');
    const form = el('form', 'lb-name');
    const input = el('input');
    input.placeholder = 'ABC234';
    input.maxLength = 8;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Code from your other device');
    input.value = o.code ?? '';
    const use = el('button', 'btn pf-use', 'Use code');
    use.type = 'submit';
    form.append(input, use);
    const status = el('p', 'lb-status');
    let sure = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let mine = false;
      try {
        mine = hasProgress(localStorage);
      } catch {
        // no storage: nothing to lose
      }
      if (mine && !sure) {
        sure = true;
        use.textContent = 'Replace';
        status.textContent = 'This device has flights of its own: they will be replaced by the other device\'s. Press Replace to go on.';
        return;
      }
      use.disabled = true;
      status.textContent = 'Linking…';
      const r = await claimLink(input.value);
      if (!r.ok) {
        use.disabled = false;
        status.textContent = r.error;
        return;
      }
      status.textContent = 'Linked! Loading your progress…';
      // start fresh with the handed-over saves (and drop ?link from the address)
      setTimeout(() => location.replace(o.base), 600);
    });
    input.addEventListener('input', () => {
      sure = false;
      use.textContent = 'Use code';
      status.textContent = '';
    });
    take.append(el('span', 'grp-label', 'On the other device'), form, status);
    if (o.code) status.textContent = 'You opened a link from your other device: press Use code to fly with that progress here.';

    box.append(give, take);
    return box;
  }

  /** The code, big, with a copy button and how long it still works. */
  private showCode(box: HTMLElement, code: string, url: string): void {
    const big = el('b', 'pf-code', code);
    const copy = el('button', 'btn', 'Copy link');
    copy.addEventListener('click', async () => {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try {
          await navigator.share({ url });
          return;
        } catch {
          // cancelled: fall back to the clipboard
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        copy.textContent = 'Copied!';
      } catch {
        copy.textContent = url;
      }
      setTimeout(() => (copy.textContent = 'Copy link'), 1800);
    });
    const left = el('span', 'pf-left');
    const until = Date.now() + LINK_MINUTES * 60_000;
    const tick = () => {
      const s = Math.max(0, Math.round((until - Date.now()) / 1000));
      left.textContent = s > 0 ? `Enter it on your other device, or send yourself the link. Works once, for ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} more.` : 'This code has expired: get a new one.';
      if (s === 0) {
        clearInterval(this.timer);
        big.classList.add('gone');
      }
    };
    clearInterval(this.timer);
    tick();
    this.timer = window.setInterval(tick, 1000);
    const line = el('div', 'pf-code-line');
    line.append(big, copy);
    box.replaceChildren(line, left);
    box.hidden = false;
  }
}
