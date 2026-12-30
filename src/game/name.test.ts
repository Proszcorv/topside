import { describe, expect, it } from 'vitest';
import { homeUrl } from './name';

describe('the address in shared links', () => {
  it('is the page itself, or the new address on the old GitHub Pages one', () => {
    expect(homeUrl({ origin: 'https://playtopside.pages.dev', hostname: 'playtopside.pages.dev', pathname: '/' })).toBe('https://playtopside.pages.dev/');
    expect(homeUrl({ origin: 'https://proszcorv.github.io', hostname: 'proszcorv.github.io', pathname: '/topside/play.html' })).toBe('https://playtopside.pages.dev/');
  });
});
