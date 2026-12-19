import { describe, expect, it } from 'vitest';
import spriteUrl from './icons.png?inline';
import { champions, items, monsters } from '.';
import sheet from './icons.json';

describe('autocomplete icons', () => {
  it('has an icon for every champion, item and monster', () => {
    const keys = new Set(Object.keys(sheet.index));
    for (const c of champions) expect(keys.has(`champion:${c.id}`), c.name).toBe(true);
    for (const i of items) expect(keys.has(`item:${i.id}`), i.name).toBe(true);
    for (const m of monsters) expect(keys.has(`monster:${m.id}`), m.name).toBe(true);
  });

  it('the sprite matches its index and stays small', () => {
    const bytes = Uint8Array.from(atob(spriteUrl.split(',')[1]), (c) => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(16)).toBe(sheet.cols * sheet.size); // IHDR width
    expect(view.getUint32(20)).toBe(sheet.rows * sheet.size); // IHDR height
    expect(Math.max(...Object.values(sheet.index))).toBeLessThan(sheet.cols * sheet.rows);
    expect(bytes.length).toBeLessThan(600 * 1024);
  });
});
