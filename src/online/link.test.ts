import { describe, expect, it } from 'vitest';
import sql from '../../supabase/link.sql?raw';
import { applySaves, collectSaves, deviceLink, hasProgress, linkFromSearch } from './link';

/** A Storage in memory. */
function store(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe('device link', () => {
  it('hands over every save but the player id, and nothing of other sites', () => {
    const s = store({ 'leghajo:player': 'p1', 'leghajo:stats': '{"played":3}', 'leghajo:daily:2026-12-18': '{}', other: 'x' });
    expect(collectSaves(s)).toEqual({ 'leghajo:stats': '{"played":3}', 'leghajo:daily:2026-12-18': '{}' });
  });

  it('replaces this device\'s saves and takes the player id', () => {
    const s = store({ 'leghajo:player': 'phone', 'leghajo:daily:2026-12-19': '{"a":1}', 'leghajo:name': 'Old', other: 'kept' });
    applySaves(s, 'pc', { 'leghajo:stats': '{"played":5}', 'leghajo:player': 'evil', 'not-ours': 'no', 'leghajo:bad': 3 });
    expect(collectSaves(s)).toEqual({ 'leghajo:stats': '{"played":5}' });
    expect(s.getItem('leghajo:player')).toBe('pc');
    expect(s.getItem('other')).toBe('kept');
    expect(s.getItem('not-ours')).toBeNull();
  });

  it('knows whether this device has flown a daily', () => {
    expect(hasProgress(store({ 'leghajo:howto': 'true' }))).toBe(false);
    expect(hasProgress(store({ 'leghajo:daily:2026-12-19': '{}' }))).toBe(true);
  });

  it('reads and makes ?link=CODE addresses', () => {
    expect(linkFromSearch('?link=k7qm-2x')).toBe('K7QM2X');
    expect(linkFromSearch('?link=nope')).toBeNull();
    expect(linkFromSearch('?group=K7QM2X')).toBeNull();
    expect(deviceLink('K7QM2X', 'https://x.dev/')).toBe('https://x.dev/?link=K7QM2X');
  });

  it('link.sql keeps codes single use, short lived and the table closed', () => {
    expect(sql).toMatch(/delete from device_links d\s+where d\.code = c and d\.created_at >= now\(\) - interval '10 minutes'\s+returning/);
    expect(sql).toMatch(/revoke all on public\.device_links from anon, authenticated/);
    expect(sql).toMatch(/length\(p_save::text\) > 524288/);
    expect(sql).not.toMatch(/create policy/);
  });
});
