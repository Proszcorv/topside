/**
 * Personal, browsable view of the data snapshot (dev only: `npm run db`).
 * Public: linked from the game so players can check an answer. UI text is English. Icons come from the Data
 * Dragon CDN, which is fine here because this page is not part of the game.
 */
import './db.css';
import { buffs, champions, items, lore, meta, monsterMeta, monsters, rift, spellFacts, summonerMeta, summoners, type Buff, type RiftFact, type Champion, type Item, type Monster, type MonsterStat, type SpellFact, type SpellStat, type SummonerSpell } from '../data';
import { normalize } from '../game/search';
import { LEGAL } from '../game/name';
import { CATEGORY_BLOCK } from '../game/state';
import { askOf, canName, CATEGORIES, CLOSEST_TEMPLATES, scaleOf, SPELLS_FROM, valuesOf } from '../puzzles/templates';
import { el } from '../ui/dom';

const CDN = `https://ddragon.leagueoflegends.com/cdn/${meta.patch}/img`;
const num = new Intl.NumberFormat('en-US');
const dec = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
/** Fan-compiled lore numbers (scripts/build-lore.ts); undefined when unknown. */
/** Champions whose height comes from the official Arcane chart, not fans. */
const OFFICIAL_HEIGHT = new Set(lore.officialHeight ?? []);
const loreOf = (c: Champion) => lore.champions[c.id] ?? {};
const meters = (m: number) => (m < 3 ? `${num.format(Math.round(m * 100))}\u00a0cm` : `${dec.format(m)}\u00a0m`);
const years = (y: number) => `${num.format(y)}\u00a0years`;
const itemById = new Map(items.map((i) => [i.id, i]));
/** Reverse recipe: which items an item builds into. */
const buildsInto = new Map<string, Item[]>();
for (const it of items) for (const f of new Set(it.from)) buildsInto.set(f, [...(buildsInto.get(f) ?? []), it]);

const STAT_NAMES: Record<string, string> = {
  FlatPhysicalDamageMod: 'Attack Damage',
  FlatMagicDamageMod: 'Ability Power',
  FlatHPPoolMod: 'Health',
  FlatMPPoolMod: 'Mana',
  FlatArmorMod: 'Armor',
  FlatSpellBlockMod: 'Magic Resist',
  PercentAttackSpeedMod: 'Attack Speed',
  FlatCritChanceMod: 'Critical Strike Chance',
  PercentMovementSpeedMod: 'Move Speed',
  FlatMovementSpeedMod: 'Move Speed',
  PercentLifeStealMod: 'Life Steal',
  FlatHPRegenMod: 'Health Regen',
  PercentHPRegenMod: 'Health Regen',
  FlatMPRegenMod: 'Mana Regen',
};
const isPercent = (k: string) => k.startsWith('Percent') || k === 'FlatCritChanceMod';
const statText = (k: string, v: number) =>
  `${isPercent(k) ? `${dec.format(v * 100)}%` : dec.format(v)} ${STAT_NAMES[k] ?? k}`;
const itemStats = (i: Item) => Object.entries(i.stats).map(([k, v]) => statText(k, v));

// ------------------------------------------------------------------ columns

interface Column<T> {
  key: string;
  label: string;
  value: (r: T) => string | number;
  render?: (r: T) => Node | string;
  num?: boolean;
}

const icon = (src: string, alt: string) => {
  const img = el('img', 'ico');
  img.src = src;
  img.alt = alt;
  img.loading = 'lazy';
  return img;
};

/** Name with its icon, as in the Champions and Items tables. */
const nameCell = (src: string | undefined, name: string) => {
  const d = el('div', 'namecell');
  if (src) d.append(icon(src, ''));
  d.append(el('span', '', name));
  return d;
};

/** Detail header: big icon, title and a line under it. */
function detailHead(src: string | undefined, title: string, sub: string): HTMLElement {
  const head = el('div', 'dhead');
  if (src) {
    const big = icon(src, title);
    big.className = 'big';
    head.append(big);
  }
  const t = el('div');
  t.append(el('h2', '', title), el('p', 'sub', sub));
  head.append(t);
  return head;
}

const wikiLink = (href: string) => {
  const a = el('a', '', 'League of Legends Wiki');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noreferrer';
  return a;
};

