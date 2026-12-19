/**
 * Build-time snapshot of Summoner's Rift monsters, lane minions and monster
 * buffs. Run with `npm run fetch-monsters`; writes src/data/monsters.json,
 * which is committed. The game never calls these sources at run time.
 *
 * Every number is fact-checked against two sources:
 * - CommunityDragon (raw game files of the live patch): base stats, gold,
 *   experience, per-level growth. These are the values the game loads.
 * - League of Legends Wiki (CC BY-SA 3.0), the monster's infobox: the same
 *   numbers, plus first spawn time and starting level.
 * When the two disagree by more than 1.5%, the value stays in the data (and
 * on the db page) but is kept out of the questions, with both numbers noted.
 *
 * Buffs have no plain numbers in the game files (they live in spell scripts),
 * so they come from the wiki's buff data templates. The script checks that
 * each expected number still appears there, and stops when one does not.
 */
import { readFile, writeFile } from 'node:fs/promises';
import type { Buff, Monster, MonsterData, MonsterStat, RiftFact } from '../src/data/types.ts';

const UA = { 'User-Agent': 'topside-data-snapshot/0.1 (hobby project, build-time only)' };
const CDRAGON = 'https://raw.communitydragon.org/latest';
const WIKI = 'https://wiki.leagueoflegends.com/en-us';
/** Relative difference under which game file and wiki count as agreeing (rounding). */
const TOLERANCE = 0.015;

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

interface Config {
  /** CommunityDragon character folder. */
  unit: string;
  name: string;
  group: Monster['group'];
  /** Wiki page holding the infobox, and the infobox's name when it differs from `name`. */
  wiki: string;
  infobox?: string;
  /** First spawn in seconds, when the infobox has none (minions). */
  spawn?: number;
  /** Added to the game file's value at the first spawn (minion upgrades). */
  adjust?: Partial<Record<MonsterStat, number>>;
  excluded?: Partial<Record<MonsterStat, string>>;
  notes?: string[];
}

const CAMP_SCALING = 'Camp monsters gain HP, attack damage and experience with the average champion level; the values here are at level 1, when they first spawn.';
const MINION_UPGRADES = 'Minions upgrade every 90 seconds from 0:30 and gain HP and attack damage; base values shown.';
const SCUTTLE = 'Rift Scuttler scales with the average champion level and first spawns at 2:55, when champions are past level 1; base values shown.';

/** Square HUD portraits (CommunityDragon, game/assets/characters/…), for the data page. */
const ICONS: Record<string, string> = {
  sru_blue: 'sru_blue/hud/bluesentinel_square.png',
  sru_red: 'sru_red/hud/brambleback_square.png',
  sru_gromp: 'sru_gromp/hud/gromp_square.png',
  sru_murkwolf: 'sru_murkwolf/hud/greatermurkwolf_square.png',
  sru_murkwolfmini: 'sru_murkwolfmini/hud/murkwolf_square.png',
  sru_razorbeak: 'sru_razorbeak/hud/razorbeak_square.png',
  sru_razorbeakmini: 'sru_razorbeakmini/hud/razorbeakmini_square.png',
  sru_krug: 'sru_krug/hud/ancientkrug_square.png',
  sru_krugmini: 'sru_krugmini/hud/krug_square.png',
  sru_krugminimini: 'sru_krugmini/hud/krug_square.png',
  sru_crab: 'sru_crab/hud/crab_square_0.png',
  sru_horde: 'sru_horde/hud/sru_voidgrub_square.png',
  sru_riftherald: 'sru_riftherald/hud/sruriftherald_square.png',
  sru_baron: 'sru_baron/hud/baron_square.png',
  sru_dragon_elder: 'sru_dragon_elder/hud/dragon_square_elder.png',
  sru_dragon_fire: 'sru_dragon_fire/hud/dragon_square_fire.png',
  sru_dragon_earth: 'sru_dragon_earth/hud/dragon_square_earth.png',
  sru_dragon_water: 'sru_dragon_water/hud/dragon_square_water.png',
  sru_dragon_air: 'sru_dragon_air/hud/dragon_air_square.png',
  sru_dragon_hextech: 'sru_dragon_hextech/hud/icons2d/dragon_square_hextech.png',
  sru_dragon_chemtech: 'sru_dragon_chemtech/hud/icons2d/dragon_square_chemtech.png',
  sru_orderminionmelee: 'sru_orderminionmelee/hud/bluemelee_square.png',
  sru_orderminionranged: 'sru_orderminionranged/hud/bluerange_square.png',
  sru_orderminionsiege: 'sru_orderminionsiege/hud/bluemechcannon_square.png',
};
const ICON_ROOT = `${CDRAGON}/game/assets/characters/`;
/** Buffs without an icon of their own show the portrait of the monster that grants them. */
const ELEMENTAL_ICON = 'sru_dragon/hud/dragon_square.png';
/**
 * Buffs with their own in-game icon, by buff name. Each was matched against
 * the wiki's buff icon (File:<buff> buff.png): Hand of Baron pixel for pixel,
 * the souls up to resampling. The crests, Elder and the Dragon Slayer stacks
 * have no matching file in the game files, so they keep the portrait.
 */
