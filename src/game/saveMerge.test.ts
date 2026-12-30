import { describe, expect, it, vi } from 'vitest';
import sql from '../../supabase/accounts.sql?raw';
import { applyMerged, localSaves, nextRename } from '../online/account';
import { isSynced, mergeSaves, sameSaves } from './saveMerge';
import { loadCosmetics, saveCosmetics } from './storage';

const J = JSON.stringify;
const daily = (day: string, n: number, started = n) => J({ day, answers: Array.from({ length: n }, () => ({ kind: 'value', value: 1 })), started });
const stats = (o: Record<string, unknown>) => J({ lastDay: null, streak: 0, bestStreak: 0, played: 0, bestAltitude: 0, endlessBest: 0, endlessBestTime: 0, ...o });

describe('merging two devices of a profile', () => {
  it('syncs progress only, never device settings or the player', () => {
    expect(['leghajo:daily:2026-12-19', 'leghajo:archive:2026-12-10', 'leghajo:history', 'leghajo:stats', 'leghajo:sent', 'leghajo:cosmetics'].every(isSynced)).toBe(true);
    expect(['leghajo:player', 'leghajo:name', 'leghajo:howto', 'leghajo:account', 'other'].some(isSynced)).toBe(false);
  });

  it('keeps the day that went further on either device', () => {
    const m = mergeSaves(
      { 'leghajo:daily:2026-12-19': daily('2026-12-19', 7), 'leghajo:daily:2026-12-18': daily('2026-12-18', 2) },
      { 'leghajo:daily:2026-12-19': daily('2026-12-19', 3), 'leghajo:daily:2026-12-18': daily('2026-12-18', 7), 'leghajo:daily:2026-12-17': daily('2026-12-17', 7) },
    );
    expect(JSON.parse(m['leghajo:daily:2026-12-19']).answers).toHaveLength(7);
    expect(JSON.parse(m['leghajo:daily:2026-12-18']).answers).toHaveLength(7);
    expect(m['leghajo:daily:2026-12-17']).toBeDefined();
    // the same number of answers: the later round started wins (a reload mid-round)
    const r = mergeSaves({ 'leghajo:daily:2026-12-19': daily('2026-12-19', 3, 3) }, { 'leghajo:daily:2026-12-19': daily('2026-12-19', 3, 4) });
    expect(JSON.parse(r['leghajo:daily:2026-12-19']).started).toBe(4);
  });

  it('joins the days of both into one history, streak and stats', () => {
    // PC flew the 16th and 18th, the phone the 17th and 19th: a 4-day streak together
    const pc = {
      'leghajo:history': J({ '2026-12-16': { altitude: 900, bands: [] }, '2026-12-18': { altitude: 2400, bands: [] } }),
      'leghajo:stats': stats({ lastDay: '2026-12-18', streak: 1, bestStreak: 1, played: 2, bestAltitude: 2400, endlessBest: 3000, endlessBestTime: 70 }),
    };
    const phone = {
      'leghajo:history': J({ '2026-12-17': { altitude: 1200, bands: [] }, '2026-12-19': { altitude: 800, bands: [] } }),
      'leghajo:stats': stats({ lastDay: '2026-12-19', streak: 1, bestStreak: 1, played: 2, bestAltitude: 1200, endlessBest: 4000, endlessBestTime: 60 }),
    };
    const m = mergeSaves(pc, phone);
    expect(Object.keys(JSON.parse(m['leghajo:history'])).sort()).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']);
    expect(JSON.parse(m['leghajo:stats'])).toEqual({ lastDay: '2026-12-19', streak: 4, bestStreak: 4, played: 4, bestAltitude: 2400, endlessBest: 4000, endlessBestTime: 70 });
    // and the other way round gives the same
    expect(JSON.parse(mergeSaves(phone, pc)['leghajo:stats'])).toEqual(JSON.parse(m['leghajo:stats']));
  });

  it('merging twice changes nothing more', () => {
    const a = { 'leghajo:history': J({ '2026-12-18': { altitude: 1, bands: [] } }), 'leghajo:stats': stats({ lastDay: '2026-12-18', streak: 1, played: 1 }), 'leghajo:sent': J(['2026-12-18']) };
    const b = { 'leghajo:history': J({ '2026-12-19': { altitude: 2, bands: [] } }), 'leghajo:stats': stats({ lastDay: '2026-12-19', streak: 1, played: 1 }), 'leghajo:sent': J(['2026-12-19']) };
    const once = mergeSaves(a, b);
    expect(sameSaves(mergeSaves(once, once), once)).toBe(true);
    expect(sameSaves(mergeSaves(once, b), once)).toBe(true);
    expect(JSON.parse(once['leghajo:sent'])).toEqual(['2026-12-18', '2026-12-19']);
  });

  it('keeps this device\'s ship decorations, else takes the profile\'s', () => {
    expect(mergeSaves({ 'leghajo:cosmetics': '{"flag":true}' }, { 'leghajo:cosmetics': '{}' })['leghajo:cosmetics']).toBe('{"flag":true}');
    expect(mergeSaves({}, { 'leghajo:cosmetics': '{"smoke":true}' })['leghajo:cosmetics']).toBe('{"smoke":true}');
  });

  it('the ship design picked last wins on both devices', () => {
    const k = 'leghajo:cosmetics';
    const old = { [k]: J({ design: 'chemtech', at: 100 }) };
    const newer = { [k]: J({ design: 'hextech', at: 200 }) };
    const untimed = { [k]: J({ design: 'shimmer' }) };
    expect(mergeSaves(old, newer)[k]).toBe(newer[k]);
    expect(mergeSaves(newer, old)[k]).toBe(newer[k]);
    expect(mergeSaves(untimed, old)[k]).toBe(old[k]);
    expect(mergeSaves(old, untimed)[k]).toBe(old[k]);
    // back to the wooden ship is a choice too
    const wooden = { [k]: J({ design: '', at: 300 }) };
    expect(mergeSaves(newer, wooden)[k]).toBe(wooden[k]);
  });

  it('stamps a choice later than the one it replaces, even with a slow clock', () => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) });
    try {
      saveCosmetics({ design: 'chemtech' }, 1000);
      expect(loadCosmetics()).toEqual({ design: 'chemtech', at: 1000 });
      saveCosmetics({ ...loadCosmetics(), design: 'hextech' }, 500);
      expect(loadCosmetics()).toEqual({ design: 'hextech', at: 1001 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reads and writes a device\'s progress only', () => {
    const m = new Map([['leghajo:stats', '{}'], ['leghajo:player', 'p'], ['x', 'y']]);
    const store = {
      get length() {
        return m.size;
      },
      key: (i: number) => [...m.keys()][i] ?? null,
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
    };
    expect(localSaves(store)).toEqual({ 'leghajo:stats': '{}' });
    expect(applyMerged(store, { 'leghajo:stats': '{}' })).toBe(false);
    expect(applyMerged(store, { 'leghajo:history': '{}' })).toBe(true);
  });
});

describe('profiles', () => {
  it('a name changes once a week', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    expect(nextRename({ username: 'a', renamedAt: null }, now)).toBeNull();
    expect(nextRename({ username: 'a', renamedAt: '2026-12-10T12:00:00Z' }, now)).toBeNull();
    expect(nextRename({ username: 'a', renamedAt: '2026-12-15T12:00:00Z' }, now)?.toISOString()).toBe('2026-12-22T12:00:00.000Z');
  });

  it('accounts.sql hashes passwords, locks after 5 tries and keeps tables closed', () => {
    expect(sql).toMatch(/crypt\(p_password, gen_salt\('bf', 8\)\)/);
    expect(sql).not.toMatch(/pass_hash = p_password/);
    expect(sql).toMatch(/a\.failed \+ 1 >= 5[\s\S]*interval '15 minutes'/);
    expect(sql).toMatch(/revoke all on public\.accounts, public\.player_saves from anon, authenticated/);
    expect(sql).toMatch(/interval '7 days'/);
    expect(sql).not.toMatch(/create policy/);
    // only profiles on the board and in groups
    expect(sql).toMatch(/join accounts a on a\.player = b\.player/);
    expect(sql).toMatch(/before insert on public\.group_members/);
  });
});
