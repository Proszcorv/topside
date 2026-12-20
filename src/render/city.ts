import { css } from './color';
import { camCol, px, screenX, screenY, wrap, type Cam } from './draw';
import { PIL_NEAR, drawPiltover, drawPilLink, makePiltover, pilSilhouette, type PilBuilding, type PilPalette } from './piltover';
import { mulberry32, range } from './random';
import { disc, line } from './shapes';
import { H, PAL, PX_PER_M, SHIP_X, W, ZONE } from './world';

const PAL_LIT = '#ffd98a';
import { ZAUN_NEAR, drawZaun, drawZaunLink, makeZaun, zaunSilhouette, type Vent, type ZaunBuilding, type ZaunPalette } from './zaun';

/** Parallax factors of the depth layers. */
export const FAR_F = 0.3;
export const MID_F = 0.55;
export const BACKWALL_F = 0.75;

/** Spacing of the columns under the slab, in pixels of the ship's layer. */
const COL_STEP = 240;

/** Thickness of the slab that Piltover stands on (meters). */
export const DAM_M = 50;
/** Piltover's street level. */
export const PIL_GROUND = ZONE.bridge + DAM_M;

interface Pier {
  x: number;
  w: number;
  gap: number;
  pipe: boolean;
}

interface DamStyle {
  body: string;
  rib: string;
  accent: string;
  dark: string;
  detail: boolean;
}

interface Layer {
  f: number;
  zaun: Strip<ZaunBuilding>;
  pil: Strip<PilBuilding>;
  zp: ZaunPalette;
  pp: PilPalette;
  dam: DamStyle;
}

/**
 * An endless strip of generated items along x. Items come in order from one
 * seeded generator, so the city is the same for every player as long as the
 * camera only moves forward.
 */
class Strip<T extends { x: number; w: number }> {
  readonly items: T[] = [];
  private nextX: number;
  private readonly r: () => number;

  constructor(seed: number, startX: number, private readonly make: (r: () => number, x: number) => { item: T; next: number }) {
    this.r = mulberry32(seed);
    this.nextX = startX;
  }

  cover(from: number, to: number): void {
    while (this.nextX < to) {
      const { item, next } = this.make(this.r, this.nextX);
      this.items.push(item);
      this.nextX = next;
    }
    while (this.items.length && this.items[0].x + this.items[0].w + 300 < from) this.items.shift();
  }
}

function layer(f: number, seed: number, zp: ZaunPalette, pp: PilPalette, dam: DamStyle): Layer {
  const start = -SHIP_X / f - 200;
  return {
    f,
    zaun: new Strip(seed, start, makeZaun),
    pil: new Strip(seed + 1, start, makePiltover(PIL_GROUND)),
    zp,
    pp,
    dam,
  };
}

/**
 * The columns under the slab that are on screen in a layer, numbered along x
 * so each gap between two columns always holds the same thing.
 */
function columns(cam: Cam, f: number): { step: number; cw: number; cols: { i: number; x: number }[] } {
  const step = Math.round(COL_STEP * f);
  const cw = Math.max(4, Math.round(22 * f));
  const origin = SHIP_X - camCol(cam, f) + Math.round(60 * f);
  const cols: { i: number; x: number }[] = [];
  for (let i = Math.floor((-origin - cw - step) / step); ; i++) {
    const x = origin + i * step;
    if (x > W + step) break;
    cols.push({ i, x });
  }
  return { step, cw, cols };
}

/** The procedurally generated vertical city, endless along x. */
export class City {
  private readonly far = layer(FAR_F, 31,
    zaunSilhouette('#2a3833', '#34463f', '#5fb07a', '#2e5442'),
    pilSilhouette('#b9ae9c', '#d3c8b2', '#f2dcaa'),
    { body: '#a29682', rib: '#b4a891', accent: '#b4a891', dark: '#8c816f', detail: false });