/** The game's own buff icons (game/data/spells/icons2d), each checked by eye against the wiki's buff icon. */
const SPELL_ICON = (f: string) => `${CDRAGON}/game/data/spells/icons2d/${f}.png`;
const BUFF_ICONS: Record<string, string> = {
  'Hand of Baron': `${CDRAGON}/game/assets/shared/spells/icons2d/exaltedwithbaron.png`,
  'Crest of Insight': SPELL_ICON('buffcampblue'),
  'Crest of Cinders': SPELL_ICON('buffcampred'),
  'Aspect of the Dragon': SPELL_ICON('dragonbuff_final'),
  // the drakes' stacking buffs share the Dragon Slayer icon
  ...Object.fromEntries(
    ['Infernal Might', 'Mountainous Vigor', 'Oceanic Will', "Cloudbringer's Grace", 'Hextech Prowess', 'Chemtech Blight'].map((n) => [n, SPELL_ICON('dragonbuff_stack')]),
  ),
  ...Object.fromEntries(
    ['Infernal', 'Mountain', 'Ocean', 'Cloud', 'Hextech', 'Chemtech'].map((e) => [
      `${e} Dragon Soul`, `${CDRAGON}/game/data/shared/spells/icons2d/dragonsoulicon${e.toLowerCase()}.png`,
    ]),
  ),
};
const UI = `${CDRAGON}/plugins/rcp-fe-lol-match-history/global/default`;
/** Data Dragon item icon, at the patch of src/data/meta.json. */
const ddragonPatch = (JSON.parse(await readFile(new URL('../src/data/meta.json', import.meta.url), 'utf8')) as { patch: string }).patch;
const ITEM_ICON = (id: number) => `https://ddragon.leagueoflegends.com/cdn/${ddragonPatch}/img/item/${id}.png`;

const UNITS: Config[] = [
  { unit: 'sru_blue', name: 'Blue Sentinel', group: 'Jungle camp', wiki: 'Blue_Sentinel', notes: [CAMP_SCALING] },
  { unit: 'sru_red', name: 'Red Brambleback', group: 'Jungle camp', wiki: 'Red_Brambleback', notes: [CAMP_SCALING] },
  { unit: 'sru_gromp', name: 'Gromp', group: 'Jungle camp', wiki: 'Gromp', notes: [CAMP_SCALING] },
  { unit: 'sru_murkwolf', name: 'Greater Murk Wolf', group: 'Jungle camp', wiki: 'Murk_Wolf_camp', notes: [CAMP_SCALING] },
  { unit: 'sru_murkwolfmini', name: 'Murk Wolf', group: 'Jungle camp', wiki: 'Murk_Wolf_camp', notes: [CAMP_SCALING] },
  { unit: 'sru_razorbeak', name: 'Crimson Raptor', group: 'Jungle camp', wiki: 'Raptor_camp', notes: [CAMP_SCALING] },
  { unit: 'sru_razorbeakmini', name: 'Raptor', group: 'Jungle camp', wiki: 'Raptor_camp', notes: [CAMP_SCALING] },
  { unit: 'sru_krug', name: 'Ancient Krug', group: 'Jungle camp', wiki: 'Krug_camp', notes: [CAMP_SCALING] },
  { unit: 'sru_krugmini', name: 'Krug', group: 'Jungle camp', wiki: 'Krug_camp', notes: [CAMP_SCALING] },
  { unit: 'sru_krugminimini', name: 'Mini Krug', group: 'Jungle camp', wiki: 'Krug_camp', notes: [CAMP_SCALING] },
  {
    unit: 'sru_crab', name: 'Rift Scuttler', group: 'Jungle camp', wiki: 'Rift_Scuttler_camp',
    excluded: { gold: SCUTTLE, xp: SCUTTLE, hp: SCUTTLE, ad: SCUTTLE },
    notes: ['The first Rift Scuttler of the game has 65% of its health.'],
  },
  { unit: 'sru_horde', name: 'Voidgrub', group: 'Epic monster', wiki: 'Voidgrub_camp' },
  { unit: 'sru_riftherald', name: 'Rift Herald', group: 'Epic monster', wiki: 'Rift_Herald' },
  { unit: 'sru_baron', name: 'Baron Nashor', group: 'Epic monster', wiki: 'Baron_Nashor', notes: ['Gold and experience: 150 gold and 650 experience to every member of the team, plus 100 gold to the killer.'] },
  { unit: 'sru_dragon_elder', name: 'Elder Dragon', group: 'Epic monster', wiki: 'Elder_Dragon', notes: ['Spawns after a team takes the Dragon Soul. 150 gold and 650 experience to every member of the team, plus 100 gold to the killer.'] },
  { unit: 'sru_dragon_fire', name: 'Infernal Drake', group: 'Epic monster', wiki: 'Infernal_Drake' },
  { unit: 'sru_dragon_earth', name: 'Mountain Drake', group: 'Epic monster', wiki: 'Mountain_Drake' },
  { unit: 'sru_dragon_water', name: 'Ocean Drake', group: 'Epic monster', wiki: 'Ocean_Drake' },
  { unit: 'sru_dragon_air', name: 'Cloud Drake', group: 'Epic monster', wiki: 'Cloud_Drake' },
  { unit: 'sru_dragon_hextech', name: 'Hextech Drake', group: 'Epic monster', wiki: 'Hextech_Drake' },
  { unit: 'sru_dragon_chemtech', name: 'Chemtech Drake', group: 'Epic monster', wiki: 'Chemtech_Drake' },
  {
    unit: 'sru_orderminionmelee', name: 'Melee Minion', group: 'Minion', wiki: 'Melee_minion', spawn: 30,
    excluded: { hp: MINION_UPGRADES, ad: MINION_UPGRADES },
  },
  {
    unit: 'sru_orderminionranged', name: 'Caster Minion', group: 'Minion', wiki: 'Caster_minion', spawn: 30,
    excluded: { hp: MINION_UPGRADES, ad: MINION_UPGRADES },
  },
  {
    unit: 'sru_orderminionsiege', name: 'Siege Minion', group: 'Minion', wiki: 'Siege_minion', spawn: 90,
    // 49 gold in the game files, +1 per upgrade; the first ones (1:30) have had the 0:30 upgrade
    adjust: { gold: 1 },
    excluded: { hp: MINION_UPGRADES, ad: MINION_UPGRADES },
    notes: ['Worth 1 more gold with every upgrade; the first siege minions (wave 3, 1:30) give 50.'],
  },
];

