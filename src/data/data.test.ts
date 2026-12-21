import { describe, expect, it } from 'vitest';
import { CLOSEST_TEMPLATES, valuesOf } from '../puzzles/templates';
import { buffs, champions, items, lore, meta, monsters, rift, skins, spellFacts, summoners } from './index';

describe('snapshot consistency', () => {
  it('has no removed skins without a skin number', () => {
    expect(skins.filter((s) => /-null$/.test(s.id) || !/-\d+$/.test(s.id)).map((s) => s.id)).toEqual([]);
  });

  it('counts the same skins in champions.json and skins.json', () => {
    const perChampion = new Map<string, number>();
    for (const s of skins) perChampion.set(s.champion, (perChampion.get(s.champion) ?? 0) + 1);
    const off = champions.filter((c) => c.skins !== (perChampion.get(c.id) ?? 0)).map((c) => `${c.name} ${c.skins} vs ${perChampion.get(c.id) ?? 0}`);
    expect(off).toEqual([]);
  });

  it('keeps Blue Essence skin prices out of RP', () => {
    for (const s of skins) {
      if (s.cost === null) expect(s.currency, s.name).toBeNull();
      else if (s.currency === 'RP') expect(s.cost, s.name).toBeLessThanOrEqual(3250);
    }
    expect(skins.find((s) => s.name === 'Urfwick')?.currency).toBe('BE');
  });

  it('has a resource for every champion, and mana only for Mana users', () => {
    for (const c of champions) {
      expect(c.resource, c.name).not.toBe('');
      if (c.resource !== 'Mana') expect(c.stats.mana, c.name).toBe(0);
    }
  });

  it('has no bracket ages: no age over 100 shared by three or more champions', () => {
    const byAge = new Map<number, string[]>();
    for (const [id, v] of Object.entries(lore.champions)) if (v.age !== undefined && v.age > 100) byAge.set(v.age, [...(byAge.get(v.age) ?? []), id]);
    expect([...byAge.values()].filter((ids) => ids.length >= 3)).toEqual([]);
  });
});

describe('skin snapshot', () => {
  it('has the skins of current champions, without defaults or chromas', () => {
    expect(skins.length).toBeGreaterThan(1500);
    const ids = new Set(champions.map((c) => c.id));
    expect(skins.every((s) => ids.has(s.champion))).toBe(true);
    expect(new Set(skins.map((s) => s.id)).size).toBe(skins.length);
    expect(skins.some((s) => s.name.startsWith('Original'))).toBe(false);
    expect(skins.every((s) => s.year >= 2009 && s.year <= new Date().getFullYear())).toBe(true);
  });
});

describe('champion snapshot', () => {
  it('has the whole roster with unique ids and names', () => {
    expect(champions.length).toBeGreaterThan(160);
    expect(new Set(champions.map((c) => c.id)).size).toBe(champions.length);
    expect(new Set(champions.map((c) => c.name)).size).toBe(champions.length);
  });

  it('has every hand-joined field filled', () => {
    for (const c of champions) {
      expect(c.releaseDate, c.name).toMatch(/^20[0-2]\d-\d\d-\d\d$/);
      expect(c.region, c.name).not.toBe('');
      expect(c.stats.attackRange, c.name).toBeGreaterThan(0);
      expect(c.stats.moveSpeed, c.name).toBeGreaterThan(250);
      expect(c.skins, c.name).toBeGreaterThanOrEqual(0);
    }
  });

  it('matches a few known values', () => {
    const caitlyn = champions.find((c) => c.name === 'Caitlyn');
    expect(caitlyn?.region).toBe('Piltover');
    expect(caitlyn?.stats.attackRange).toBe(650);
    expect(champions.find((c) => c.name === 'Jinx')?.region).toBe('Zaun');
  });
});