const CHAMP_COLS: Column<Champion>[] = [
  {
    key: 'name', label: 'Name', value: (c) => c.name,
    render: (c) => {
      const d = el('div', 'namecell');
      d.append(icon(`${CDN}/champion/${c.id}.png`, ''), el('span', '', c.name));
      return d;
    },
  },
  { key: 'region', label: 'Region', value: (c) => c.region },
  { key: 'tags', label: 'Role', value: (c) => c.tags.join(', ') },
  { key: 'release', label: 'Release', value: (c) => c.releaseDate },
  { key: 'skins', label: 'Skins', value: (c) => c.skins, num: true },
  { key: 'height', label: 'Height', value: (c) => loreOf(c).height ?? -1, render: (c) => { const h = loreOf(c).height; return h === undefined ? '–' : meters(h); }, num: true },
  { key: 'age', label: 'Age', value: (c) => loreOf(c).age ?? -1, render: (c) => { const a = loreOf(c).age; return a === undefined ? '–' : years(a); }, num: true },
  { key: 'be', label: 'BE', value: (c) => c.blueEssence ?? 0, render: (c) => (c.blueEssence ? num.format(c.blueEssence) : '–'), num: true },
  { key: 'hp', label: 'HP', value: (c) => c.stats.hp, num: true },
  { key: 'armor', label: 'Armor', value: (c) => c.stats.armor, num: true },
  { key: 'mr', label: 'MR', value: (c) => c.stats.magicResist, num: true },
  { key: 'ad', label: 'AD', value: (c) => c.stats.attackDamage, num: true },
  { key: 'as', label: 'AS', value: (c) => c.stats.attackSpeed, render: (c) => dec.format(c.stats.attackSpeed), num: true },
  { key: 'range', label: 'Range', value: (c) => c.stats.attackRange, num: true },
  { key: 'ms', label: 'MS', value: (c) => c.stats.moveSpeed, num: true },
];

const ITEM_COLS: Column<Item>[] = [
  {
    key: 'name', label: 'Name', value: (i) => i.name,
    render: (i) => {
      const d = el('div', 'namecell');
      d.append(icon(`${CDN}/item/${i.id}.png`, ''), el('span', '', i.name));
      return d;
    },
  },
  { key: 'mode', label: 'Mode', value: (i) => i.mode },
  { key: 'gold', label: 'Cost', value: (i) => i.gold, render: (i) => num.format(i.gold), num: true },
  { key: 'base', label: 'Combine', value: (i) => i.goldBase, render: (i) => num.format(i.goldBase), num: true },
  { key: 'sell', label: 'Sell', value: (i) => i.sell, render: (i) => num.format(i.sell), num: true },
  { key: 'stats', label: 'Stats', value: (i) => itemStats(i).join(', '), render: (i) => itemStats(i).join(' · ') || '–' },
  { key: 'tags', label: 'Tags', value: (i) => i.tags.join(', '), render: (i) => i.tags.join(', ') },
];