/**
 * Buff numbers, each with a piece of text that must appear in the wiki's
 * buff data template (or page) for the number to be trusted.
 */
interface BuffConfig extends Omit<Buff, 'wiki'> {
  page: string;
  check: string;
}

const BUFFS: BuffConfig[] = [
  // Dragon Slayer stacks (per drake)
  { id: 'infernal-stack', name: 'Infernal Might', source: 'Infernal Drake', kind: 'percent', value: 3, ask: 'How much % attack damage and ability power does one Infernal Drake give?', page: 'Template:Buff_data_Infernal_Might', check: '|3 to 3*4 for 4' },
  { id: 'mountain-stack', name: 'Mountainous Vigor', source: 'Mountain Drake', kind: 'percent', value: 5, ask: 'How much % armor and magic resist does one Mountain Drake give?', page: 'Template:Buff_data_Mountainous_Vigor', check: '|5 to 5*4 for 4' },
  { id: 'ocean-stack', name: 'Oceanic Will', source: 'Ocean Drake', kind: 'percent', value: 2, ask: 'One Ocean Drake restores how much % of your missing health every 5 seconds?', page: 'Template:Buff_data_Oceanic_Will', check: '|2 to 2*4 for 4' },
  { id: 'cloud-stack', name: "Cloudbringer's Grace", source: 'Cloud Drake', kind: 'percent', value: 5, ask: 'How much % slow resist and out-of-combat move speed does one Cloud Drake give?', page: "Template:Buff_data_Cloudbringer's_Grace", check: '|5 to 5*4 for 4|key=%' },
  { id: 'hextech-stack-as', name: 'Hextech Prowess', source: 'Hextech Drake', kind: 'percent', value: 5, ask: 'How much % bonus attack speed does one Hextech Drake give?', page: 'Template:Buff_data_Hextech_Prowess', check: '|5 to 5*4 for 4|key=%' },
  { id: 'hextech-stack-ah', name: 'Hextech Prowess', source: 'Hextech Drake', kind: 'amount', value: 5, ask: 'How much ability haste does one Hextech Drake give?', page: 'Template:Buff_data_Hextech_Prowess', check: '|5 to 5*4 for 4}} {{sti|ah' },
  { id: 'chemtech-stack', name: 'Chemtech Blight', source: 'Chemtech Drake', kind: 'percent', value: 6, ask: 'How much % tenacity and heal and shield power does one Chemtech Drake give?', page: 'Template:Buff_data_Chemtech_Blight', check: '|6 to 24 for 4|key=%' },
  // Dragon Souls
  { id: 'soul-drakes', name: 'Dragon Soul', source: 'Elemental drakes', kind: 'amount', value: 4, ask: 'How many drakes does a team need to slay to get the Dragon Soul?', page: 'Dragon_Slayer', check: 'the first team that earns the fourth Dragon Slayer stack' },
  { id: 'infernal-soul-dmg', name: 'Infernal Dragon Soul', source: 'Infernal Drake', kind: 'amount', value: 100, ask: 'How much base damage does the Infernal Dragon Soul explosion deal?', page: 'Template:Buff_data_Infernal_Dragon_Soul', check: 'dealing 100 {{as' },
  { id: 'infernal-soul-cd', name: 'Infernal Dragon Soul', source: 'Infernal Drake', kind: 'seconds', value: 3, ask: 'What is the cooldown of the Infernal Dragon Soul explosion (in seconds)?', page: 'Template:Buff_data_Infernal_Dragon_Soul', check: '(3 second cooldown)' },
  { id: 'mountain-soul-shield', name: 'Mountain Dragon Soul', source: 'Mountain Drake', kind: 'amount', value: 220, ask: 'How big is the base shield of the Mountain Dragon Soul?', page: 'Template:Buff_data_Mountain_Dragon_Soul', check: 'for 220 {{as' },
  { id: 'mountain-soul-wait', name: 'Mountain Dragon Soul', source: 'Mountain Drake', kind: 'seconds', value: 5, ask: 'How many seconds without taking damage until the Mountain Dragon Soul shields you?', page: 'Template:Buff_data_Mountain_Dragon_Soul', check: 'After not taking damage for 5 seconds' },
  { id: 'ocean-soul-heal', name: 'Ocean Dragon Soul', source: 'Ocean Drake', kind: 'amount', value: 150, ask: 'How much base health does the Ocean Dragon Soul restore when you damage a champion?', page: 'Template:Buff_data_Ocean_Dragon_Soul', check: '{{as|150|heal}}' },
  { id: 'cloud-soul-ms', name: 'Cloud Dragon Soul', source: 'Cloud Drake', kind: 'percent', value: 15, ask: 'How much % bonus move speed does the Cloud Dragon Soul always give?', page: 'Template:Buff_data_Cloud_Dragon_Soul', check: "15% '''bonus''' movement speed" },
  { id: 'cloud-soul-ult', name: 'Cloud Dragon Soul', source: 'Cloud Drake', kind: 'percent', value: 60, ask: 'How much % bonus move speed does the Cloud Dragon Soul give right after you cast your ultimate?', page: 'Template:Buff_data_Cloud_Dragon_Soul', check: 'increased to {{as|60%|ms}}' },
  { id: 'cloud-soul-cd', name: 'Cloud Dragon Soul', source: 'Cloud Drake', kind: 'seconds', value: 30, ask: "What is the cooldown of the Cloud Dragon Soul's speed burst (in seconds)?", page: 'Template:Buff_data_Cloud_Dragon_Soul', check: '(30 second cooldown)' },
  { id: 'hextech-soul-cd', name: 'Hextech Dragon Soul', source: 'Hextech Drake', kind: 'seconds', value: 8, ask: 'What is the cooldown of the Hextech Dragon Soul chain lightning (in seconds)?', page: 'Template:Buff_data_Hextech_Dragon_Soul', check: '(8 second cooldown)' },
  { id: 'chemtech-soul', name: 'Chemtech Dragon Soul', source: 'Chemtech Drake', kind: 'percent', value: 13, ask: 'Below 50% health, how much % increased damage and damage reduction does the Chemtech Dragon Soul give?', page: 'Template:Buff_data_Chemtech_Dragon_Soul', check: 'gain 13% increased damage and damage reduction' },
  // Elder Dragon
  { id: 'elder-duration', name: 'Aspect of the Dragon', source: 'Elder Dragon', kind: 'seconds', value: 150, ask: 'How many seconds does the Elder Dragon buff last?', page: 'Template:Buff_data_Aspect_of_the_Dragon', check: '|duration     = 150 seconds' },
  { id: 'elder-execute', name: 'Aspect of the Dragon', source: 'Elder Dragon', kind: 'percent', value: 20, ask: 'Below what % of maximum health does the Elder Dragon buff execute a champion?', page: 'Template:Buff_data_Aspect_of_the_Dragon', check: "'''below''' 20% of their '''maximum''' health" },
  // Baron Nashor
  { id: 'baron-duration', name: 'Hand of Baron', source: 'Baron Nashor', kind: 'seconds', value: 180, ask: 'How many seconds does Hand of Baron last?', page: 'Template:Buff_data_Hand_of_Baron', check: '|duration     = 180 seconds' },
  { id: 'baron-ad', name: 'Hand of Baron', source: 'Baron Nashor', kind: 'amount', value: 12, ask: 'How much bonus attack damage does Hand of Baron give when Baron is slain at 20:00?', page: 'Template:Buff_data_Hand_of_Baron', check: '|12;14;16;19;22;26;30;34;39;43;48|20;22;24' },
  { id: 'baron-ap', name: 'Hand of Baron', source: 'Baron Nashor', kind: 'amount', value: 20, ask: 'How much ability power does Hand of Baron give when Baron is slain at 20:00?', page: 'Template:Buff_data_Hand_of_Baron', check: '|20;23;27;32;37;43;50;57;65;72;80|20;22;24' },
  // Buff camps
  { id: 'blue-duration', name: 'Crest of Insight', source: 'Blue Sentinel', kind: 'seconds', value: 120, ask: 'How many seconds does the blue buff (Crest of Insight) last?', page: 'Template:Buff_data_Crest_of_Insight', check: '|duration     = 120 seconds' },
  { id: 'blue-ah', name: 'Crest of Insight', source: 'Blue Sentinel', kind: 'amount', value: 10, ask: 'How much ability haste does the blue buff give at level 1?', page: 'Template:Buff_data_Crest_of_Insight', check: '{{pp|10;15;20|1;6;11}} ability haste' },
  { id: 'red-duration', name: 'Crest of Cinders', source: 'Red Brambleback', kind: 'seconds', value: 120, ask: 'How many seconds does the red buff (Crest of Cinders) last?', page: 'Template:Buff_data_Crest_of_Cinders', check: '|duration     = 120 seconds' },
  { id: 'red-slow', name: 'Crest of Cinders', source: 'Red Brambleback', kind: 'percent', value: 10, ask: "How much % does the red buff's slow slow at level 1?", page: 'Template:Buff_data_Crest_of_Cinders', check: '{{rd|10;15;25|5;7.5;12.5|levels=1;6;11' },
  { id: 'red-burn', name: 'Crest of Cinders', source: 'Red Brambleback', kind: 'amount', value: 15, ask: "How much total true damage does the red buff's burn deal at level 1?", page: 'Template:Buff_data_Crest_of_Cinders', check: '{{pplevel|15 to 54|' },
];

