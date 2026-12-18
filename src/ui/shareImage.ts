import { GAME_NAME, TAGLINE } from '../game/name';
import { rankFor } from '../game/rank';
import type { Band } from '../game/types';
import { H, MIN_W, SHIP_X, W } from '../render/world';

/** Size of the shared picture: the 320×180 stage at 4×. */
export const CARD_W = MIN_W * 4;
export const CARD_H = H * 4;

const FONT = 'ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace';
const INK = '#f3ead6';
const BRASS = '#d7a64a';
const BRASS_D = '#8a6420';
const PANEL = 'rgba(13, 15, 14, 0.84)';

/** Square colors, as on the end screen (style.css .sq). */
const SQ: Record<Band, string> = {
  perfect: '#ffffff', // drawn as a rainbow
  great: '#4aa3e8',
  good: '#f0c43c',
  ok: '#5fbf5f',
  bad: '#8a5a34',
  miss: '#1a1716',
};

const RAINBOW = ['#e8433c', '#f08a2c', '#f6dc46', '#5fbf5f', '#4aa3e8', '#9a5fd0'];

const num = new Intl.NumberFormat('en-US');

export interface ShareCard {
  day: number;
  altitude: number;
  bands: readonly Band[];
  streak: number;
  /** Where the game lives, shown at the bottom ("playtopside.pages.dev"). */
  site: string;
}

/**
 * The result as a picture: the live stage (the ship where the flight ended)
 * with a brass panel of the result beside it. Spoiler-free, like the text.
 */
export function drawShareCard(stage: HTMLCanvasElement, card: ShareCard): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = CARD_W;
  out.height = CARD_H;
  const g = out.getContext('2d');
  if (!g) return out;

  // the stage, 320 wide with the ship at 3/8 (left of the panel), in crisp
  // pixels; on a narrow stage the ship sits in the middle, so shift it left
  // over a stretched copy that fills the strip left bare on the right
  g.imageSmoothingEnabled = false;
  const sx = SHIP_X - MIN_W * 0.375;
  const fit = Math.max(0, Math.min(W - MIN_W, sx));
  g.drawImage(stage, fit, 0, MIN_W, H, 0, 0, CARD_W, CARD_H);
  if (sx !== fit) g.drawImage(stage, 0, 0, W, H, -sx * 4, 0, W * 4, CARD_H);

  // result panel on the right, clear of the ship
  const px = 720;
  const py = 56;
  const pw = CARD_W - px - 48;
  const ph = CARD_H - py * 2;
  g.fillStyle = PANEL;
  g.fillRect(px, py, pw, ph);
  g.lineWidth = 8;
  g.strokeStyle = BRASS;
  g.strokeRect(px + 4, py + 4, pw - 8, ph - 8);
  g.lineWidth = 3;
  g.strokeStyle = BRASS_D;
  g.strokeRect(px + 16, py + 16, pw - 32, ph - 32);

  const cx = px + 44;
  const text = (s: string, y: number, size: number, color: string, bold = false) => {
    g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    g.fillStyle = color;
    g.fillText(s, cx, y, pw - 88);
  };
  g.textBaseline = 'alphabetic';
  text(`${GAME_NAME.toUpperCase()} #${card.day}`, py + 84, 34, BRASS, true);
  text(`${num.format(card.altitude)} m`, py + 196, 88, INK, true);
  text(rankFor(card.altitude), py + 252, 34, BRASS, true);

  // the seven squares
  const size = 50;
  const gap = Math.min(14, (pw - 88 - size * card.bands.length) / Math.max(1, card.bands.length - 1));
  card.bands.forEach((b, i) => {
    const x = cx + i * (size + gap);
    const y = py + 300;
    g.fillStyle = '#000';
    g.fillRect(x - 3, y - 3, size + 6, size + 6);
    if (b === 'perfect') {
      // rainbow stripes, like the BULLSEYE popup, and a white glow
      g.fillStyle = '#fff6c8';
      g.fillRect(x - 7, y - 7, size + 14, size + 14);
      g.fillStyle = '#000';
      g.fillRect(x - 3, y - 3, size + 6, size + 6);
      RAINBOW.forEach((c, k) => {
        g.fillStyle = c;
        const top = Math.round((k * size) / RAINBOW.length);
        g.fillRect(x, y + top, size, Math.round(((k + 1) * size) / RAINBOW.length) - top);
      });
    } else {
      g.fillStyle = SQ[b];
      g.fillRect(x, y, size, size);
    }
    if (b === 'miss') {
      g.strokeStyle = '#555';
      g.lineWidth = 3;
      g.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);
    }
  });

  if (card.streak > 1) text(`Streak: ${card.streak} days`, py + 420, 30, INK);
  text(card.site, py + ph - 76, 28, INK, true);
  text(TAGLINE, py + ph - 40, 22, BRASS);
  return out;
}

/** The card as a PNG blob. */
export function cardBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
