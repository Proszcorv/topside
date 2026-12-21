/**
 * Build-time snapshot of the summoner spells of Summoner's Rift and ARAM.
 * Run with `npm run fetch-summoners`; writes src/data/summoners.json, which is
 * committed. The game never calls these sources at run time.
 *
 * Two sources:
 * - League of Legends Wiki (CC BY-SA 3.0), Module:SpellData/data: cooldown,
 *   unlock level, range, the full effect text and every number in it.
 * - Riot Data Dragon (patch of src/data/meta.json): the same cooldown, range
 *   and unlock level, the modes, the tooltip and the icon.
 * Where the two disagree, the value stays in the data (and on the db page)
 * with both numbers noted. Data Dragon's effect numbers are mostly zeros, so
 * every other number comes from the wiki: each one must still appear in the
 * spell's wiki entry, or the script stops.
 */
import { readFile, writeFile } from 'node:fs/promises';
import type { SpellFact, SpellStat, SummonerData, SummonerSpell } from '../src/data/types.ts';

const UA = { 'User-Agent': 'topside-data-snapshot/0.1 (hobby project, build-time only)' };
const WIKI = 'https://wiki.leagueoflegends.com/en-us';
const MODULE = 'Module:SpellData/data';

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

/** The spells, by wiki name, with their Data Dragon id. */
const SPELLS: { name: string; ddragon: string; upgrades?: string[] }[] = [
  { name: 'Barrier', ddragon: 'SummonerBarrier' },
  { name: 'Cleanse', ddragon: 'SummonerBoost' },
  { name: 'Exhaust', ddragon: 'SummonerExhaust' },
  { name: 'Flash', ddragon: 'SummonerFlash' },
  { name: 'Ghost', ddragon: 'SummonerHaste' },
  { name: 'Heal', ddragon: 'SummonerHeal' },
  { name: 'Ignite', ddragon: 'SummonerDot' },
  { name: 'Smite', ddragon: 'SummonerSmite', upgrades: ['Unleashed Smite', 'Primal Smite'] },
  { name: 'Teleport', ddragon: 'SummonerTeleport', upgrades: ['Unleashed Teleport'] },
  { name: 'Clarity', ddragon: 'SummonerMana' },
  { name: 'Mark', ddragon: 'SummonerSnowball' },
];

/**
 * Numbers from the wiki's effect texts. `check` must appear in the wiki entry
 * of `name` (the spell, or its upgrade) for the number to be trusted.
 */
interface FactConfig extends Omit<SpellFact, 'wiki' | 'name'> {
  name?: string;
  check: string;
}

const IGNITE_TICK = 'Too fine a number to guess.';
const FLASH_RANGE = 'Sources disagree: 400 on the wiki, 425 in Data Dragon.';