/**
 * Summoner's Rift rule and structure numbers. `check` must match the wiki page
 * (a string, or a pattern when the number sits a few lines below its label).
 */
interface RiftConfig extends Omit<RiftFact, 'wiki' | 'gameFile'> {
  page: string;
  check: string | RegExp;
}

const RIFT: RiftConfig[] = [
  { id: 'outer-turret-hp', name: 'Outer turret', topic: 'Structures', kind: 'health', value: 9000, ask: 'How much health does an outer turret have (plates included)?', page: 'Turret', check: /\|name\s*= Outer turret\n\|health\s*= 9000\n/ },
  { id: 'inner-turret-hp', name: 'Inner turret', topic: 'Structures', kind: 'health', value: 5000, ask: 'How much health does an inner turret have?', page: 'Turret', check: /\|name\s*= Inner turret\n\|health\s*= 5000\n/ },
  { id: 'inhib-turret-hp', name: 'Inhibitor turret', topic: 'Structures', kind: 'health', value: 4750, ask: 'How much health does an inhibitor turret have?', page: 'Turret', check: /\|name\s*= Inhibitor turret\n\|health\s*= 4750\n/ },
  { id: 'nexus-turret-hp', name: 'Nexus turret', topic: 'Structures', kind: 'health', value: 3500, ask: 'How much health does a Nexus turret have?', page: 'Turret', check: /\|name\s*= Nexus turret\n\|health\s*= 3500\n/ },
  { id: 'inhibitor-hp', name: 'Inhibitor', topic: 'Structures', kind: 'health', value: 4000, ask: 'How much health does an inhibitor have?', page: 'Inhibitor', check: 'Inhibitors have 4000 [[health]]' },
  { id: 'nexus-hp', name: 'Nexus', topic: 'Structures', kind: 'health', value: 5500, ask: 'How much health does the Nexus have?', page: 'Nexus', check: 'The Nexus has 5500 [[health]]' },

  { id: 'passive-gold', name: 'Passive gold', topic: 'Gold', kind: 'gold', value: 20.4, ask: 'How much passive gold does a champion earn every 10 seconds?', page: 'Gold', check: '{{g|20.4}} per 10 seconds' },
  { id: 'plate-gold', name: 'Turret plate', topic: 'Gold', kind: 'gold', value: 120, ask: 'How much local gold does destroying one turret plate give?', page: 'Turret', check: "Destroying a plate grants {{g|120}} '''local''' gold." },
  { id: 'outer-turret-gold', name: 'Outer turret', topic: 'Gold', kind: 'gold', value: 50, ask: 'How much global gold does each player get when an outer turret falls (before 11:00)?', page: 'Turret', check: /\|name\s*= Outer turret\n\|health\s*= 9000\n[\s\S]*?\|globalgold\s*= 50\n/ },
  { id: 'inner-turret-gold', name: 'Inner turret', topic: 'Gold', kind: 'gold', value: 25, ask: 'How much global gold does each player get when an inner turret falls?', page: 'Turret', check: /\|name\s*= Inner turret\n[\s\S]*?\|globalgold\s*= 25\n/ },
  { id: 'first-turret-gold', name: 'First turret', topic: 'Gold', kind: 'gold', value: 300, ask: 'How much bonus gold does the first turret takedown of the game give?', page: 'Turret', check: 'The first turret takedown grants a bonus {{g|300}}.' },
  { id: 'kill-bounty', name: 'Champion kill', topic: 'Gold', kind: 'gold', value: 300, ask: 'How much is the base gold bounty for killing a champion below level 6 (no streaks)?', page: 'Champion_gold_bounties', check: '300g until level 6, then +10g per level, capped at 420g' },
  { id: 'kill-bounty-max', name: 'Champion kill', topic: 'Gold', kind: 'gold', value: 420, ask: 'How much is the base gold bounty for killing a level 18 champion (no streaks)?', page: 'Champion_gold_bounties', check: '300g until level 6, then +10g per level, capped at 420g' },

  { id: 'passive-gold-start', name: 'Passive gold', topic: 'Timers and rules', kind: 'other', value: 65, ask: 'How many seconds into the game does passive gold start?', page: 'Gold', check: 'starts at {{tt|1:05|' },
  { id: 'death-timer-1', name: 'Death timer', topic: 'Timers and rules', kind: 'other', value: 10, ask: 'How many seconds is the death timer of a level 1 champion (before 15:00)?', page: 'Death', check: "'''BRW''' = {{pp|10;10;12;12;14;16;20;25;28;32.5;35;37.5;40;42.5;45;47.5;50;52.5|" },
  { id: 'inhibitor-respawn', name: 'Inhibitor', topic: 'Timers and rules', kind: 'other', value: 300, ask: 'How many seconds after it is destroyed does an inhibitor respawn?', page: 'Inhibitor', check: 'Destroyed inhibitors respawn after 5 minutes' },
  { id: 'nexus-turret-respawn', name: 'Nexus turret', topic: 'Timers and rules', kind: 'other', value: 180, ask: 'How many seconds after it is destroyed does a Nexus turret respawn?', page: 'Turret', check: 'Nexus turrets respawn 3 minutes after being destroyed' },
  { id: 'homestart-ms', name: 'Homestart', topic: 'Timers and rules', kind: 'other', value: 175, ask: 'How much % bonus move speed does Homestart give at the start of the game?', page: 'Homeguard', check: "grants {{as|175% '''bonus''' movement speed}} for 15 seconds" },
  { id: 'stealth-ward-sight', name: 'Stealth Ward', topic: 'Timers and rules', kind: 'other', value: 900, ask: 'What is the sight radius of a Stealth Ward?', page: 'Stealth_Ward', check: 'Have a sight radius of 900' },
];

