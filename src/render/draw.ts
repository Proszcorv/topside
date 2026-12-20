import { PX_PER_M, SHIP_X, SHIP_Y, SUB } from './world';

/** Pixel-snapped rectangle fill. */
export function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Camera: `x` is the distance flown (pixels in the ship's layer), `alt` the
 * altitude in meters. Layers further away use a parallax factor `f` < 1 on
 * both axes; every layer lines up with the ship when it is at the camera.
 */
export interface Cam {
  x: number;
  alt: number;
}

/**
 * The camera's vertical offset for layer `f`, snapped to whole pixels once
 * per layer. Every piece of a layer then steps on the same frame; rounding
 * each piece on its own made slow climbs and sinks shimmer.
 */
const camRow = (cam: Cam, f: number): number => Math.round(cam.alt * PX_PER_M * f);

/** World altitude (m) to screen row for layer `f`. */
export function screenY(alt: number, cam: Cam, f = 1): number {
  return SHIP_Y - alt * PX_PER_M * f + camRow(cam, f);
}

/**
 * The camera's horizontal offset for layer `f`, snapped once per layer like
 * `camRow`: otherwise each piece of a slow (far) layer rounded on its own
 * frame while the ship flies forward, and buildings wobbled in place.
 */
export const camCol = (cam: Cam, f: number): number => Math.round(cam.x * f);

/** World x (layer pixels) to screen column for layer `f`. */
export function screenX(x: number, cam: Cam, f = 1): number {
  return SHIP_X + x * f - camCol(cam, f);
}

/**
 * First row for drawing a layer in `step`-pixel bands that are fixed to the
 * world (not the screen): the bands then scroll with the layer and each keeps
 * its color, instead of every band changing shade as the camera moves.
 */
export function bandStart(cam: Cam, f: number, step: number): number {
  const off = (SHIP_Y + camRow(cam, f)) % step;
  // one band above the screen, so a layer shifted by layerShift leaves no gap
  return (off > 0 ? off - step : off < 0 ? off : 0) - step;
}

/** Screen row back to world altitude for layer `f`. */
export function altAt(y: number, cam: Cam, f = 1): number {
  return (SHIP_Y - y + camRow(cam, f)) / (PX_PER_M * f);
}

/** Screen column back to world x for layer `f`. */
export function worldX(x: number, cam: Cam, f = 1): number {
  return cam.x + (x - SHIP_X) / f;
}

/** Snap to the canvas grid: 1/SUB of a logical pixel (see SUB). */
export const snap = (v: number): number => Math.round(v * SUB) / SUB;

/**
 * What `screenX`/`screenY` round away from layer `f`'s camera offset, on the
 * canvas grid. Drawing the layer translated by it keeps its art on its own
 * whole-pixel grid while the layer as a whole glides (see SUB).
 */
export function layerShift(cam: Cam, f: number): [number, number] {
  const vx = cam.x * f;
  const vy = cam.alt * PX_PER_M * f;
  return [snap(Math.round(vx) - vx), snap(vy - Math.round(vy))];
}

/** Positive modulo, for things that wrap around the screen. */
export function wrap(v: number, m: number): number {
  return ((v % m) + m) % m;
}