const clock = (sec: number | null) => (sec === null ? '–' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
/** A monster value; values kept out of the questions get a mark and the reason on hover. */
const mval = (stat: MonsterStat) => (m: Monster): Node | string => {
  const v = m[stat];
  const text = v === null ? '–' : dec.format(v);
  const why = m.excluded?.[stat];
  if (!why) return text;
  const s = el('span', 'unsure', `${text}*`);
  s.title = why;
  return s;
};

const MONSTER_COLS: Column<Monster>[] = [
  { key: 'name', label: 'Name', value: (m) => m.name, render: (m) => nameCell(m.icon, m.name) },
  { key: 'group', label: 'Type', value: (m) => m.group },
  { key: 'spawn', label: 'First spawn', value: (m) => m.spawn ?? 99999, render: (m) => clock(m.spawn), num: true },
  { key: 'level', label: 'Level', value: (m) => m.level, num: true },
  { key: 'gold', label: 'Gold', value: (m) => m.gold, render: mval('gold'), num: true },
  { key: 'xp', label: 'XP', value: (m) => m.xp, render: mval('xp'), num: true },
  { key: 'hp', label: 'HP', value: (m) => m.hp, render: mval('hp'), num: true },
  { key: 'ad', label: 'AD', value: (m) => m.ad, render: mval('ad'), num: true },
  { key: 'armor', label: 'Armor', value: (m) => m.armor, num: true },
  { key: 'mr', label: 'MR', value: (m) => m.magicResist, num: true },
  { key: 'ms', label: 'MS', value: (m) => m.moveSpeed ?? -1, render: mval('moveSpeed'), num: true },
  { key: 'range', label: 'Range', value: (m) => m.attackRange, render: (m) => (m.attackRange ? num.format(m.attackRange) : '–'), num: true },
];

const buffValue = (b: Buff) => (b.kind === 'percent' ? `${dec.format(b.value)}%` : b.kind === 'seconds' ? `${dec.format(b.value)} s` : dec.format(b.value));

const BUFF_COLS: Column<Buff>[] = [
  { key: 'name', label: 'Buff', value: (b) => b.name, render: (b) => nameCell(b.icon, b.name) },
  { key: 'source', label: 'From', value: (b) => b.source },
  { key: 'value', label: 'Value', value: (b) => b.value, render: buffValue, num: true },
  { key: 'ask', label: 'Question', value: (b) => b.ask },
];

const riftValue = (f: RiftFact) => (f.kind === 'health' ? `${dec.format(f.value)} HP` : f.kind === 'gold' ? `${dec.format(f.value)} gold` : dec.format(f.value));

const RIFT_COLS: Column<RiftFact>[] = [
  { key: 'name', label: 'Subject', value: (f) => f.name, render: (f) => nameCell(f.icon, f.name) },
  { key: 'topic', label: 'Topic', value: (f) => f.topic },
  { key: 'value', label: 'Value', value: (f) => f.value, render: riftValue, num: true },
  { key: 'ask', label: 'Question', value: (f) => f.ask },
];

/** A summoner spell value; values the sources disagree on get a mark and both numbers on hover. */
const sval = (stat: SpellStat, text: (s: SummonerSpell) => string) => (s: SummonerSpell): Node | string => {
  const why = s.excluded?.[stat];
  if (!why) return text(s);
  const span = el('span', 'unsure', `${text(s)}*`);
  span.title = why;
  return span;
};
const factValue = (f: SpellFact) => (f.kind === 'percent' ? `${dec.format(f.value)}%` : f.kind === 'seconds' || f.kind === 'cooldown' ? `${dec.format(f.value)} s` : f.kind === 'range' ? `${dec.format(f.value)} units` : dec.format(f.value));
/** Summoner spell numbers the game asks: Summoner's Rift spells, none kept out. */
const askedFact = (f: SpellFact) => !f.excluded && !!summoners.find((s) => s.name === f.spell)?.modes.includes('SR');
/** A spell number with its question; numbers the game never asks are marked, with the reason. */
function factCell(f: SpellFact): Node {
  const d = el('div');
  const why = f.excluded ?? (askedFact(f) ? '' : 'ARAM spells are not asked.');
  d.append(why ? el('span', 'unsure', `${factValue(f)}*`) : factValue(f), el('p', 'sub', why ? `${f.ask} Not asked: ${why}` : f.ask));
  return d;
}
const factsOf = (s: SummonerSpell) => spellFacts.filter((f) => f.spell === s.name);
const modeText = (s: SummonerSpell) => s.modes.map((m) => (m === 'SR' ? "Summoner's Rift" : m)).join(', ');

const SUMMONER_COLS: Column<SummonerSpell>[] = [
  { key: 'name', label: 'Name', value: (s) => s.name, render: (s) => nameCell(s.icon, s.name) },
  { key: 'modes', label: 'Modes', value: (s) => s.modes.join(', ') },
  { key: 'cooldown', label: 'Cooldown', value: (s) => s.cooldown, render: sval('cooldown', (s) => `${num.format(s.cooldown)} s`), num: true },
  { key: 'range', label: 'Range', value: (s) => s.range ?? -1, render: sval('range', (s) => (s.range === null ? s.rangeText : num.format(s.range))), num: true },
  { key: 'level', label: 'Unlock level', value: (s) => s.level, render: sval('level', (s) => String(s.level)), num: true },
  { key: 'numbers', label: 'Questions', value: (s) => factsOf(s).filter(askedFact).length, num: true },
];

// ------------------------------------------------------------------ state

type Tab = 'champions' | 'items' | 'monsters' | 'buffs' | 'rift' | 'summoners' | 'questions';
type Row = Champion | Item | Monster | Buff | RiftFact | SummonerSpell;
const state = {
  tab: 'champions' as Tab,
  q: '',
  region: '',
  role: '',
  tag: '',
  mode: '',
  group: '',
  source: '',
  topic: '',
  spellMode: '',
  hideConsumables: true,
  sort: { champions: { key: 'name', dir: 1 }, items: { key: 'gold', dir: -1 }, monsters: { key: 'spawn', dir: 1 }, buffs: { key: 'source', dir: 1 }, rift: { key: 'topic', dir: 1 }, summoners: { key: 'name', dir: 1 }, questions: { key: '', dir: 1 } } as Record<Tab, { key: string; dir: number }>,
  selected: null as string | null,
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const table = $<HTMLTableElement>('table');
const tools = $<HTMLElement>('tools');
const detail = $<HTMLElement>('detail');

$('meta').textContent = `Patch ${meta.patch} · updated ${meta.fetchedAt} · ${champions.length} champions, ${items.length} items, ${monsters.length} monsters and minions, ${buffs.length} buff numbers, ${rift.length} Summoner's Rift numbers, ${summoners.length} summoner spells`;
$('sources').innerHTML = `Sources: <a href="https://developer.riotgames.com/docs/lol#data-dragon" target="_blank" rel="noreferrer">Riot Data Dragon</a> (stats, prices, skins),
  <a href="https://wiki.leagueoflegends.com/" target="_blank" rel="noreferrer">League of Legends Wiki</a> (release dates, BE/RP, skin data, monster spawn times, buffs, turrets and Rift rules, summoner spell numbers; CC BY-SA 3.0),
  <a href="https://www.communitydragon.org/" target="_blank" rel="noreferrer">CommunityDragon</a> (monster and minion stats from the game files, checked against the wiki),
  <a href="https://universe.leagueoflegends.com/" target="_blank" rel="noreferrer">Riot Universe</a> (regions), community charts and the official Arcane account (height, age). ${LEGAL}`;

const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, 'en'));

