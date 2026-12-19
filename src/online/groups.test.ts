import { afterEach, describe, expect, it, vi } from 'vitest';
import sql from '../../supabase/groups.sql?raw';
import { CODE_PATTERN, codeFromSearch, groupLink, MAX_GROUPS, normalizeCode } from './groups';

describe('friend groups', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('reads codes typed or linked in any case, and rejects look-alikes', () => {
    expect(normalizeCode(' k7q-2ab ')).toBe('K7Q2AB');
    expect(normalizeCode('K7Q2A0')).toBeNull(); // 0 is not used
    expect(normalizeCode('K7Q2')).toBeNull();
    expect(codeFromSearch('?group=k7q2ab&x=1')).toBe('K7Q2AB');
    expect(codeFromSearch('?day=2026-12-14')).toBeNull();
    expect(groupLink('K7Q2AB', 'https://example.org/')).toBe('https://example.org/?group=K7Q2AB');
  });

  it('matches the server: functions, code format and limits', () => {
    for (const fn of ['my_groups', 'group_info', 'create_group', 'join_group', 'leave_group', 'group_day']) {
      expect(sql).toContain(`function public.${fn}(`);
    }
    expect(sql).toContain("'^[A-HJKMNP-Z2-9]{6}$'");
    expect(CODE_PATTERN.source).toBe('^[A-HJKMNP-Z2-9]{6}$');
    expect(sql).toContain(`>= ${MAX_GROUPS} then`);
    // one group of their own at a time, no daily allowance
    expect(sql).toMatch(/where g\.created_by = p_player\) then\s+raise exception 'You have a group of your own already/);
    expect(sql).not.toContain("interval '1 day'");
    // the server's alphabet makes only codes the pattern accepts
    const alphabet = /alphabet constant text := '([A-Z0-9]+)'/.exec(sql)![1];
    expect([...alphabet].every((c) => CODE_PATTERN.test(c.repeat(6)))).toBe(true);
    expect(alphabet).toHaveLength(31);
  });

  it('stay hidden until the group SQL is installed', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }), { status: 404 }));
    expect(await (await import('./groups')).groupsReady()).toBe(false);
    vi.resetModules();
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
    expect(await (await import('./groups')).groupsReady()).toBe(false);
    vi.resetModules();
    vi.stubGlobal('fetch', async () => new Response('[]', { status: 200 }));
    expect(await (await import('./groups')).groupsReady()).toBe(true);
  });
});
