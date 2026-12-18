import { GAME_NAME, LEGAL, TAGLINE } from '../game/name';
import { dataLink, el } from './dom';

export interface MenuOptions {
  day: number;
  /** 'new': not played today, 'going': started, 'done': finished. */
  daily: 'new' | 'going' | 'done';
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

    const log = el('button', 'btn menu-log', 'Flight log');
    log.addEventListener('click', () => this.pick(o.onLog));
    const buttons = el('div', 'menu-buttons');
    buttons.append(daily, endless, log);
    if (o.onBoard) {
      const board = el('button', 'btn menu-log', 'Leaderboard');
      board.addEventListener('click', () => this.pick(o.onBoard!));
      buttons.append(board);
      log.classList.add('half');
      board.classList.add('half');
    }
    const practice = el('button', 'btn menu-log half', 'Practice');
    practice.addEventListener('click', () => this.pick(o.onPractice));
    const archive = el('button', 'btn menu-log half', 'Archive');
    archive.addEventListener('click', () => this.pick(o.onArchive));
    buttons.prepend(daily, endless, practice, archive);
    const help = el('button', 'btn menu-log', 'How to play');
    help.addEventListener('click', () => this.pick(o.onHelp));
    if (o.onGroups) {
      const groups = el('button', 'btn menu-log half', 'Groups');
      groups.addEventListener('click', () => this.pick(o.onGroups!));
      help.classList.add('half');
      buttons.append(groups);
    }
    buttons.append(help);
    const facts: string[] = [];
    if (o.streak > 0) facts.push(`Streak ${o.streak}`);
    if (o.endlessBest > 0) facts.push(`Endless best ${fmt.format(o.endlessBest)} m`);

    this.root.replaceChildren(
      el('h1', 'menu-title', GAME_NAME.toUpperCase()),
      el('p', 'menu-sub', TAGLINE),
      el('p', 'menu-how', 'Fly from the smog of Zaun up topside to Piltover and the stars. Seven questions a day: the closer your answer, the higher your airship climbs.'),
      buttons,
      el('p', 'menu-facts', facts.join(' · ')),
      dataLink('Browse champions, items, monsters and the Rift'),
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