function select(label: string, options: string[], value: string, onChange: (v: string) => void): HTMLElement {
  const wrap = el('label', 'field');
  const s = el('select');
  s.append(new Option('all', ''), ...options.map((o) => new Option(o, o)));
  s.value = value;
  s.addEventListener('change', () => onChange(s.value));
  wrap.append(el('span', '', label), s);
  return wrap;
}

function renderTools(): void {
  if (state.tab === 'questions') {
    tools.replaceChildren(el('p', 'hint',
      `${CATEGORIES.length} categories, ${CLOSEST_TEMPLATES.length} question types. Every question of a daily flight (${CATEGORY_BLOCK} rounds) comes from a different category: rounds 1, 3 and 5 are "Name it", the rest "How much?". The categories and question types asked least in the last week come first, and no question comes back within 30 days.`));
    return;
  }
  const search = el('input', 'search');
  search.type = 'search';
  search.placeholder = state.tab === 'champions' ? 'Search by name or title…' : state.tab === 'buffs' ? 'Search buffs and questions…' : state.tab === 'rift' ? 'Search questions…' : state.tab === 'summoners' ? 'Search names and effects…' : 'Search by name…';
  search.value = state.q;
  search.addEventListener('input', () => {
    state.q = search.value;
    renderTable();
  });
  const parts: HTMLElement[] = [search];
  if (state.tab === 'champions') {
    parts.push(
      select('Region', uniq(champions.map((c) => c.region)), state.region, (v) => { state.region = v; renderTable(); }),
      select('Role', uniq(champions.flatMap((c) => c.tags)), state.role, (v) => { state.role = v; renderTable(); }),
    );
  } else if (state.tab === 'monsters') {
    parts.push(select('Type', uniq(monsters.map((m) => m.group)), state.group, (v) => { state.group = v; renderTable(); }));
  } else if (state.tab === 'rift') {
    parts.push(select('Topic', uniq(rift.map((f) => f.topic)), state.topic, (v) => { state.topic = v; renderTable(); }));
  } else if (state.tab === 'summoners') {
    parts.push(select('Mode', ['SR', 'ARAM'], state.spellMode, (v) => { state.spellMode = v; renderTable(); }));
  } else if (state.tab === 'buffs') {
    parts.push(select('From', uniq(buffs.map((b) => b.source)), state.source, (v) => { state.source = v; renderTable(); }));
  } else {
    const cb = el('label', 'field check');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = state.hideConsumables;
    box.addEventListener('change', () => { state.hideConsumables = box.checked; renderTable(); });
    cb.append(box, el('span', '', 'Hide consumables'));
    parts.push(select('Mode', ['SR', 'ARAM', 'Arena'], state.mode, (v) => { state.mode = v; renderTable(); }));
    parts.push(select('Tag', uniq(items.flatMap((i) => i.tags)), state.tag, (v) => { state.tag = v; renderTable(); }), cb);
  }
  parts.push(el('span', 'count', ''));
  tools.replaceChildren(...parts);
}

