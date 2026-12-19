import sheetUrl from '../data/icons.png';
import sheet from '../data/icons.json';
import { el } from './dom';

/**
 * Small icons beside the autocomplete suggestions, cut from one sprite
 * (built by scripts/fetch-icons.ts). The sprite is a CSS background, so the
 * browser fetches it only when the first suggestion list shows.
 */
export type IconPool = 'champion' | 'item' | 'monster';

const index: Record<string, number> = sheet.index;

/** The icon of a champion, item or monster, or null if the sprite has none. */
export function iconEl(pool: IconPool, id: string): HTMLElement | null {
  const n = index[`${pool}:${id}`];
  if (n === undefined) return null;
  const col = n % sheet.cols;
  const row = Math.floor(n / sheet.cols);
  const i = el('i', 'sg-icon');
  i.setAttribute('aria-hidden', 'true');
  i.style.backgroundImage = `url(${sheetUrl})`;
  i.style.backgroundSize = `${sheet.cols * 100}% ${sheet.rows * 100}%`;
  i.style.backgroundPosition = `${(col / (sheet.cols - 1)) * 100}% ${(row / Math.max(1, sheet.rows - 1)) * 100}%`;
  return i;
}
