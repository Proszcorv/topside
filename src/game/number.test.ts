import { describe, expect, it } from 'vitest';
import { parseNumber } from './number';

describe('parseNumber', () => {
  it('reads thousands groups and units', () => {
    for (const s of ['3500', '3 500', '3.500', '3,500', '3500 gold']) expect(parseNumber(s), s).toBe(3500);
    expect(parseNumber('1,234,567')).toBe(1234567);
  });

  it('reads decimals with a dot or a comma', () => {
    expect(parseNumber('20.4')).toBe(20.4);
    expect(parseNumber('20,4')).toBe(20.4);
    expect(parseNumber('2.25')).toBe(2.25);
    expect(parseNumber('.5')).toBe(0.5);
  });

  it('has nothing to read without digits', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('gold')).toBeNull();
    expect(parseNumber('.')).toBeNull();
  });

  it('ignores a trailing separator', () => {
    expect(parseNumber('20.')).toBe(20);
  });
});