function rows(): Row[] {
  const q = normalize(state.q);
  if (state.tab === 'monsters') {
    return monsters.filter((m) => (!q || normalize(m.name).includes(q)) && (!state.group || m.group === state.group));
  }
  if (state.tab === 'rift') {
    return rift.filter((f) =>
      (!q || normalize(f.name).includes(q) || normalize(f.ask).includes(q)) && (!state.topic || f.topic === state.topic));
  }
  if (state.tab === 'summoners') {
    return summoners.filter((s) =>
      (!q || normalize(s.name).includes(q) || normalize(s.effect).includes(q)) &&
      (!state.spellMode || s.modes.includes(state.spellMode as 'SR' | 'ARAM')));
  }
  if (state.tab === 'buffs') {
    return buffs.filter((b) =>
      (!q || normalize(b.name).includes(q) || normalize(b.ask).includes(q) || normalize(b.source).includes(q)) &&
      (!state.source || b.source === state.source));
  }
  if (state.tab === 'champions') {
    return champions.filter((c) =>
      (!q || normalize(c.name).includes(q) || normalize(c.title).includes(q)) &&
      (!state.region || c.region === state.region) &&
      (!state.role || c.tags.includes(state.role)));
  }
  return items.filter((i) =>
    (!q || normalize(i.name).includes(q)) &&
    (!state.tag || i.tags.includes(state.tag)) &&
    (!state.mode || i.mode === state.mode) &&
    (!state.hideConsumables || !i.consumable));
}

/** The question catalogue: every category and template, with a sample question. */
function renderQuestions(): void {
  const head = el('tr');
  for (const h of ['Category', 'Rounds', '"Name it" question', '"How much?" example', 'Subjects', 'Scoring scale', 'Note']) head.append(el('th', '', h));
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  for (const cat of CATEGORIES) {
    for (const t of CLOSEST_TEMPLATES.filter((x) => x.category === cat)) {
      const subjects = valuesOf(t, true);
      const sample = subjects[Math.floor(subjects.length / 2)];
      const tr = el('tr');
      const scale = t.scaleFor ? `grows with the answer (${dec.format(scaleOf(t, sample.value))} ${t.unit} at ${t.format(sample.value)})` : `${dec.format(t.scale)} ${t.unit}`;
      for (const cell of [
        cat,
        canName(t) ? 'Name it + How much?' : 'How much? only',
        canName(t) ? t.question : '–',
        `${askOf(t, sample)} → ${t.format(sample.value)}`,
        num.format(subjects.length),
        scale,
        t.note ?? '',
      ]) tr.append(el('td', '', cell));
      tbody.append(tr);
    }
  }
  table.replaceChildren(thead, tbody);
  detail.hidden = true;
}

const note = el('p', 'hint table-note');