// ------------------------------------------------------------ game files

interface Value { baseValue?: number }
type Rec = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === 'number' ? v : (v as Value | undefined)?.baseValue ?? 0);

async function gameRecord(unit: string): Promise<Rec> {
  const bin = JSON.parse(await get(`${CDRAGON}/game/data/characters/${unit}/${unit}.bin.json`)) as Record<string, Rec>;
  // the Summoner's Rift record is the root one; others are for other modes
  const root = Object.entries(bin).find(([k, v]) => v.__type === 'CharacterRecord' && k.endsWith('/Root'));
  if (!root) throw new Error(`no root record for ${unit}`);
  return root[1];
}

// ------------------------------------------------------------ wiki infobox

/** The `{{Infobox unit … }}` block of `name` on a wiki page, as field → raw value. */
function infobox(page: string, name: string): Record<string, string> {
  const boxes = page.split('{{Infobox unit').slice(1);
  for (const box of boxes) {
    // the box ends where its braces close; fields may hold nested templates
    let depth = 1;
    let end = 0;
    for (; end < box.length - 1 && depth > 0; end++) {
      if (box[end] === '{' && box[end + 1] === '{') { depth++; end++; }
      else if (box[end] === '}' && box[end + 1] === '}') { depth--; end++; }
    }
    const fields: Record<string, string> = {};
    for (const line of box.slice(0, end).split('\n')) {
      const m = /^\s*\|\s*([a-z]+)\s*=\s*(.*)$/.exec(line);
      if (m) fields[m[1]] = m[2].trim();
    }
    if (fields.name === name) return fields;
  }
  throw new Error(`no infobox "${name}"`);
}