describe('item snapshot', () => {
  it('has unique names and positive prices', () => {
    expect(items.length).toBeGreaterThan(100);
    expect(new Set(items.map((i) => i.name)).size).toBe(items.length);
    for (const i of items) expect(i.gold, i.name).toBeGreaterThan(0);
  });

  it('has Summoner\'s Rift items, plus current ARAM and Arena items', () => {
    expect(items.find((i) => i.name === 'Infinity Edge')?.gold).toBe(3500);
    for (const i of items.filter((x) => x.mode === 'SR')) expect(i.id.length, i.name).toBeLessThanOrEqual(4);
    expect(items.find((i) => i.name === 'Sword of Blossoming Dawn')?.mode).not.toBe('SR');
    // removed items that Data Dragon still lists for ARAM stay out
    for (const old of ["Guardian's Horn", 'Deathfire Grasp', "Madred's Bloodrazor", 'Ohmwrecker'])
      expect(items.some((i) => i.name === old), old).toBe(false);
    const names = items.map((i) => i.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('records the patch and sources', () => {
    expect(meta.patch).toMatch(/^\d+\.\d+\.\d+$/);
    expect(meta.sources.leagueWiki.license).toBe('CC BY-SA 3.0');
  });
});

describe('monsters and buffs', () => {
  it('have unique ids and sensible first-spawn values', () => {
    expect(new Set(monsters.map((m) => m.id)).size).toBe(monsters.length);
    expect(monsters.length).toBeGreaterThanOrEqual(20);
    for (const m of monsters) {
      expect(m.gold, m.name).toBeGreaterThan(0);
      expect(m.hp, m.name).toBeGreaterThan(0);
      expect(m.level, m.name).toBeGreaterThanOrEqual(1);
      if (m.group === 'Epic monster') expect(m.level, m.name).toBeGreaterThan(1);
    }
    // spot checks against the patch 16.24 game files and wiki
    const by = (name: string) => monsters.find((m) => m.name === name)!;
    expect(by('Gromp')).toMatchObject({ gold: 80, hp: 2050, spawn: 67 });
    expect(by('Baron Nashor')).toMatchObject({ gold: 250, hp: 16300, level: 11, spawn: 1200 });
    expect(by('Infernal Drake')).toMatchObject({ gold: 75, xp: 160, level: 6 });
    expect(by('Siege Minion').gold).toBe(50);
  });

  it('keeps the Atakhan out (removed in patch 26.01)', () => {
    expect(monsters.some((m) => m.name.includes('Atakhan'))).toBe(false);
  });

  it('give every monster and buff question enough subjects', () => {
    for (const t of CLOSEST_TEMPLATES.filter((x) => x.category === 'Monsters' || x.category === 'Buffs')) {
      expect(valuesOf(t).length, t.id).toBeGreaterThanOrEqual(6);
    }
    expect(new Set(buffs.map((b) => b.id)).size).toBe(buffs.length);
    for (const b of buffs) expect(b.ask.endsWith('?'), b.id).toBe(true);
    expect(new Set(rift.map((f) => f.id)).size).toBe(rift.length);
    for (const f of rift) expect(f.ask.endsWith('?'), f.id).toBe(true);
    expect(rift.find((f) => f.id === 'plate-gold')?.value).toBe(120);
    expect(rift.filter((f) => f.gameFile).map((f) => f.id).sort()).toEqual(['death-timer-1', 'passive-gold']);
  });
});

describe('summoner spell snapshot', () => {
  it('has the Summoner\'s Rift spells, and every number belongs to one', () => {
    expect(summoners.filter((s) => s.modes.includes('SR')).map((s) => s.name).sort()).toEqual(
      ['Barrier', 'Cleanse', 'Exhaust', 'Flash', 'Ghost', 'Heal', 'Ignite', 'Smite', 'Teleport']);
    const names = new Set(summoners.map((s) => s.name));
    for (const f of spellFacts) expect(names.has(f.spell), f.id).toBe(true);
    expect(new Set(spellFacts.map((f) => f.id)).size).toBe(spellFacts.length);
    for (const f of spellFacts) expect(f.ask.endsWith('?'), f.id).toBe(true);
    // answers are typed as whole numbers
    for (const f of spellFacts) if (!f.excluded) expect(Number.isInteger(f.value), f.id).toBe(true);
    for (const t of CLOSEST_TEMPLATES.filter((x) => x.category === 'Summoner spells')) expect(valuesOf(t).length, t.id).toBeGreaterThanOrEqual(3);
    expect(spellFacts.find((f) => f.id === 'ignite-18')?.value).toBe(475);
  });
});