function renderTable(): void {
  if (state.tab === 'questions') { note.remove(); return renderQuestions(); }
  const COLS: Record<Exclude<Tab, 'questions'>, Column<never>[]> = { champions: CHAMP_COLS, items: ITEM_COLS, monsters: MONSTER_COLS, buffs: BUFF_COLS, rift: RIFT_COLS, summoners: SUMMONER_COLS };
  const cols = COLS[state.tab] as unknown as Column<Row>[];
  const sort = state.sort[state.tab];
  const col = cols.find((c) => c.key === sort.key) ?? cols[0];
  const list = rows().sort((a, b) => {
    const va = col.value(a);
    const vb = col.value(b);
    const d = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'en');
    return d * sort.dir || a.name.localeCompare(b.name, 'en');
  });

  const head = el('tr');
  for (const c of cols) {
    const th = el('th', c.num ? 'num' : '');
    const btn = el('button', '', c.label + (c.key === sort.key ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''));
    btn.addEventListener('click', () => {
      state.sort[state.tab] = { key: c.key, dir: c.key === sort.key ? -sort.dir : c.num ? -1 : 1 };
      renderTable();
    });
    th.setAttribute('aria-sort', c.key === sort.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none');
    th.append(btn);
    head.append(th);
  }
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  for (const r of list) {
    const tr = el('tr', r.id === state.selected ? 'sel' : '');
    tr.tabIndex = 0;
    for (const c of cols) {
      const td = el('td', c.num ? 'num' : '');
      const v = c.render ? c.render(r) : c.value(r);
      td.append(typeof v === 'number' ? num.format(v) : v);
      tr.append(td);
    }
    const open = () => {
      state.selected = r.id;
      tbody.querySelector('.sel')?.classList.remove('sel');
      tr.classList.add('sel');
      showDetail(r);
    };
    tr.addEventListener('click', open);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    tbody.append(tr);
  }
  table.replaceChildren(thead, tbody);
  const count = tools.querySelector('.count');
  if (count) count.textContent = `${list.length} results`;
  if (state.tab === 'monsters') {
    table.after(note);
    note.textContent = `Values when each one first spawns (patch ${monsterMeta.patch}, fetched ${monsterMeta.fetchedAt}), from the game files and checked against the League of Legends Wiki. * not asked in the game: the sources disagree or the value depends on the match (hover for why).`;
  } else if (state.tab === 'rift') {
    table.after(note);
    note.textContent = `Summoner's Rift numbers from the League of Legends Wiki (fetched ${monsterMeta.fetchedAt}); the data script stops if one changes. Passive gold and death timers are also checked against the game files.`;
  } else if (state.tab === 'summoners') {
    table.after(note);
    note.textContent = `Summoner spells of Summoner's Rift and ARAM (patch ${summonerMeta.patch}, fetched ${summonerMeta.fetchedAt}): the League of Legends Wiki's spell data, with cooldown, range and unlock level checked against Data Dragon. * the two sources disagree (hover for both numbers). Questions: Summoner's Rift spells only, in dailies from ${SPELLS_FROM}. Click a spell for its full effect and every number with its question.`;
  } else note.remove();
}

// ------------------------------------------------------------------ detail

function dl(pairs: [string, string | Node][]): HTMLElement {
  const d = el('dl');
  for (const [k, v] of pairs) {
    const dd = el('dd');
    dd.append(v);
    d.append(el('dt', '', k), dd);
  }
  return d;
}

function chip(i: Item): HTMLElement {
  const b = el('button', 'chip');
  b.append(icon(`${CDN}/item/${i.id}.png`, ''), el('span', '', `${i.name} · ${num.format(i.gold)}`));
  b.addEventListener('click', () => {
    state.selected = i.id;
    showDetail(i);
    renderTable();
  });
  return b;
}

