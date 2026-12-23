// Looking at what is on a canvas of the page. Its pixels are on the graphics card, and to bring all of a large one over makes the game
// wait. So it is made small there first, and only that is read.

export class SmallCopy {
  private there: CanvasRenderingContext2D | null = null;
  private here: CanvasRenderingContext2D | null = null;

  constructor(private readonly doc: Document, private readonly width: number, private readonly height: number) {}

  /** RGBA bytes. Null: they can't be read, the canvas has pictures of another site. */
  read(canvas: HTMLCanvasElement): Uint8ClampedArray | null {
    const { width: w, height: h } = this;
    this.there ??= this.context(false);
    this.here ??= this.context(true);
    try {
      this.there.clearRect(0, 0, w, h);
      this.there.drawImage(canvas, 0, 0, w, h);
      // Not read from the first one: the browser would take that off the graphics card.
      this.here.clearRect(0, 0, w, h);
      this.here.drawImage(this.there.canvas, 0, 0);
      return this.here.getImageData(0, 0, w, h).data;
    } catch {
      this.there = this.here = null; // ours are spoiled as well
      return null;
    }
  }

  private context(willReadFrequently: boolean): CanvasRenderingContext2D {
    const own = this.doc.createElement('canvas');
    own.width = this.width;
    own.height = this.height;
    const ctx = own.getContext('2d', { willReadFrequently })!;
    ctx.imageSmoothingQuality = 'medium'; // thin lines and letters are lost otherwise
    return ctx;
  }
}
