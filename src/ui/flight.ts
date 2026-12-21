type Mode = 'off' | 'flight' | 'settled';

/**
 * Portrait phones: after an answer the stage grows and zooms in on the
 * airship for a moment (the card steps aside), then settles to the size that
 * leaves room for the result below it. The next question puts it back.
 * The canvas is only scaled with CSS (pixelated), the scene is not redrawn.
 */
export class FlightView {
  private mode: Mode = 'off';
  private base = 0;
  private timer = 0;
  private card: HTMLElement | null = null;
  private readonly settleNow = () => this.settle();

  constructor(
    private readonly wrap: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    /** The ship's x on the stage, in CSS pixels. */
    private readonly shipX: () => number,
  ) {}

  private target(): number {
    if (this.mode === 'flight') return Math.round(window.innerHeight * 0.72);
    const room = window.innerHeight - (this.card?.offsetHeight ?? 0) - 24;
    return Math.min(room, window.innerHeight * 0.55);
  }

  /** Grow the stage for the current mode, zooming around the ship. */
  private apply(): void {
    const k = Math.max(1, this.target() / this.base);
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
    this.card = card;
    this.base = this.wrap.offsetHeight;
    this.mode = 'flight';
    document.body.classList.add('flight');
    this.apply();
    this.wrap.addEventListener('pointerdown', this.settleNow, { once: true });
    this.timer = window.setTimeout(this.settleNow, ms);
  }

  /** Back to a stage that leaves the result card in view. */
  private settle(): void {
    if (this.mode !== 'flight') return;
    clearTimeout(this.timer);
    this.wrap.removeEventListener('pointerdown', this.settleNow);
    this.mode = 'settled';
    document.body.classList.remove('flight');
    this.apply();
  }

  /** Before a relayout: drop the inline sizes (the mode and its timer stay). */
  unapply(): void {
    this.canvas.style.height = '';
    this.canvas.style.transform = '';
  }

  /** After a relayout (a closing keyboard resizes some browsers): the same view at the new size. */
  refit(): void {
    if (this.mode === 'off') return;
    if (document.body.dataset.layout !== 'stack') return this.reset();
    this.base = this.wrap.offsetHeight;
    this.apply();
  }

  /** The normal stage again (next question, end screen). */
  reset(): void {
    clearTimeout(this.timer);
    this.wrap.removeEventListener('pointerdown', this.settleNow);
    document.body.classList.remove('flight');
    if (this.mode === 'off') return;
    this.mode = 'off';
    this.wrap.style.height = `${this.base}px`;
    this.unapply();
  }
}