function showDetail(r: Row): void {
  detail.hidden = false;
  const close = el('button', 'close', '×');
  close.setAttribute('aria-label', 'Close');
  close.addEventListener('click', () => {
    detail.hidden = true;
    state.selected = null;
    renderTable();
  });

  if ('cooldown' in r) {
    const s = r;
    const parts: Node[] = [close, detailHead(s.icon, s.name, `${modeText(s)} · ${num.format(s.cooldown)} s cooldown`), dl([
      ['Cooldown', sval('cooldown', (x) => `${num.format(x.cooldown)} seconds`)(s)],
      ...(s.charges ? [['Charges', `${s.charges} (one comes back every ${num.format(s.recharge ?? 0)} seconds)`] as [string, string]] : []),
      ['Range', sval('range', (x) => (x.range === null ? x.rangeText : `${num.format(x.range)} units`))(s)],
      ['Unlock level', sval('level', (x) => `summoner level ${x.level}`)(s)],
      ['Modes', modeText(s)],
      ['Tooltip', s.description],
      ['Source', wikiLink(s.wiki)],
    ]), el('h3', '', 'Effect'), el('p', 'note', s.effect)];
    for (const u of s.upgrades ?? []) parts.push(el('h3', '', u.name), el('p', 'note', u.effect));
    const why = Object.entries(s.excluded ?? {});
    if (why.length) {
      const ul = el('ul', 'stats');
      ul.append(...why.map(([k, v]) => el('li', '', `${k}: ${v}`)));
      parts.push(el('h3', '', 'Sources disagree'), ul);
    }
    const facts = factsOf(s);
    for (const name of [...new Set(facts.map((f) => f.name))]) {
      parts.push(el('h3', '', name === s.name ? 'Numbers' : `Numbers: ${name}`), dl(facts.filter((f) => f.name === name).map((f) => [f.label, factCell(f)])));
    }
    detail.replaceChildren(...parts);
  } else if ('group' in r) {
    const m = r;
    const growth = m.perLevel ? Object.entries(m.perLevel).map(([k, v]) => `+${dec.format(v)} ${({ hp: 'HP', ad: 'AD', armor: 'armor', magicResist: 'MR' } as Record<string, string>)[k]}`).join(', ') : '';
    const head = detailHead(m.icon, m.name, `${m.group} · first spawn ${clock(m.spawn)}`);
    const val = (stat: MonsterStat, label: string): [string, string | Node] => [label, mval(stat)(m)];
    const parts: Node[] = [close, head, dl([
      ['First spawn', m.spawn === null ? 'no fixed time' : clock(m.spawn)],
      ['Level at spawn', String(m.level)],
      val('gold', 'Gold (killer)'),
      val('xp', 'Experience'),
      val('hp', 'HP'),
      val('ad', 'Attack damage'),
      ['Armor', dec.format(m.armor)],
      ['Magic resist', dec.format(m.magicResist)],
      val('moveSpeed', 'Move speed'),
      ['Attack range', m.attackRange ? num.format(m.attackRange) : '–'],
      ...(growth ? [['Per level', `${growth} (up to level 18)`] as [string, string]] : []),
    ])];
    const why = Object.entries(m.excluded ?? {});
    if (why.length) {
      const ul = el('ul', 'stats');
      ul.append(...why.map(([k, v]) => el('li', '', `${k === 'moveSpeed' ? 'move speed' : k.toUpperCase()}: ${v}`)));
      parts.push(el('h3', '', 'Not asked in the game'), ul);
    }
    for (const n of m.notes ?? []) parts.push(el('p', 'note', n));
    const asks = buffs.filter((b) => b.source === m.name || (m.name.endsWith('Drake') && b.source === 'Elemental drakes'));
    if (asks.length) {
      const ul = el('ul', 'stats');
      ul.append(...asks.map((b) => el('li', '', `${b.name}: ${buffValue(b)} (${b.ask.replace(/\?$/, '')})`)));
      parts.push(el('h3', '', asks.length > 1 ? 'Buff numbers' : 'Buff number'), ul);
    }
    detail.replaceChildren(...parts);
  } else if ('topic' in r) {
    const f = r;
    const rowsList: [string, string | Node][] = [['Question', f.ask], ['Answer', riftValue(f)], ['Source', wikiLink(f.wiki)]];
    if (f.gameFile) rowsList.push(['Checked', `Same number in the game files (${f.gameFile}, patch ${monsterMeta.patch})`]);
    const parts: Node[] = [close, detailHead(f.icon, f.name, f.topic), dl(rowsList)];
    const more = rift.filter((o) => o.name === f.name && o.id !== f.id);
    if (more.length) parts.push(el('h3', '', `More about the ${f.name.toLowerCase()}`), dl(more.map((o) => [o.ask, riftValue(o)])));
    detail.replaceChildren(...parts);
  } else if ('ask' in r) {
    const b = r;
    const parts: Node[] = [close, detailHead(b.icon, b.name, `from ${b.source}`), dl([['Question', b.ask], ['Answer', buffValue(b)], ['Source', wikiLink(b.wiki)]])];
    const more = buffs.filter((o) => o.name === b.name && o.id !== b.id);
    if (more.length) parts.push(el('h3', '', `More of ${b.name}`), dl(more.map((o) => [o.ask, buffValue(o)])));
    const from = monsters.find((m) => m.name === b.source);
    if (from) parts.push(el('h3', '', b.source), dl([['First spawn', from.spawn === null ? 'no fixed time' : clock(from.spawn)], ['Gold (killer)', num.format(from.gold)], ['HP', num.format(from.hp)]]));
    detail.replaceChildren(...parts);
  } else if ('stats' in r && 'region' in r) {
    const c = r;
    const s = c.stats;
    const head = el('div', 'dhead');
    const big = icon(`${CDN}/champion/${c.id}.png`, c.name);
    big.className = 'big';
    const t = el('div');
    t.append(el('h2', '', c.name), el('p', 'sub', c.title));
    head.append(big, t);
    const splash = icon(`https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${c.id}_0.jpg`, '');
    splash.className = 'splash';
    detail.replaceChildren(close, splash, head, dl([
      ['Region', c.region],
      ['Role', c.tags.join(', ')],
      ['Resource', c.resource || '–'],
      ['Release', c.releaseDate],
      ['Skins', `${c.skins} (chromas not counted)`],
      ['Height', loreOf(c).height !== undefined ? `${meters(loreOf(c).height!)} (${OFFICIAL_HEIGHT.has(c.id) ? 'official' : 'fan estimate'})` : '–'],
      ['Age', loreOf(c).age !== undefined ? `${years(loreOf(c).age!)} (fan estimate)` : (lore.excluded?.[c.id]?.age ? `– (left out: ${lore.excluded[c.id].age})` : '–')],
      ...(c.notes ? c.notes.map((n): [string, string] => ['Note', n]) : []),
      ['Price', c.blueEssence ? `${num.format(c.blueEssence)} BE · ${num.format(c.rp ?? 0)} RP` : '–'],
    ]), el('h3', '', 'Base stats (level 1)'), dl([
      ['HP', `${num.format(s.hp)} (+${dec.format(s.hpPerLevel)}/level)`],
      ['Mana', num.format(s.mana)],
      ['Armor', dec.format(s.armor)],
      ['Magic Resist', dec.format(s.magicResist)],
      ['Attack Damage', dec.format(s.attackDamage)],
      ['Attack Speed', dec.format(s.attackSpeed)],
      ['Attack Range', num.format(s.attackRange)],
      ['Move Speed', num.format(s.moveSpeed)],
    ]));
  } else {
    const i = r as Item;
    const head = el('div', 'dhead');
    const big = icon(`${CDN}/item/${i.id}.png`, i.name);
    big.className = 'big';
    const t = el('div');
    t.append(el('h2', '', i.name), el('p', 'sub', `${num.format(i.gold)} gold`));
    head.append(big, t);
    const parts: Node[] = [close, head, dl([
      ['Total cost', `${num.format(i.gold)} gold`],
      ['Combine cost', `${num.format(i.goldBase)} gold`],
      ['Sells for', `${num.format(i.sell)} gold`],
      ['Mode', i.mode === 'SR' ? "Summoner's Rift" : i.mode],
      ['Tags', i.tags.join(', ') || '–'],
      ['Consumable', i.consumable ? 'yes' : 'no'],
    ])];
    const st = itemStats(i);
    if (st.length) {
      const ul = el('ul', 'stats');
      ul.append(...st.map((x) => el('li', '', x)));
      parts.push(el('h3', '', 'Stats'), ul);
    }
    const from = i.from.map((f) => itemById.get(f)).filter((x): x is Item => !!x);
    if (from.length) {
      const sum = from.reduce((a, b) => a + b.gold, 0);
      const box = el('div', 'chips');
      box.append(...from.map(chip));
      parts.push(el('h3', '', 'Recipe'), box, el('p', 'note', `${from.map((f) => num.format(f.gold)).join(' + ')} + ${num.format(i.goldBase)} combine = ${num.format(sum + i.goldBase)} gold`));
    }
    const into = buildsInto.get(i.id) ?? [];
    if (into.length) {
      const box = el('div', 'chips');
      box.append(...into.sort((a, b) => a.gold - b.gold).map(chip));
      parts.push(el('h3', '', 'Builds into'), box);
    }
    detail.replaceChildren(...parts);
  }
  detail.scrollTop = 0;
}

// ------------------------------------------------------------------ tabs

document.querySelectorAll<HTMLButtonElement>('.tabs [role=tab]').forEach((b) => {
  b.addEventListener('click', () => {
    state.tab = b.dataset.tab as Tab;
    state.q = '';
    state.selected = null;
    detail.hidden = true;
    document.querySelectorAll('.tabs [role=tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    renderTools();
    renderTable();
  });
});

renderTools();
renderTable();