  private readonly mid = layer(MID_F, 41,
    zaunSilhouette('#1b2422', '#2a3833', '#7ce89a', '#2a5f45'),
    pilSilhouette('#a5937a', '#c6b493', '#ffe0a0'),
    { body: '#857460', rib: '#9a876d', accent: '#a99272', dark: '#5e5243', detail: false });

  private readonly near = layer(1, 51, ZAUN_NEAR, PIL_NEAR,
    { body: '#6c5a45', rib: '#857055', accent: '#b8955a', dark: '#382e24', detail: true });

  private readonly piers = new Strip<Pier>(13, -300, (r, x) => {
    const gap = Math.round(range(r, 90, 130));
    return { item: { x, w: 16, gap, pipe: r() < 0.5 }, next: x + 16 + gap };
  });

  /** Generate whatever the camera can see (plus a margin). Call once per frame. */
  update(cam: Cam): void {
    for (const l of [this.far, this.mid, this.near]) {
      const from = cam.x - (SHIP_X + 150) / l.f;
      const to = cam.x + (W - SHIP_X + 150) / l.f;
      l.zaun.cover(from, to);
      l.pil.cover(from, to);
    }
    this.piers.cover(cam.x - SHIP_X - 200, cam.x + W);
  }

  drawFar(ctx: CanvasRenderingContext2D, cam: Cam, t: number): void {
    this.drawLayer(ctx, this.far, cam, t);
  }

  drawMid(ctx: CanvasRenderingContext2D, cam: Cam, t: number): void {
    this.drawLayer(ctx, this.mid, cam, t);
  }

  /** Everything in the ship's own layer, behind the ship. Chimney tops are reported to `vent`. */
  drawNear(ctx: CanvasRenderingContext2D, cam: Cam, t: number, vent: Vent): void {
    this.drawSludge(ctx, cam, t);
    this.drawLayer(ctx, this.near, cam, t, vent);
    // the vault in front of the buildings' feet: Zaun stands on its roof
    for (const p of this.piers.items) this.drawPier(ctx, p, cam);
  }

  private drawLayer(ctx: CanvasRenderingContext2D, l: Layer, cam: Cam, t: number, vent?: Vent): void {
    // columns, lifts and falls behind Zaun's buildings, the slab above them,
    // Piltover on top; links first so their ends hide inside the walls
    this.drawDam(ctx, cam, l.f, l.dam, t);
    const z = l.zaun.items;
    for (let i = 0; i < z.length; i++) drawZaunLink(ctx, z[i], z[i + 1], cam, l.f, l.zp, t);
    for (const b of z) drawZaun(ctx, b, cam, l.f, l.zp, t, vent);
    this.drawLifts(ctx, cam, l.f, l.dam, t);
    const q = l.pil.items;
    for (let i = 0; i < q.length; i++) drawPilLink(ctx, q[i], q[i + 1], cam, l.f, l.pp);
    for (const b of q) drawPiltover(ctx, b, cam, l.f, l.pp, t);
  }