const FACTS: FactConfig[] = [
  { id: 'barrier-shield-1', spell: 'Barrier', label: 'Shield at level 1', kind: 'amount', value: 100, ask: "How much damage does Barrier's shield absorb at level 1?", check: '{{pplevel|100 to 460}}' },
  { id: 'barrier-shield-18', spell: 'Barrier', label: 'Shield at level 18', kind: 'amount', value: 460, ask: "How much damage does Barrier's shield absorb at level 18?", check: '{{pplevel|100 to 460}}' },
  { id: 'barrier-duration', spell: 'Barrier', label: 'Shield duration', kind: 'seconds', value: 2.5, ask: "How many seconds does Barrier's shield last?", excluded: 'Not a whole number; answers are typed as whole numbers.', check: 'for {{fd|2.5}} seconds' },

  { id: 'cleanse-tenacity', spell: 'Cleanse', label: 'Tenacity', kind: 'percent', value: 75, ask: 'How much % tenacity does Cleanse give?', check: 'grants you 75% {{tip|tenacity}} for 3 seconds' },
  { id: 'cleanse-duration', spell: 'Cleanse', label: 'Tenacity duration', kind: 'seconds', value: 3, ask: "How many seconds does Cleanse's tenacity last?", check: 'grants you 75% {{tip|tenacity}} for 3 seconds' },

  { id: 'exhaust-duration', spell: 'Exhaust', label: 'Duration', kind: 'seconds', value: 3, ask: 'How many seconds does Exhaust last?', check: 'for 3 seconds, {{tip|slow|slowing}} them by 40%' },
  { id: 'exhaust-slow', spell: 'Exhaust', label: 'Slow', kind: 'percent', value: 40, ask: 'How much % does Exhaust slow its target?', check: '{{tip|slow|slowing}} them by 40%' },
  { id: 'exhaust-damage', spell: 'Exhaust', label: 'Damage reduction', kind: 'percent', value: 35, ask: "By how much % does Exhaust reduce its target's damage?", check: 'their damage dealt by 35%' },

  { id: 'flash-distance', spell: 'Flash', label: 'Blink distance', kind: 'range', value: 400, ask: 'How far does Flash blink (in units)?', excluded: FLASH_RANGE, check: '= "400 ([[Quick cast]])"' },

  { id: 'ghost-ms-1', spell: 'Ghost', label: 'Bonus move speed at level 1', kind: 'percent', value: 24, ask: 'How much % bonus move speed does Ghost give at level 1?', check: '{{pplevel|key=%|24 to 48}}' },
  { id: 'ghost-ms-18', spell: 'Ghost', label: 'Bonus move speed at level 18', kind: 'percent', value: 48, ask: 'How much % bonus move speed does Ghost give at level 18?', check: '{{pplevel|key=%|24 to 48}}' },
  { id: 'ghost-duration', spell: 'Ghost', label: 'Duration', kind: 'seconds', value: 10, ask: 'How many seconds does Ghost last?', check: 'movement speed}}}} for 10 seconds' },

  { id: 'heal-1', spell: 'Heal', label: 'Heal at level 1', kind: 'amount', value: 80, ask: 'How much health does Heal restore at level 1?', check: '{{pplevel|80 to 318|color=heal}}' },
  { id: 'heal-18', spell: 'Heal', label: 'Heal at level 18', kind: 'amount', value: 318, ask: 'How much health does Heal restore at level 18?', check: '{{pplevel|80 to 318|color=heal}}' },
  { id: 'heal-ms', spell: 'Heal', label: 'Bonus move speed', kind: 'percent', value: 30, ask: 'How much % bonus move speed does Heal give?', check: "30% '''bonus total''' movement speed}}}} for 1 second" },
  { id: 'heal-ms-duration', spell: 'Heal', label: 'Move speed duration', kind: 'seconds', value: 1, ask: "How many seconds does Heal's move speed last?", check: "30% '''bonus total''' movement speed}}}} for 1 second" },
  { id: 'heal-again', spell: 'Heal', label: 'Less healing on a second Heal (within 35 s)', kind: 'percent', value: 50, ask: 'How much % less does a second Heal restore on a champion healed shortly before?', check: "within 35 seconds cause subsequent '''Heal''' casts on them to restore 50% less health" },
  { id: 'heal-again-window', spell: 'Heal', label: 'Window of the reduced second Heal', kind: 'seconds', value: 35, ask: 'Within how many seconds does a second Heal on the same champion restore less?', check: "within 35 seconds cause subsequent '''Heal''' casts" },

  { id: 'ignite-1', spell: 'Ignite', label: 'Total true damage at level 1', kind: 'amount', value: 70, ask: 'How much total true damage does Ignite deal at level 1?', check: '{{pplevel|70; then +20*x for 4;then +25*x|' },
  // 70, +20 a level up to level 5, then +25 a level: 70 + 4×20 + 13×25
  { id: 'ignite-18', spell: 'Ignite', label: 'Total true damage at level 18', kind: 'amount', value: 475, ask: 'How much total true damage does Ignite deal at level 18?', check: 'formula=70 base, then +20 per level until level 5, then +25 per level.' },
  { id: 'ignite-duration', spell: 'Ignite', label: 'Burn duration (and Grievous Wounds)', kind: 'seconds', value: 5, ask: 'How many seconds does Ignite burn its target?', check: 'on fire for 5 seconds' },
  { id: 'ignite-tick', spell: 'Ignite', label: 'Time between damage ticks', kind: 'seconds', value: 1.056, ask: 'How many seconds pass between two damage ticks of Ignite?', excluded: IGNITE_TICK, check: 'every {{fd|1.056}} seconds' },

  { id: 'smite-damage', spell: 'Smite', label: 'True damage to monsters and minions', kind: 'amount', value: 600, ask: 'How much true damage does Smite deal to a monster?', check: '{{as|600 true damage}}' },
  { id: 'smite-pets', spell: 'Smite', label: 'True damage to pets', kind: 'amount', value: 40, ask: "How much true damage does Smite deal to a champion's pet?", check: 'deals {{as|40 true damage}} instead' },
  { id: 'smite-treats', spell: 'Smite', label: 'Treats until Unleashed Smite', kind: 'amount', value: 15, ask: 'How many treats must a jungle pet eat until Smite becomes Unleashed Smite?', check: 'once a jungle pet is fed 15 treats' },
  { id: 'smite-recharge', spell: 'Smite', label: 'Seconds until a charge comes back', kind: 'cooldown', value: 90, ask: 'How many seconds does it take for a Smite charge to come back?', check: '["recharge"]    = "90"' },
  { id: 'unleashed-smite-damage', spell: 'Smite', name: 'Unleashed Smite', label: 'True damage to monsters and minions', kind: 'amount', value: 1000, ask: 'How much true damage does Unleashed Smite deal to a monster?', check: '{{as|1000 true damage}}' },
  { id: 'unleashed-smite-treats', spell: 'Smite', name: 'Unleashed Smite', label: 'Treats until Primal Smite', kind: 'amount', value: 35, ask: 'After how many treats does a jungle pet turn Unleashed Smite into Primal Smite?', check: 'once a jungle pet is fed 35 treats' },
  { id: 'unleashed-smite-slow', spell: 'Smite', name: 'Unleashed Smite', label: 'Slow on champions', kind: 'percent', value: 20, ask: 'How much % does Unleashed Smite slow a champion?', check: 'the target by 20% for 2 seconds' },
  { id: 'primal-smite-damage', spell: 'Smite', name: 'Primal Smite', label: 'True damage to monsters and minions', kind: 'amount', value: 1400, ask: 'How much true damage does Primal Smite deal to a monster?', check: '{{as|1400 true damage}}' },

  { id: 'teleport-channel', spell: 'Teleport', label: 'Channel time', kind: 'seconds', value: 3, ask: 'How many seconds does Teleport channel?', check: 'channeling}} for 3 seconds' },
  { id: 'teleport-unleash', spell: 'Teleport', label: 'Becomes Unleashed Teleport at minute', kind: 'amount', value: 10, ask: 'At what minute of the game does Teleport become Unleashed Teleport?', check: 'Upgrades to {{si|Unleashed Teleport|link=*none*}} at 10:00.' },
  { id: 'unleashed-tp-cd-1', spell: 'Teleport', name: 'Unleashed Teleport', label: 'Cooldown at level 1', kind: 'cooldown', value: 330, ask: "What is Unleashed Teleport's cooldown at level 1 (in seconds)?", check: '{{pp|330 to 240 for 10|' },
  { id: 'unleashed-tp-cd-10', spell: 'Teleport', name: 'Unleashed Teleport', label: 'Cooldown from level 10', kind: 'cooldown', value: 240, ask: "What is Unleashed Teleport's cooldown from level 10 on (in seconds)?", check: '{{pp|330 to 240 for 10|' },
  { id: 'unleashed-tp-ms', spell: 'Teleport', name: 'Unleashed Teleport', label: 'Bonus move speed on arrival', kind: 'percent', value: 50, ask: 'How much % bonus move speed does Unleashed Teleport give on arrival?', check: "50% '''bonus total''' movement speed}}}} for 3 seconds" },
  { id: 'unleashed-tp-ms-duration', spell: 'Teleport', name: 'Unleashed Teleport', label: 'Move speed duration on arrival', kind: 'seconds', value: 3, ask: "How many seconds does Unleashed Teleport's move speed last after arrival?", check: "50% '''bonus total''' movement speed}}}} for 3 seconds" },

  { id: 'clarity-self', spell: 'Clarity', label: 'Mana restored to you (% of maximum)', kind: 'percent', value: 50, ask: 'How much % of your maximum mana does Clarity restore?', check: "50% '''maximum''' mana" },
  { id: 'clarity-ally', spell: 'Clarity', label: 'Mana restored to allies (% of maximum)', kind: 'percent', value: 25, ask: "How much % of an ally's maximum mana does Clarity restore?", check: "25% of target's '''maximum''' mana" },

  { id: 'mark-damage-1', spell: 'Mark', label: 'True damage at level 1', kind: 'amount', value: 15, ask: 'How much true damage does Mark deal at level 1?', check: '{{pp|15 to 100}}' },
  { id: 'mark-damage-18', spell: 'Mark', label: 'True damage at level 18', kind: 'amount', value: 100, ask: 'How much true damage does Mark deal at level 18?', check: '{{pp|15 to 100}}' },
  { id: 'mark-reveal', spell: 'Mark', label: 'Reveal (and Dash window) duration', kind: 'seconds', value: 3, ask: 'How many seconds does Mark reveal the enemy it hits?', check: 'revealing}} them for 3 seconds' },
];