/** The number a wiki field states: `{{tt|150|…}}|{{tt|+100|…}}` adds up the parts, otherwise the first number. */
function wikiNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const s = raw
    .replace(/\{\{#expr:([\d.]+)\*([\d.]+)\}\}/g, (_, a, b) => String(Number(a) * Number(b)))
    .replace(/#vardefineecho:[^|]*\|/g, '')
    .replace(/type=[a-z ]+\|/g, '');
  const parts = [...s.matchAll(/\{\{tt\|\+?([\d.]+)\|/g)].map((m) => Number(m[1]));
  if (parts.length) return parts.reduce((a, b) => a + b, 0);
  const first = /(\d+(?:\.\d+)?)/.exec(s);
  return first ? Number(first[1]) : null;
}

function seconds(raw: string | undefined): number | null {
  const m = raw && /^(\d+):(\d\d)$/.exec(raw.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

// ------------------------------------------------------------ main

async function main(): Promise<void> {
  const version = JSON.parse(await get(`${CDRAGON}/content-metadata.json`)).version as string;
  const patch = version.split('+')[0].split('.').slice(0, 2).join('.');
  const pages = new Map<string, Promise<string>>();
  const page = (title: string) => {
    if (!pages.has(title)) pages.set(title, get(`${WIKI}/${encodeURI(title).replace(/'/g, '%27')}?action=raw`));
    return pages.get(title)!;
  };

  const monsters: Monster[] = [];
  const report: string[] = [];
  for (const u of UNITS) {
    const [rec, raw] = await Promise.all([gameRecord(u.unit), page(u.wiki)]);
    const box = infobox(raw, u.infobox ?? u.name);
    const adj = (k: MonsterStat) => u.adjust?.[k] ?? 0;
    const m: Monster = {
      id: u.unit.replace(/^sru_/, ''),
      name: u.name,
      group: u.group,
      spawn: u.spawn ?? seconds(box.spawntime),
      level: Number(box.startinglevel ?? 1),
      gold: num(rec.goldGivenOnDeath) + num(rec.globalGoldGivenOnDeath) + adj('gold'),
      xp: num(rec.expGivenOnDeath) + num(rec.globalExpGivenOnDeath) + adj('xp'),
      hp: num(rec.baseHPModifiable),
      ad: num(rec.baseDamageModifiable),
      armor: num(rec.baseArmorModifiable),
      magicResist: num(rec.baseMR),
      // Baron never moves; the game file still has a speed
      moveSpeed: u.unit === 'sru_baron' ? null : num(rec.baseMoveSpeedModifiable),
      attackRange: num(rec.attackRangeModifiable),
    };
    const perLevel = {
      hp: num(rec.hpPerLevelModifiable), ad: num(rec.damagePerLevelModifiable),
      armor: num(rec.armorPerLevelModifiable), magicResist: num(rec.mrPerLevel),
    };
    if (Object.values(perLevel).some((v) => v > 0)) {
      m.perLevel = Object.fromEntries(Object.entries(perLevel).filter(([, v]) => v > 0));
    }

    // fact-check against the wiki's infobox
    const excluded: Partial<Record<MonsterStat, string>> = { ...u.excluded };
    const wiki: Record<MonsterStat, string> = { gold: 'gold', xp: 'exp', hp: 'hp', ad: 'damage', moveSpeed: 'movespeed' };
    for (const [stat, field] of Object.entries(wiki) as [MonsterStat, string][]) {
      const ours = m[stat];
      const theirs = wikiNumber(box[field]);
      if (ours === null || excluded[stat]) continue;
      if (stat === 'ad' && rec.baseDamageModifiable === undefined && theirs !== null) {
        // some small monsters have no base damage in their record
        m.ad = theirs;
        excluded.ad = 'Only the wiki has this number.';
      } else if (theirs === null) {
        excluded[stat] = 'Only one source has this number.';
      } else if (Math.abs(ours - theirs) > Math.max(ours, theirs) * TOLERANCE) {
        excluded[stat] = `Sources disagree: ${ours} in the game files, ${theirs} on the wiki.`;
      } else continue;
      report.push(`${u.name} ${stat}: ${excluded[stat]}`);
    }
    if (m.spawn === null && u.unit !== 'sru_dragon_elder') report.push(`${u.name}: no spawn time`);
    if (Object.keys(excluded).length) m.excluded = excluded;
    if (u.notes) m.notes = u.notes;
    m.icon = ICON_ROOT + ICONS[u.unit];
    monsters.push(m);
  }

  const buffs: Buff[] = [];
  for (const { page: title, check, ...b } of BUFFS) {
    const raw = await page(title);
    if (!raw.includes(check)) throw new Error(`${b.id}: "${check}" not found on ${title}; the value may have changed`);
    const from = monsters.find((m) => m.name === b.source);
    buffs.push({ ...b, wiki: `${WIKI}/${title}`, icon: BUFF_ICONS[b.name] ?? from?.icon ?? ICON_ROOT + ELEMENTAL_ICON });
  }

  // rift numbers: wiki check, plus the game files where they hold the number
  const map = JSON.parse(await get(`${CDRAGON}/game/data/maps/shipping/map11/map11.bin.json`)) as Record<string, Rec>;
  const records = Object.values(map);
  const constant = (key: string): number[] => records.flatMap((r) => {
    const c = ((r.mGroups as Rec | undefined)?.['{5cb02b41}'] as Rec | undefined)?.mConstants as Record<string, { mValue?: number }> | undefined;
    const v = c?.[key]?.mValue;
    return v === undefined ? [] : [v];
  });
  const interval = constant('ai_AmbientGoldInterval')[0] ?? 5;
  const deathTables = records.filter((r) => r.__type === 'DeathTimes').map((r) => (r.mTimeDeadPerLevel as number[]) ?? []);
  const inGame: Record<string, boolean> = {
    'passive-gold': constant('ai_AmbientGoldAmount').some((g) => Math.abs(g * (10 / interval) - 20.4) < 0.01),
    'death-timer-1': deathTables.some((t) => t.slice(0, 10).join() === '10,10,12,12,14,16,20,25,28,32.5'),
  };
  const turret = `${ICON_ROOT}sruap_turret_order5/hud/turret_blue_square.png`;
  const RIFT_ICONS: Record<string, string> = {
    'Outer turret': turret, 'Inner turret': turret, 'Inhibitor turret': turret, 'Nexus turret': turret, 'Turret plate': turret, 'First turret': turret,
    Inhibitor: `${ICON_ROOT}inhibitor/hud/inhibitor_blue_square.png`,
    Nexus: `${ICON_ROOT}nexus/hud/nexus_blue_square.png`,
    'Passive gold': `${UI}/icon_gold.png`,
    'Champion kill': `${UI}/kills.png`,
    'Death timer': `${UI}/dead_blue.png`,
    Homestart: SPELL_ICON('summoner_haste'), // Homeguard shows the Ghost icon in game
    'Stealth Ward': ITEM_ICON(3340),
  };
  const rift: RiftFact[] = [];
  for (const { page: title, check, ...f } of RIFT) {
    const raw = await page(title);
    if (typeof check === 'string' ? !raw.includes(check) : !check.test(raw)) throw new Error(`${f.id}: ${String(check)} not found on ${title}; the value may have changed`);
    const fact: RiftFact = { ...f, wiki: `${WIKI}/${title}`, icon: RIFT_ICONS[f.name] };
    if (f.id in inGame) {
      if (!inGame[f.id]) throw new Error(`${f.id}: the game files no longer hold ${f.value}`);
      fact.gameFile = 'map11.bin.json';
    }
    rift.push(fact);
  }

  // every icon must load; a renamed file would show as a broken image
  const icons = [...new Set([...monsters, ...buffs, ...rift].map((x) => x.icon))];
  for (const url of icons) {
    if (!url) throw new Error('an entry has no icon');
    const res = await fetch(url, { method: 'HEAD', headers: UA });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
  }

  const data: MonsterData = {
    patch,
    fetchedAt: new Date().toISOString().slice(0, 10),
    sources: {
      communityDragon: {
        url: `${CDRAGON}/game/data/characters/`,
        fields: ['monster and minion stats, gold, experience, per-level growth', 'passive gold and death timers (map11)'],
        note: `Riot Games game files, patch ${version}. Not endorsed by Riot Games.`,
      },
      leagueWiki: {
        url: `${WIKI}/Summoner%27s_Rift`,
        fields: ['every monster number checked against its infobox', 'first spawn time, starting level', 'buff numbers (buff data templates)', 'turret, inhibitor, Nexus, gold and timer numbers'],
        license: 'CC BY-SA 3.0',
      },
    },
    monsters,
    buffs,
    rift,
  };
  await writeFile(new URL('../src/data/monsters.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
  console.log(`${monsters.length} monsters, ${buffs.length} buffs, ${rift.length} rift numbers (patch ${patch})`);
  for (const line of report) console.log(`  kept out of questions: ${line}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
