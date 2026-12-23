// Pages without a profile: many draw their HUD (map, speed, ammunition) on a 2D canvas of their own. The headset shows only the picture of
// three.js, so these go to the screen in VR together with the texts. Which ones is seen from what is on them.

/** 2D canvases that the page has asked for since it began. To ask a canvas itself would give it a context that the page may not want. */
const flat = new WeakSet<HTMLCanvasElement>();
export function noteCanvas(canvas: HTMLCanvasElement, type: string, context: unknown): void { if (type === '2d' && context) flat.add(canvas); }

const W = 160, H = 90; // pixels to look at
const AGAIN = 3000; // ms until one that had nothing to show is looked at again
const SMALL = 24; // px

export type Look = 'hud' | 'empty' | 'picture';

/** RGBA bytes. `large`: it lies over most of the window. Where that is solid, it is a picture of its own and no HUD: a page's background, a film, the game itself. */
export function lookOf(pixels: ArrayLike<number>, large: boolean): Look {
  let some = 0, solid = 0;
  for (let i = 3; i < pixels.length; i += 4) { if (pixels[i]! > 40) some++; if (pixels[i]! > 200) solid++; }
  return !some ? 'empty' : large && solid > pixels.length / 8 ? 'picture' : 'hud';
}

export class PageCanvases {
  private readonly seen = new WeakMap<HTMLCanvasElement, { look: Look; until: number }>();
  private pixels: CanvasRenderingContext2D | null = null;

  constructor(private readonly win: Window & typeof globalThis) {}

  /** Those with a HUD, as the page has them now. `skip`: what the game itself is drawn on. */
  *finding(skip: (c: HTMLCanvasElement) => boolean): Generator<void, HTMLCanvasElement[]> {
    const { win } = this, out: HTMLCanvasElement[] = [];
    for (const c of win.document.querySelectorAll('canvas')) {
      if (!flat.has(c) || skip(c) || !c.width || !c.height || !c.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const { width, height } = c.getBoundingClientRect();
      if (width < SMALL || height < SMALL) continue;
      const known = this.seen.get(c), now = win.performance.now();
      if (known && now < known.until) { if (known.look === 'hud') out.push(c); continue; }
      yield;
      const look = this.look(c, this.isLarge(width, height));
      this.seen.set(c, { look, until: look === 'hud' ? Infinity : now + AGAIN });
      if (look === 'hud') out.push(c);
    }
    return out;
  }

  isLarge(width: number, height: number): boolean { return width * height > (this.win.innerWidth * this.win.innerHeight) / 2; }

  private look(c: HTMLCanvasElement, large: boolean): Look {
    if (!this.pixels) {
      const own = this.win.document.createElement('canvas');
      own.width = W;
      own.height = H;
      this.pixels = own.getContext('2d', { willReadFrequently: true })!;
    }
    try {
      this.pixels.clearRect(0, 0, W, H);
      this.pixels.drawImage(c, 0, 0, W, H);
      return lookOf(this.pixels.getImageData(0, 0, W, H).data, large);
    } catch {
      this.pixels = null; // it has pictures of another site: ours would be spoiled as well
      return 'picture';
    }
  }
}
