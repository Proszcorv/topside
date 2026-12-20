// Despite its name, ship_left_px.png is the one facing right (bowsprit on the right).
import shipUrl from '../../assets/ship_left_px.png';
import type { RGB } from './color';
import type { DesignId } from '../game/cosmetics';
import { BRASS, CANVAS, IRON, OUTLINE, WOOD, pixelateImage, recolorRGBA } from './pixelate';
import { snap } from './draw';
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
/**
 * Ship designs: the hull's wood and the balloon's iron ribs change color,
 * a row of portholes glows and the steam takes a tint.
 */
interface Design {
  wood: readonly RGB[];
  iron: readonly RGB[];
  glow: RGB;
  steam: string;
}
export const DESIGN_LOOKS: Record<DesignId, Design> = {
  // Piltover's blue steel and gold, with a cool blue glow
  hextech: {
    wood: [[34, 40, 66], [48, 60, 98], [70, 90, 138], [104, 128, 172]],
    iron: [[168, 124, 44], [222, 182, 86]],
    glow: [120, 230, 255],
    steam: '210,240,255',
  },
  // Zaun's grimy olive plating and toxic green
  chemtech: {
    wood: [[36, 42, 30], [54, 64, 40], [78, 90, 52], [110, 120, 70]],
    iron: [[62, 96, 44], [100, 146, 64]],
    glow: [160, 255, 70],
    steam: '186,232,140',
  },
  // the violet and pink of shimmer
  shimmer: {
    wood: [[46, 26, 52], [70, 38, 78], [100, 56, 108], [140, 84, 140]],
    iron: [[126, 64, 122], [182, 112, 172]],
    glow: [255, 120, 230],
    steam: '236,190,240',
  },
};

/** What the ship wears (see game/cosmetics.ts). */
export interface ShipLook {
  flag: boolean;
  /** A BALLOONS key, or null for the plain canvas. */
  balloon: string | null;
  /** A ship design, or null for the plain wooden ship. */
  design: DesignId | null;
}

/** The player's airship. It only bobs up and down; it never tilts. */
export class Ship {
  style: ShipStyle = 'pixel';
  private readonly img = new Image();
  private base: HTMLCanvasElement | null = null;
  private pixel: HTMLCanvasElement | null = null;
  private look: ShipLook = { flag: false, balloon: null, design: null };
  /** Top of the balloon in the pixel sprite, where the pennant's mast stands. */
  private mast = { x: 0, y: 0 };
  /** Where a design's portholes glow on the hull. */
  private portholes: { x: number; y: number }[] = [];

  constructor() {
    this.img.onload = () => {
      this.base = pixelateImage(this.img, SHIP_W);
      this.mast = topOf(this.base);
      this.portholes = portholesOf(this.base);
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
    const design = this.look.design ? DESIGN_LOOKS[this.look.design] : undefined;
    if (design) {
      WOOD.forEach((c, i) => swaps.push([c, design.wood[i]]));
      IRON.forEach((c, i) => swaps.push([c, design.iron[i]]));
    }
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
    const x = snap(SHIP_X - w / 2 + ox);
    const y = snap(SHIP_Y - h / 2 + Math.sin(t * 3) * 2 + oy);
    ctx.imageSmoothingEnabled = this.style === 'original';
    ctx.drawImage(src, x, y, w, h);
    ctx.imageSmoothingEnabled = false;
    if (this.look.flag && this.style === 'pixel') this.drawPennant(ctx, t, x + this.mast.x, y + this.mast.y);
    if (this.look.design && this.style === 'pixel') this.drawPortholes(ctx, t, x, y, DESIGN_LOOKS[this.look.design].glow);
    return { x, y, w, h };
  }

  /** The design's portholes: 2×1 lights with a soft halo, pulsing out of step. */
  private drawPortholes(ctx: CanvasRenderingContext2D, t: number, x: number, y: number, [r, g, b]: RGB): void {
    this.portholes.forEach((p, i) => {
      const a = 0.75 + 0.25 * Math.sin(t * 2.4 + i * 1.7);
      ctx.fillStyle = `rgba(${r},${g},${b},${(a * 0.3).toFixed(3)})`;
      ctx.fillRect(x + p.x - 1, y + p.y - 1, 4, 3);
      ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
      ctx.fillRect(x + p.x, y + p.y, 2, 1);
    });
  }

  /** A small mast on the balloon's crown with a pennant streaming back in the wind. */
  private drawPennant(ctx: CanvasRenderingContext2D, t: number, mx: number, my: number): void {
    const pole = 7;
    ctx.fillStyle = `rgb(${OUTLINE.join(',')})`;
    ctx.fillRect(mx, my - pole, 1, pole);
    const [r, g, b] = this.look.design ? DESIGN_LOOKS[this.look.design].iron[1] : BRASS[1];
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

/** Porthole spots: evenly spaced along the hull's middle row, on wood only. */
function portholesOf(c: HTMLCanvasElement): { x: number; y: number }[] {
  const { width, height } = c;
  const d = c.getContext('2d')!.getImageData(0, 0, width, height).data;
  const wood = new Set(WOOD.slice(0, 3).map(([r, g, b]) => (r << 16) | (g << 8) | b));
  const isWood = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return d[i + 3] > 0 && wood.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
  };
  // the hull: the row in the lower half with the longest run of wood
  let row = -1;
  let best = 0;
  for (let y = Math.floor(height * 0.55); y < height - 2; y++) {
    let n = 0;
    for (let x = 0; x < width; x++) if (isWood(x, y)) n++;
    if (n > best) [best, row] = [n, y];
  }
  if (row < 0) return [];
  const xs: number[] = [];
  for (let x = 0; x < width - 1; x++) if (isWood(x, row) && isWood(x + 1, row)) xs.push(x);
  if (xs.length < 4) return [];
  const lo = xs[0] + 3;
  const hi = xs[xs.length - 1] - 3;
  const out: { x: number; y: number }[] = [];
  for (let x = lo; x <= hi; x += 7) if (isWood(x, row) && isWood(x + 1, row)) out.push({ x, y: row });
  return out;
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
