type Mode = 'off' | 'flight' | 'settled' | 'close';

/**
 * Portrait phones: how close the stage looks at the airship.
 *
 * After an answer the stage grows and zooms in on the ship for a moment (the
 * card steps aside), then settles to the size that leaves room for the result
 * below it. The next question keeps that same closeness (`close`), and so does
 * typing, where the stage fills the room above the keyboard card (`dock`).
 * So the daily has two looks: the big moment, and one steady view.
 * The canvas and the popups' layer are only scaled with CSS (pixelated), the
 * scene is not redrawn.
 */
export class FlightView {
  private mode: Mode = 'off';
  private base = 0;
  /** The settled zoom, kept for the next question. */
  private k = 1;
  /** Room above the keyboard card while typing, or null. */
  private free: number | null = null;
  private timer = 0;
  private card: HTMLElement | null = null;
  private readonly settleNow = () => this.settle();

  constructor(
    private readonly wrap: HTMLElement,
    private readonly layers: HTMLElement[],
    /** The ship's x on the stage, in CSS pixels. */
    private readonly shipX: () => number,
    /** The ship's height on the stage, as a share of the stage. */
    private readonly shipY: number,
  ) {}

  private get active(): boolean {
    return this.mode !== 'off' || this.free !== null;
  }

  /** Stage height and zoom for the current mode. */
  private view(): { h: number; zoom: number } {
    const b = this.base;
    if (this.free !== null) {
      // typing: the same closeness as the question, cropped to the room above the keyboard
      const zoom = this.mode === 'off' ? 1 : this.k;
      return { h: Math.min(this.free, b * zoom), zoom };
    }
    const room = window.innerHeight - (this.card?.offsetHeight ?? 0) - 24;
    if (this.mode === 'flight') {
      const h = Math.round(window.innerHeight * 0.72);
      return { h, zoom: Math.max(1, h / b) };
    }
    if (this.mode === 'settled') {
      const zoom = Math.max(1, Math.min(room, window.innerHeight * 0.55) / b);
      this.k = zoom;
      return { h: b * zoom, zoom };
    }
    // close: the settled zoom; a taller question card may crop the stage, never below its own size
    return { h: Math.max(b, Math.min(room, b * this.k)), zoom: this.k };
  }

  /** Size the stage for the current mode, zooming around the ship and keeping it in view. */
  private apply(): number {
    if (!this.active) {
      this.unapply();
      return this.base;
    }
    const { h, zoom } = this.view();
    const full = this.base * zoom;
    // keep the ship a little below the middle of what is shown (room for the text burst
    // above it), without showing past the stage's edges
    const dy = Math.min(0, Math.max(h - full, h * 0.6 - full * this.shipY));
    this.wrap.style.height = `${Math.round(h)}px`;
    for (const layer of this.layers) {
      // the layer keeps the stage's own height (it would stretch with the box) and zooms instead
      layer.style.height = `${this.base}px`;
      layer.style.transformOrigin = `${this.shipX()}px 0`;
      layer.style.transform = zoom > 1 || dy ? `translateY(${Math.round(dy)}px) scale(${zoom})` : '';
    }
    return Math.round(h);
  }

  /** The moment after an answer: a big stage, the card out of sight. */
  show(card: HTMLElement, ms = 1700): void {
    if (document.body.dataset.layout !== 'stack') return;
    this.reset();
    this.card = card;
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

  /** The next question: keep the settled closeness (call once the question is on the card). */
  keep(): void {
    if (this.mode === 'flight') this.settle();
    if (this.mode !== 'settled' && this.mode !== 'close') return this.reset();
    this.mode = 'close';
    this.apply();
  }

  /**
   * Typing on a phone: `free` is the room above the keyboard card; null when
   * typing ends. Gives the stage height (the card goes right below it).
   */
  dock(free: number | null): number {
    if (free === null && this.free === null) return this.base;
    this.free = free;
    return this.apply();
  }

  /** Before a relayout: drop the inline sizes (the mode and its timer stay). */
  unapply(): void {
    for (const layer of this.layers) {
      layer.style.height = '';
      layer.style.transform = '';
    }
    if (this.base) this.wrap.style.height = `${this.base}px`;
  }

  /**
   * After a relayout (fit() has just set the plain stage size; a closing
   * keyboard resizes some browsers): the same view at the new size.
   */
  refit(): void {
    // from the style, not offsetHeight: that is mid-transition while the stage grows or shrinks
    this.base = parseFloat(this.wrap.style.height) || this.wrap.offsetHeight;
    if (!this.active) return;
    if (document.body.dataset.layout !== 'stack') return this.reset();
    this.apply();
  }

  /** The normal stage again (first question, end screen). */
  reset(): void {
    clearTimeout(this.timer);
    this.wrap.removeEventListener('pointerdown', this.settleNow);
    document.body.classList.remove('flight');
    if (this.mode === 'off') return;
    this.mode = 'off';
    this.apply();
  }
}