/** Cooldown questions whose plain wording would be wrong. */
const COOLDOWN_ASK: Record<string, string> = {
  Smite: 'How many seconds must you wait between two Smite casts?',
};

// ------------------------------------------------------------ wiki module

/** The raw Lua table of one entry of Module:SpellData/data. */
function entry(module: string, name: string): string {
  const start = new RegExp(`\\n(?:    |\\t)\\["${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\] = \\{`).exec(module);
  if (!start) throw new Error(`no wiki entry "${name}"`);
  const rest = module.slice(start.index + start[0].length);
  const next = /\n(?:    |\t)\["[^"]+"\] = \{/.exec(rest);
  return rest.slice(0, next ? next.index : undefined);
}

function field(block: string, key: string): string | undefined {
  return new RegExp(`\\["${key}"\\]\\s*=\\s*"([^"]*)"`).exec(block)?.[1];
}

function onMap(block: string, map: string): boolean {
  return new RegExp(`\\["${map}"\\]\\s*=\\s*true`).test(block);
}

/** Wiki markup to plain text, for the db page. */
function plain(s: string): string {
  let out = s;
  // innermost templates first, until none are left
  for (let i = 0; i < 20 && out.includes('{{'); i++) {
    out = out.replace(/\{\{([^{}]*)\}\}/g, (_, body: string) => {
      const [name, ...args] = body.split('|').map((a) => a.trim());
      const pos = args.filter((a) => !/^[a-z0-9]+\s*=/.test(a));
      const named = Object.fromEntries(args.filter((a) => /^[a-z0-9]+\s*=/.test(a)).map((a) => a.split(/\s*=\s*/) as [string, string]));
      switch (name.toLowerCase()) {
        case 'pp': case 'pplevel': {
          if (named.formula) return `[${named.formula.replace(/\.$/, '')}]`;
          const r = (pos[0] ?? '').replace(/ to /, '–').replace(/ for \d+$/, '');
          return `${r}${named.key ?? ''} (by level)`;
        }
        case 'tip': case 'sti': return named.icononly ? '' : pos[pos.length - 1] ?? '';
        case 'sbc': return pos[0] ?? '';
        case 'ccib': return pos[1] ?? '';
        default: return pos[0] ?? '';
      }
    });
  }
  return out
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The range field as a number; null for "Self" and "Global". */
function rangeOf(raw: string): { range: number | null; rangeText: string } {
  const text = plain(raw);
  const nums = [...text.matchAll(/\d+/g)];
  return nums.length ? { range: Number(nums[nums.length - 1][0]), rangeText: text } : { range: null, rangeText: text };
}

// ------------------------------------------------------------ main

interface DSpell { id: string; name: string; description: string; cooldown: number[]; range: number[]; summonerLevel: number; modes: string[]; image: { full: string } }

async function main(): Promise<void> {
  const patch = (JSON.parse(await readFile(new URL('../src/data/meta.json', import.meta.url), 'utf8')) as { patch: string }).patch;
  const [module, dd] = await Promise.all([
    get(`${WIKI}/${MODULE}?action=raw`),
    get(`https://ddragon.leagueoflegends.com/cdn/${patch}/data/en_US/summoner.json`).then((t) => JSON.parse(t).data as Record<string, DSpell>),
  ]);

  const spells: SummonerSpell[] = [];
  const report: string[] = [];
  for (const s of SPELLS) {
    const block = entry(module, s.name);
    const d = dd[s.ddragon];
    if (!d) throw new Error(`Data Dragon has no ${s.ddragon}`);
    if (d.name !== s.name) throw new Error(`${s.ddragon} is "${d.name}" in Data Dragon, not ${s.name}`);
    if (/\["removed"\]\s*=\s*true/.test(block)) throw new Error(`${s.name} is marked removed on the wiki`);

    const modes: SummonerSpell['modes'] = [];
    if (onMap(block, 'sr')) modes.push('SR');
    if (onMap(block, 'ha')) modes.push('ARAM');
    if (onMap(block, 'sr') !== d.modes.includes('CLASSIC') || onMap(block, 'ha') !== d.modes.includes('ARAM')) {
      report.push(`${s.name}: modes differ (wiki ${modes.join('+')}, Data Dragon ${d.modes.filter((m) => m === 'CLASSIC' || m === 'ARAM').join('+')})`);
    }
    if (!modes.length) throw new Error(`${s.name} is on neither Summoner's Rift nor ARAM`);

    const cooldown = Number(field(block, 'cooldown'));
    const level = Number(field(block, 'level'));
    const { range, rangeText } = rangeOf(field(block, 'range') ?? '');
    const excluded: Partial<Record<SpellStat, string>> = {};
    if (cooldown !== d.cooldown[0]) excluded.cooldown = `Sources disagree: ${cooldown} on the wiki, ${d.cooldown[0]} in Data Dragon.`;
    if (level !== d.summonerLevel) excluded.level = `Sources disagree: ${level} on the wiki, ${d.summonerLevel} in Data Dragon.`;
    // Data Dragon has a range for self and global spells too; it only counts for targeted ones
    if (range !== null && range !== d.range[0]) excluded.range = `Sources disagree: ${range} on the wiki, ${d.range[0]} in Data Dragon.`;
    for (const [k, v] of Object.entries(excluded)) report.push(`${s.name} ${k}: ${v}`);

    const effectOf = (b: string) => [field(b, 'effect'), field(b, 'effect2')].filter(Boolean).map((e) => plain(e!)).join(' ');
    const effect = effectOf(block);
    const spell: SummonerSpell = {
      id: s.ddragon,
      name: s.name,
      modes,
      cooldown,
      level,
      range,
      rangeText,
      description: d.description,
      effect,
      icon: `https://ddragon.leagueoflegends.com/cdn/${patch}/img/spell/${d.image.full}`,
      wiki: `${WIKI}/${encodeURIComponent(s.name)}`,
    };
    const charges = field(block, 'charges');
    const recharge = field(block, 'recharge');
    if (charges) spell.charges = Number(charges);
    if (recharge) spell.recharge = Number(recharge);
    if (s.upgrades) spell.upgrades = s.upgrades.map((u) => ({ name: u, effect: effectOf(entry(module, u)) }));
    if (Object.keys(excluded).length) spell.excluded = excluded;
    spells.push(spell);
  }

  const facts: SpellFact[] = [];
  // cooldown and range of every spell, from the checked spell values
  for (const s of spells) {
    const wiki = s.wiki;
    facts.push({
      id: `${s.name.toLowerCase()}-cooldown`, spell: s.name, name: s.name, label: s.name === 'Smite' ? 'Time between casts' : 'Cooldown', kind: 'cooldown', value: s.cooldown,
      ask: COOLDOWN_ASK[s.name] ?? `What is the cooldown of ${s.name} (in seconds)?`, wiki,
      ...(s.excluded?.cooldown ? { excluded: s.excluded.cooldown } : {}),
    });
    // Flash's range is its blink distance, a number of its own below
    if (s.range !== null && s.name !== 'Flash') {
      facts.push({
        id: `${s.name.toLowerCase()}-range`, spell: s.name, name: s.name, label: 'Cast range', kind: 'range', value: s.range,
        ask: `What is the cast range of ${s.name} (in units)?`, wiki,
        ...(s.excluded?.range ? { excluded: s.excluded.range } : {}),
      });
    }
  }
  for (const { check, ...f } of FACTS) {
    const name = f.name ?? f.spell;
    if (!entry(module, name).includes(check)) throw new Error(`${f.id}: "${check}" not found in the wiki entry of ${name}; the value may have changed`);
    if (!spells.some((s) => s.name === f.spell)) throw new Error(`${f.id}: no spell ${f.spell}`);
    facts.push({ ...f, name, wiki: `${WIKI}/${encodeURIComponent(f.spell)}` });
  }

  for (const s of spells) {
    const res = await fetch(s.icon, { method: 'HEAD', headers: UA });
    if (!res.ok) throw new Error(`${res.status} ${s.icon}`);
  }

  const data: SummonerData = {
    patch,
    fetchedAt: new Date().toISOString().slice(0, 10),
    sources: {
      leagueWiki: {
        url: `${WIKI}/${MODULE}`,
        fields: ['cooldown, unlock level, range, charges', 'effect text and every number in it'],
        license: 'CC BY-SA 3.0',
      },
      dataDragon: {
        url: `https://ddragon.leagueoflegends.com/cdn/${patch}/data/en_US/summoner.json`,
        fields: ['cooldown, range and unlock level (checked against the wiki)', 'modes, tooltip, icon'],
      },
    },
    spells,
    facts,
  };
  await writeFile(new URL('../src/data/summoners.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
  console.log(`${spells.length} summoner spells, ${facts.length} numbers (patch ${patch})`);
  for (const line of report) console.log(`  ${line}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
