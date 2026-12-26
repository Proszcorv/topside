import { describe, expect, it } from 'vitest';
import { buildOf, staleReason, type PageState } from './fresh';

const page: PageState = { pageDay: '2026-12-27', nowDay: '2026-12-27', started: false, build: 'main-a.js', latest: 'main-a.js', tried: null };

describe('stale page check', () => {
  it('reads the build from the page', () => {
    expect(buildOf('<script type="module" crossorigin src="./assets/main-CsVSW1nr.js"></script>')).toBe('main-CsVSW1nr.js');
    expect(buildOf('src="https://x.dev/topside/assets/main-a_B-9.js"')).toBe('main-a_B-9.js');
    expect(buildOf('<script type="module" src="/src/main.ts"></script>')).toBeNull();
    expect(buildOf('<h1>502</h1>')).toBeNull();
  });

  it('leaves a current page alone, and one that cannot tell', () => {
    expect(staleReason(page)).toBeNull();
    expect(staleReason({ ...page, latest: null })).toBeNull();
    expect(staleReason({ ...page, build: null })).toBeNull();
  });

  it('reloads for a new day, started or not', () => {
    expect(staleReason({ ...page, nowDay: '2026-12-28' })).toBe('day');
    expect(staleReason({ ...page, nowDay: '2026-12-28', started: true })).toBe('day');
  });

  it('reloads once for a new build, never with the day started', () => {
    const old = { ...page, latest: 'main-b.js' };
    expect(staleReason(old)).toBe('build');
    expect(staleReason({ ...old, started: true })).toBeNull();
    expect(staleReason({ ...old, tried: 'main-b.js' })).toBeNull();
    expect(staleReason({ ...old, tried: 'main-a.js' })).toBe('build');
  });
});
