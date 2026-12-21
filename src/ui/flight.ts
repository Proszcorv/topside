/**
 * Portrait phones: after an answer the stage grows and zooms in on the
 * airship for a moment (the card steps aside), then settles to the size that
 * leaves room for the result below it. The next question puts it back.
 * The canvas is only scaled with CSS (pixelated), the scene is not redrawn.
 */
export class FlightView {
  private base = 0;
  private timer = 0;
  private skip: (() => void) | null = null;

  constructor(
    private readonly wrap: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    /** The ship's x on the stage, in CSS pixels. */
    private readonly shipX: () => number,
  ) {}

  private get active(): boolean {
    return this.base > 0;
  }

  /** Grow the stage to `height` CSS pixels, zooming around the ship. */
  private grow(height: number): void {
    const k = Math.max(1, height / this.base);
    this.wrap.style.height = `${Math.round(this.base * k)}px`;
    // the canvas keeps the stage's own height (it would stretch with the box) and zooms instead
    this.canvas.style.height = `${this.base}px`;
    this.canvas.style.transformOrigin = `${this.shipX()}px 0`;
    this.canvas.style.transform = k > 1 ? `scale(${k})` : '';
    // the big word over the ship grows with it (it is placed in stage pixels)
    const pop = this.wrap.querySelector<HTMLElement>('.popup');
    if (pop) {
      const px = parseFloat(this.wrap.style.getPropertyValue('--px')) || 1;
      pop.style.setProperty('--px', `${px * k}px`);
      pop.style.left = `${this.shipX()}px`;
    }
  }

  /** The moment after an answer: a big stage, the card out of sight. */
  show(card: HTMLElement, ms = 1700): void {
    if (document.body.dataset.layout !== 'stack') return;
    this.reset();
    this.base = this.wrap.offsetHeight;
    document.body.classList.add('flight');
    this.grow(Math.round(window.innerHeight * 0.72));
    const settle = () => this.settle(card);
    this.skip = settle;
    this.wrap.addEventListener('pointerdown', settle, { once: true });
    this.timer = window.setTimeout(settle, ms);
  }

  /** Back to a stage that leaves the result card in view. */
  private settle(card: HTMLElement): void {
    if (!this.active) return;
    clearTimeout(this.timer);
    if (this.skip) this.wrap.removeEventListener('pointerdown', this.skip);
    this.skip = null;
    document.body.classList.remove('flight');
    const room = window.innerHeight - card.offsetHeight - 24;
    this.grow(Math.min(room, window.innerHeight * 0.55));
  }

  /** The normal stage again (next question, end screen, resize). */
  reset(): void {
    clearTimeout(this.timer);
    if (this.skip) this.wrap.removeEventListener('pointerdown', this.skip);
    this.skip = null;
    document.body.classList.remove('flight');
    if (!this.active) return;
    this.wrap.style.height = `${this.base}px`;
    this.canvas.style.transform = '';
    this.canvas.style.height = '';
    this.base = 0;
  }
}