  /**
   * The border: Piltover stands on a thick slab held up by great columns
   * rooted in Zaun's ground. Brass gears turn on the columns, lift cabins run
   * up and down lattice shafts between them, cable cars cross from column to
   * column and Piltover's waste water pours out of the slab.
   */
  private drawDam(ctx: CanvasRenderingContext2D, cam: Cam, f: number, s: DamStyle, t: number): void {
    const yTop = screenY(PIL_GROUND, cam, f);
    const yBot = screenY(ZONE.bridge, cam, f);
    const ground = screenY(ZONE.sewerTop, cam, f);
    if (yTop > H || ground < 0) return;

    const { step, cw, cols } = columns(cam, f);
    if (yBot < H) {
      for (const c of cols) {
        const gap = ((c.i % 3) + 3) % 3;
        const gx = c.x + cw;
        const gw = step - cw;
        if (gap === 1) this.drawCableCar(ctx, cam, s, t, c.i, gx, gx + gw);
        else if (f > FAR_F) this.drawFall(ctx, cam, f, s, t, gx + Math.round(gw * 0.4), yBot, ground);
      }
      for (const c of cols) this.drawColumn(ctx, f, s, t, c.i, c.x, cw, yBot, ground);
    }
    if (yBot < -2) return;

    // the slab
    const th = yBot - yTop;
    px(ctx, 0, yTop, W, th, s.body);
    const ribStep = 32 * f;
    const ribW = Math.max(2, Math.round(7 * f));
    for (let x = wrap(-camCol(cam, f), ribStep) - ribStep; x < W; x += ribStep) {
      px(ctx, x, yTop, ribW, th, s.rib);
      if (s.detail) {
        // stacked chevrons on every rib
        for (let y = yTop + 4; y < yBot - 3; y += 5) {
          line(ctx, x, y + 2, x + ribW / 2, y, s.accent);
          line(ctx, x + ribW / 2, y, x + ribW - 1, y + 2, s.accent);
        }
      }
    }
    // heavy beam along the underside, capitals where it meets the columns
    const beam = Math.max(2, Math.round(4 * f));
    px(ctx, 0, yBot - beam, W, beam, s.dark);
    for (const c of cols) {
      const flare = Math.max(2, Math.round(6 * f));
      px(ctx, c.x - flare, yBot - beam, cw + flare * 2, beam, s.rib);
      px(ctx, c.x - flare, yBot - beam, cw + flare * 2, 1, s.accent);
    }
    px(ctx, 0, yTop, W, Math.max(1, 2 * f), s.accent);

    if (s.detail) {
      // balustrade and street lamps along Piltover's edge
      px(ctx, 0, yTop - 4, W, 1, s.accent);
      for (let x = wrap(-cam.x, 4); x < W; x += 4) px(ctx, x, yTop - 3, 1, 3, s.rib);
      const lamp = PAL.bridgeLamp;
      for (let x = wrap(20 - cam.x, 64); x < W; x += 64) {
        px(ctx, x, yTop - 12, 1, 12, '#2c2620');
        px(ctx, x - 3, yTop - 17, 7, 7, css(lamp, 0.18 + 0.04 * Math.sin(t * 3 + x)));
        px(ctx, x - 1, yTop - 14, 3, 2, css(lamp));
      }
    }
  }

  /** Lift shafts stand in front of Zaun's buildings, so they are drawn after them. */
  private drawLifts(ctx: CanvasRenderingContext2D, cam: Cam, f: number, s: DamStyle, t: number): void {
    const yBot = screenY(ZONE.bridge, cam, f);
    const ground = screenY(ZONE.sewerTop, cam, f);
    if (yBot > H || ground < 0) return;
    const { step, cw, cols } = columns(cam, f);
    for (const c of cols) if ((((c.i % 3) + 3) % 3) === 0) this.drawLift(ctx, cam, f, s, t, c.i, c.x + cw + (step - cw) / 2, yBot, ground);
  }

  /** One stone column from Zaun's ground up to the slab, with turning gears. */
  private drawColumn(
    ctx: CanvasRenderingContext2D, f: number, s: DamStyle, t: number, i: number, x: number, cw: number, yBot: number, ground: number,
  ): void {
    if (x > W + 20 || x + cw < -20) return;
    const y0 = Math.max(-2, yBot);
    const y1 = Math.min(H + 2, ground);
    if (y1 <= y0) return;
    px(ctx, x, y0, cw, y1 - y0, s.body);
    const shade = Math.max(1, Math.round(cw * 0.3));
    px(ctx, x + cw - shade, y0, shade, y1 - y0, s.dark);
    px(ctx, x, y0, 1, y1 - y0, s.rib);
    // stone courses, fixed to the column so they move with it
    const course = Math.max(4, Math.round(12 * f));
    for (let y = yBot + course; y < y1; y += course) if (y > -1) px(ctx, x, y, cw, 1, s.dark);
    // a wider foot where it stands on Zaun
    if (ground < H + 4) {
      const foot = Math.max(2, Math.round(5 * f));
      px(ctx, x - foot, ground - foot * 2, cw + foot * 2, foot * 2, s.rib);
    }
    if (f <= FAR_F) return;
    // a big gear and a smaller one meshing with it, turning opposite ways
    const dir = i % 2 ? 1 : -1;
    const r1 = Math.max(3, Math.round(cw * 0.42));
    this.gear(ctx, x + cw / 2, yBot + r1 + Math.round(10 * f), r1, t * 0.5 * dir, s);
    if (s.detail) {
      const r2 = Math.round(r1 * 0.6);
      this.gear(ctx, x + cw / 2 + r1 * 0.7, yBot + r1 * 2 + r2 + Math.round(10 * f) - 1, r2, -t * 0.5 * dir * (r1 / r2), s);
    }
  }

