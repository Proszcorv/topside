import championsJson from './champions.json';
import itemsJson from './items.json';
import loreJson from './lore.json';
import metaJson from './meta.json';
import monstersJson from './monsters.json';
import skinsJson from './skins.json';
import summonersJson from './summoners.json';
import type { Champion, Item, Lore, MonsterData, Skin, SummonerData } from './types';

export type { Buff, Champion, Item, Lore, Monster, MonsterStat, RiftFact, Skin, SpellFact, SpellStat, SummonerSpell } from './types';

export const champions: readonly Champion[] = championsJson as Champion[];
export const items: readonly Item[] = itemsJson as Item[];
export const skins: readonly Skin[] = skinsJson as Skin[];
export const lore: Lore = loreJson as Lore;
export const meta = metaJson;

const monsterData = monstersJson as MonsterData;
export const monsters = monsterData.monsters;
export const buffs = monsterData.buffs;
export const rift = monsterData.rift;
export const monsterMeta = { patch: monsterData.patch, fetchedAt: monsterData.fetchedAt, sources: monsterData.sources };

const summonerData = summonersJson as SummonerData;
export const summoners = summonerData.spells;
export const spellFacts = summonerData.facts;
export const summonerMeta = { patch: summonerData.patch, fetchedAt: summonerData.fetchedAt, sources: summonerData.sources };
