import { GAME_NAME, LEGAL, TAGLINE } from '../game/name';
import { dataLink, el } from './dom';

export interface MenuOptions {
  day: number;
  /** 'new': not played today, 'going': started, 'done': finished. */
  daily: 'new' | 'going' | 'done';
  /** Something to know before going on (a round lost to a reload). */
  notice?: string;
  streak: number;
  endlessBest: number;
  onDaily: () => void;
  onEndless: () => void;
  onLog: () => void;
  onHelp: () => void;
  onArchive: () => void;
  onPractice: () => void;
  /** Only when the online leaderboard is configured. */
  onBoard?: () => void;
  /** Only when friend groups are installed on the server. */
  onGroups?: () => void;
  /** Only when online: the name, and playing on another device. */
  onProfile?: () => void;
  /** The profile signed in on this device, if any. */
  profileName?: string;
}

const fmt = new Intl.NumberFormat('en-US');

/** The title screen shown while the airship waits at the dock. */
export class Menu {
  private readonly root: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'menu');
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  show(o: MenuOptions): void {
    const dailyLabel = o.daily === 'done' ? `Today's result #${o.day}` : o.daily === 'going' ? `Continue daily #${o.day}` : `Daily flight #${o.day}`;
    const daily = el('button', 'btn primary', dailyLabel);
    const endless = el('button', 'btn', 'Endless mode');
    daily.addEventListener('click', () => this.pick(o.onDaily));
    endless.addEventListener('click', () => this.pick(o.onEndless));

    const main = el('div', 'menu-buttons');
    main.append(daily, endless);

    // the other places: real buttons, smaller than the two flights
    const more = el('div', 'menu-more');
    const place = (label: string, fn: () => void) => {
      const b = el('button', 'btn menu-small', label);
      b.addEventListener('click', () => this.pick(fn));
      more.append(b);
    };
    place('Practice', o.onPractice);
    place('Archive', o.onArchive);
    place('Flight log', o.onLog);
    if (o.onBoard) place('Leaderboard', o.onBoard);
    if (o.onGroups) place('Groups', o.onGroups);
    if (o.onProfile) place(o.profileName ?? 'Profile', o.onProfile);

    // reading matter stays as links
    const help = el('button', 'menu-link', 'How to play');
    help.addEventListener('click', () => this.pick(o.onHelp));
    const links = el('div', 'menu-links');
    links.append(help, dataLink('Browse the data'));

    const facts: string[] = [];
    if (o.streak > 0) facts.push(`Streak ${o.streak}`);
    if (o.endlessBest > 0) facts.push(`Endless best ${fmt.format(Math.round(o.endlessBest))} m`);

    this.root.replaceChildren(
      el('h1', 'menu-title', GAME_NAME.toUpperCase()),
      el('p', 'menu-sub', TAGLINE),
      el('p', 'menu-how', 'Fly from the smog of Zaun up topside to Piltover and the stars. Seven questions a day: the closer your answer, the higher your airship climbs.'),
      ...(o.notice ? [el('p', 'menu-notice', o.notice)] : []),
      main,
      more,
      el('p', 'menu-facts', facts.join(' · ')),
      links,
      el('p', 'menu-legal', LEGAL),
    );
    this.root.hidden = false;
    daily.focus();
  }

  hide(): void {
    this.root.hidden = true;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  private pick(fn: () => void): void {
    this.hide();
    fn();
  }
}
