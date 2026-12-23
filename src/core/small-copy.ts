// Looking at what is on a canvas of the page. Its pixels are on the graphics card, and to bring all of a large one over makes the game
// wait. So it is made small there first, and only that is read.

export class SmallCopy {
  private steps: CanvasRenderingContext2D[] = [];
  private here: CanvasRenderingContext2D | null = null;

  constructor(private readonly doc: Document, private readonly width: number, private readonly height: number) {}

  /** RGBA bytes. Null: they can't be read, the canvas has pictures of another site. */
  read(canvas: HTMLCanvasElement): Uint8ClampedArray | null {
    const { width: w, height: h } = this, sizes = halves(canvas.width, canvas.height, w, h);
    try {
      let from = canvas;
      sizes.forEach(([x, y], i) => {
        const ctx = (this.steps[i] ??= this.context(false)), own = ctx.canvas;
        if (own.width !== x || own.height !== y) { own.width = x; own.height = y; } else ctx.clearRect(0, 0, x, y);
        ctx.drawImage(from, 0, 0, x, y);
        from = own;
      });
      const here = (this.here ??= this.context(true)); // not read from the last one: the browser would take that off the graphics card
      if (here.canvas.width !== w || here.canvas.height !== h) { here.canvas.width = w; here.canvas.height = h; } else here.clearRect(0, 0, w, h);
      here.drawImage(from, 0, 0);
      return here.getImageData(0, 0, w, h).data;
    } catch {
      this.steps = []; // ours are spoiled as well
      this.here = null;
      return null;
    }
  }

  private context(willReadFrequently: boolean): CanvasRenderingContext2D { return this.doc.createElement('canvas').getContext('2d', { willReadFrequently })!; }
}

/** The way to a small size: half of it at a time, or thin lines and letters fall through between the pixels. */
export function halves(w: number, h: number, toW: number, toH: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  while (w > toW * 2 || h > toH * 2) out.push([(w = Math.max(toW, Math.ceil(w / 2))), (h = Math.max(toH, Math.ceil(h / 2)))]);
  return [...out, [toW, toH]];
}