  private gear(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, a: number, s: DamStyle): void {
    if (cy + r < -2 || cy - r > H + 2) return;
    disc(ctx, cx, cy, r, s.accent);
    const teeth = Math.max(6, Math.round(r * 1.6));
    for (let k = 0; k < teeth; k++) {
      const ang = a + (k / teeth) * Math.PI * 2;
      px(ctx, Math.round(cx + Math.cos(ang) * (r + 0.5)) - 1, Math.round(cy + Math.sin(ang) * (r + 0.5)) - 1, 2, 2, s.accent);
    }
    disc(ctx, cx, cy, Math.max(1, Math.round(r * 0.35)), s.dark);
    if (r >= 4) line(ctx, cx, cy, cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), s.dark);
  }

  /** A lattice lift shaft hanging from the slab, its cabin riding up and down. */
  private drawLift(
    ctx: CanvasRenderingContext2D, cam: Cam, f: number, s: DamStyle, t: number, i: number, cx: number, yBot: number, ground: number,
  ): void {
    const sw = Math.max(4, Math.round(14 * f));
    const x0 = Math.round(cx - sw / 2);
    if (x0 > W + 10 || x0 + sw < -10) return;
    const y0 = Math.max(-2, yBot);
    const y1 = Math.min(H + 2, ground);
    const iron = s.detail ? '#2a2420' : s.dark;
    px(ctx, x0, y0, 1, y1 - y0, iron);
    px(ctx, x0 + sw - 1, y0, 1, y1 - y0, iron);
    const rung = Math.max(4, Math.round(10 * f));
    for (let y = yBot + rung; y < y1; y += rung) {
      if (y < -rung) continue;
      px(ctx, x0, y, sw, 1, iron);
      if (s.detail) line(ctx, x0, y - rung, x0 + sw - 1, y, iron);
    }
    // winding house under the slab
    const hw = sw + Math.max(2, Math.round(6 * f));
    px(ctx, cx - hw / 2, yBot, hw, Math.max(3, Math.round(8 * f)), s.rib);
    if (!s.detail && f <= FAR_F) return;
    // the cabin: up and down, pausing at both ends
    const phase = (t / 16 + i * 0.37) % 1;
    const u = Math.min(1, Math.max(0, 0.5 - 0.6 * Math.cos(phase * Math.PI * 2)));
    const ch = Math.max(4, Math.round(12 * f));
    const alt = ZONE.sewerTop + 6 + u * (ZONE.bridge - ZONE.sewerTop - 30 - ch / PX_PER_M / f);
    const cy = screenY(alt, cam, f) - ch;
    px(ctx, cx, yBot + 4, 1, cy - yBot - 4, '#14110e');
    px(ctx, x0 + 1, cy, sw - 2, ch, s.accent);
    if (s.detail) {
      px(ctx, x0 + 3, cy + 3, sw - 6, ch - 7, PAL_LIT);
      px(ctx, x0 + 1, cy, sw - 2, 1, '#f3d37c');
      px(ctx, x0 + 1, cy + ch - 2, sw - 2, 2, s.dark);
    }
  }

  /** A cable car crossing between two columns. */
  private drawCableCar(ctx: CanvasRenderingContext2D, cam: Cam, s: DamStyle, t: number, i: number, x0: number, x1: number): void {
    if (!s.detail || x0 > W + 10 || x1 < -10) return;
    const r = mulberry32(i * 7919 + 17);
    const a0 = range(r, 560, 880);
    const a1 = a0 + range(r, -140, 140);
    const y0 = screenY(a0, cam);
    const y1 = screenY(a1, cam);
    if (Math.max(y0, y1) < -10 || Math.min(y0, y1) > H + 20) return;
    const span = x1 - x0;
    const at = (k: number) => y0 + (y1 - y0) * k + 6 * (1 - (2 * k - 1) ** 2);
    for (let k = 0; k <= span; k++) px(ctx, x0 + k, at(k / span), 1, 1, '#14110e');
    // anchor plates on both columns
    px(ctx, x0 - 3, y0 - 2, 4, 4, s.dark);
    px(ctx, x1 - 1, y1 - 2, 4, 4, s.dark);
    const phase = (t / 18 + r()) % 1;
    const k = 0.08 + 0.84 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    const gx = x0 + span * k;
    const gy = at(k);
    px(ctx, gx, gy, 1, 4, '#14110e');
    px(ctx, gx - 5, gy + 4, 11, 8, '#a24e2e');
    px(ctx, gx - 5, gy + 4, 11, 1, '#c8703f');
    px(ctx, gx - 3, gy + 6, 3, 3, PAL_LIT);
    px(ctx, gx + 1, gy + 6, 3, 3, PAL_LIT);
  }

  /** Waste water pouring out of an outlet in the slab. */
  private drawFall(ctx: CanvasRenderingContext2D, cam: Cam, f: number, s: DamStyle, t: number, x: number, yBot: number, ground: number): void {
    const fw = Math.max(2, Math.round(8 * f));
    if (x > W + 10 || x + fw < -10) return;
    const fallEnd = Math.min(H, ground);
    for (let y = Math.max(0, Math.round(yBot)); y < fallEnd; y++) {
      const k = (y - yBot) / Math.max(1, ground - yBot);
      const a = 0.85 * (1 - k) ** 0.6;
      if (a < 0.03) break;
      const stripe = wrap(y - t * 90 * f + x + camCol(cam, f), 6) < 3;
      const col = stripe ? '207,230,236' : '150,190,204';
      const spread = Math.round(k * 4 * f);
      px(ctx, x - spread, y, fw + spread * 2, 1, `rgba(${col},${a.toFixed(3)})`);
    }
    if (s.detail) for (let i = 0; i < 3; i++) {
      const mx = x - 4 + Math.sin(t * 2 + i * 2 + x) * 3;
      px(ctx, mx, yBot + 2 + i * 3, fw + 8, 3, 'rgba(230,240,240,0.25)');
    }
    // the outlet pipe sticking out of the beam
    const oh = Math.max(3, Math.round(6 * f));
    px(ctx, x - 2, yBot - 1, fw + 4, oh, s.dark);
    px(ctx, x - 2, yBot - 1, fw + 4, 1, s.accent);
  }

  // ------------------------------------------------------------- the sewer

  /** Back wall of the sewer vault; drawn after the haze so it stays dark. */
  drawSewerBack(ctx: CanvasRenderingContext2D, cam: Cam): void {
    const top = screenY(ZONE.sewerTop, cam, BACKWALL_F);
    if (top > H) return;
    const y0 = Math.max(0, top);
    px(ctx, 0, y0, W, H - y0, '#16121f');
    const mortar = '#0f0c16';
    const rowH = 4;
    const ox = wrap(-camCol(cam, BACKWALL_F), 16);
    for (let y = top + rowH, row = 0; y < H; y += rowH, row++) {
      if (y < 0) continue;
      px(ctx, 0, y, W, 1, mortar);
      const off = (row & 1) * 8;
      for (let x = ox + off - 16; x < W; x += 16) px(ctx, x, y - rowH + 1, 1, rowH - 1, mortar);
    }
    const k0 = Math.floor((cam.x * BACKWALL_F - 200) / 150);
    for (let k = k0; k < k0 + 5; k++) {
      const cx = screenX(k * 150 / BACKWALL_F, cam, BACKWALL_F);
      const cy = screenY(k % 2 ? 90 : 190, cam, BACKWALL_F);
      if (cx < -30 || cx > W + 30 || cy < -20 || cy > H + 20) continue;
      for (let dy = -10; dy <= 8; dy++) {
        const hw = dy > 0 ? 13 : Math.sqrt(Math.max(0, 100 - dy * dy)) * 1.3;
        px(ctx, cx - hw, cy + dy, hw * 2, 1, dy > 4 ? '#0b1410' : '#07060b');
      }
      px(ctx, cx - 8, cy + 5, 16, 3, css(PAL.sludgeDeep, 0.8));
    }
    for (const a of [60, 230]) {
      const y = screenY(a, cam, BACKWALL_F);
      if (y < -4 || y > H) continue;
      px(ctx, 0, y, W, 3, css(PAL.pipe));
      px(ctx, 0, y, W, 1, css(PAL.pipeHi));
      for (let x = wrap(-camCol(cam, BACKWALL_F), 48); x < W; x += 48) px(ctx, x, y - 1, 2, 5, css(PAL.pipeHi));
    }
    if (top >= 0) px(ctx, 0, top, W, 2, css(PAL.sewerBrickHi));
  }

  drawSludge(ctx: CanvasRenderingContext2D, cam: Cam, t: number): void {
    const y = screenY(ZONE.sludge, cam);
    if (y - 50 > H) return;
    for (let k = 0; k < 10; k++) px(ctx, 0, y - (k + 1) * 4, W, 4, css(PAL.sludge, 0.1 * (1 - k / 10)));
    if (y > H) return;
    px(ctx, 0, y, W, H - y + 1, css(PAL.sludgeDeep));
    const surf = css(PAL.sludge);
    for (let x = 0; x < W; x += 2) px(ctx, x, y + Math.round(Math.sin((x + cam.x) * 0.21 + t * 2.2)), 2, 2, surf);
    for (let i = 0; i < 8; i++) {
      const bx = wrap(i * 47 + 11 - cam.x, W);
      const phase = (t * 0.7 + i * 0.37) % 1;
      if (phase < 0.25) px(ctx, bx, y + 6 - phase * 16, 2, 2, css(PAL.sludge, 0.8));
    }
  }

  private drawPier(ctx: CanvasRenderingContext2D, p: Pier, cam: Cam): void {
    const x = screenX(p.x, cam);
    if (x > W + 10 || x + p.w + p.gap < -10) return;
    const top = screenY(ZONE.sewerTop, cam);
    const bottom = screenY(ZONE.sludge, cam) + 4;
    if (bottom < 0 || top > H) return;
    const brick = css(PAL.sewerBrick);
    const mortar = css(PAL.sewerMortar);
    const hi = css(PAL.sewerBrickHi);
    px(ctx, x, top, p.w, bottom - top, brick);
    for (let y = top + 4, row = 0; y < bottom; y += 4, row++) {
      px(ctx, x, y, p.w, 1, mortar);
      px(ctx, x + 4 + (row & 1) * 6, y - 3, 1, 3, mortar);
    }
    px(ctx, x, top, 1, bottom - top, hi);
    const ax = x + p.w;
    for (let i = 0; i < p.gap; i++) {
      const u = (i / p.gap) * 2 - 1;
      const d = 10 + 28 * u * u;
      px(ctx, ax + i, top, 1, d, brick);
      px(ctx, ax + i, top + d, 1, 1, hi);
    }
    // Zaun's street on the vault roof
    px(ctx, x, top - 1, p.w + p.gap, 3, mortar);
    px(ctx, x, top - 1, p.w + p.gap, 1, hi);
    if (p.pipe) {
      px(ctx, x + p.w - 5, top, 3, bottom - top, css(PAL.pipe));
      px(ctx, x + p.w - 5, top, 1, bottom - top, css(PAL.pipeHi));
    }
  }
}
