// Despite its name, ship_left_px.png is the one facing right (bowsprit on the right).
import shipUrl from '../../assets/ship_left_px.png';
import type { RGB } from './color';
import { BRASS, CANVAS, OUTLINE, pixelateImage, recolorRGBA } from './pixelate';
import { SHIP_X, SHIP_Y } from './world';

/** 'pixel': quantized to the game palette (default). 'original': the source PNG, smoothly scaled. */
export type ShipStyle = 'pixel' | 'original';

/** Drawn body width in logical pixels (a third of the 240 px wide source). */
export const SHIP_W = 80;

/**
 * Balloon colorways, shadow to highlight, replacing the canvas colors.
 * 'copper' is the one players unlock; the others were drawn for comparison
 * (dev: ?balloon=crimson) and are kept for that.
 */
export const BALLOONS: Record<string, readonly RGB[]> = {
  copper: [[112, 62, 40], [150, 86, 52], [188, 116, 70], [218, 152, 98]],
  crimson: [[104, 40, 36], [142, 56, 46], [176, 78, 60], [206, 112, 88]],
  verdigris: [[58, 96, 84], [78, 128, 108], [110, 160, 132], [150, 190, 160]],
};
/** Gold trim: the brass fittings turn bright gold. */
const GOLD: readonly RGB[] = [[226, 170, 44], [255, 226, 120]];

/** What the ship wears (see game/cosmetics.ts). */
export interface ShipLook {
  flag: boolean;
  /** A BALLOONS key, or null for the plain canvas. */
  balloon: string | null;
  trim: boolean;
}

/** The player's airship. It only bobs up and down; it never tilts. */
export class Ship {
  style: ShipStyle = 'pixel';
  private readonly img = new Image();
  private base: HTMLCanvasElement | null = null;
  private pixel: HTMLCanvasElement | null = null;
  private look: ShipLook = { flag: false, balloon: null, trim: false };
  /** Top of the balloon in the pixel sprite, where the pennant's mast stands. */
  private mast = { x: 0, y: 0 };

  constructor() {
    this.img.onload = () => {
      this.base = pixelateImage(this.img, SHIP_W);
      this.mast = topOf(this.base);
      this.repaint();
    };
    this.img.src = shipUrl;
  }

  setStyle(style: ShipStyle): void {
    this.style = style;
  }

  setLook(look: ShipLook): void {
    this.look = look;
    this.repaint();
  }

  /** Rebuild the pixel sprite in the current colors. */
  private repaint(): void {
    if (!this.base) return;
    const swaps: [RGB, RGB][] = [];
    const balloon = this.look.balloon ? BALLOONS[this.look.balloon] : undefined;
    if (balloon) CANVAS.forEach((c, i) => swaps.push([c, balloon[i]]));
    if (this.look.trim) BRASS.forEach((c, i) => swaps.push([c, GOLD[i]]));
    if (!swaps.length) {
      this.pixel = this.base;
      return;
    }
    const { width, height } = this.base;
    const data = this.base.getContext('2d')!.getImageData(0, 0, width, height).data;
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    out.getContext('2d')!.putImageData(new ImageData(recolorRGBA(data, swaps), width, height), 0, 0);
    this.pixel = out;
  }

  /** Draws the ship; returns its screen box, or null while the sprite loads. */
  draw(ctx: CanvasRenderingContext2D, t: number, ox: number, oy: number): { x: number; y: number; w: number; h: number } | null {
    const src: CanvasImageSource | null = this.style === 'pixel' ? this.pixel : this.img.complete ? this.img : null;
    if (!src || !this.img.naturalWidth) return null;
    const w = this.style === 'pixel' ? this.pixel!.width : SHIP_W;
    const h = this.style === 'pixel' ? this.pixel!.height : Math.round((this.img.naturalHeight * SHIP_W) / this.img.naturalWidth);
    const x = Math.round(SHIP_X - w / 2 + ox);
    const y = Math.round(SHIP_Y - h / 2 + Math.sin(t * 3) * 2 + oy);
    ctx.imageSmoothingEnabled = this.style === 'original';
    ctx.drawImage(src, x, y, w, h);
    ctx.imageSmoothingEnabled = false;
    if (this.look.flag && this.style === 'pixel') this.drawPennant(ctx, t, x + this.mast.x, y + this.mast.y);
    return { x, y, w, h };
  }

  /** A small mast on the balloon's crown with a pennant streaming back in the wind. */
  private drawPennant(ctx: CanvasRenderingContext2D, t: number, mx: number, my: number): void {
    const pole = 7;
    ctx.fillStyle = `rgb(${OUTLINE.join(',')})`;
    ctx.fillRect(mx, my - pole, 1, pole);
    const [r, g, b] = this.look.trim ? GOLD[1] : BRASS[1];
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(mx, my - pole - 1, 1, 1);
    // a tapering two-tone pennant, 8 px long, its tail rippling
    const len = 8;
    for (let i = 1; i <= len; i++) {
      const wave = Math.round(Math.sin(t * 9 - i * 0.9) * (i / len) * 1.2);
      const tall = Math.max(1, Math.round(3 * (1 - i / (len + 1))));
      ctx.fillStyle = i % 4 < 2 ? 'rgb(176,48,40)' : 'rgb(140,34,30)';
      ctx.fillRect(mx - i, my - pole + wave, 1, tall);
    }
  }
}

/** The highest opaque pixel near the middle of the sprite (the balloon's crown). */
function topOf(c: HTMLCanvasElement): { x: number; y: number } {
  const { width, height } = c;
  const d = c.getContext('2d')!.getImageData(0, 0, width, height).data;
  for (let y = 0; y < height; y++) {
    for (let x = Math.floor(width * 0.3); x < width * 0.8; x++) {
      if (d[(y * width + x) * 4 + 3]) return { x, y };
    }
  }
  return { x: Math.round(width / 2), y: 0 };
}
