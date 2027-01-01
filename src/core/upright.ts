// An eye sees a little more up and down than to the sides. A page that is told so may take itself for a phone held upright, and then many take their
// camera further back, with a wider lens: in the headset the lens is the headset's, and all is only further away than on the flat screen. So when the
// page's lens has changed as it was told the shape of an eye, it is told a square once, which is no phone held upright: if its lens comes back it stays
// so, otherwise it gets the shape of the eye again. The picture fills the eye either way, its pixels are only a hair wider than high.

const FRAMES = 150; // after that a change has nothing to do with the shape
const SETTLED = 10, SAME = 0.003; // frames in which the lens stays
const CHANGED = 0.05, BACK = 0.35; // of the page's own lens; of that change
/** An eye much higher than wide: in a square its picture would not be clear any more. */
const MOST = 1.2;

export class Upright {
  private state: 'watching' | 'asking' | 'over' = 'watching';
  private frames = 0;
  private calm = 0;
  private last = NaN;
  private off = 0;
  /** The page is told a square. */
  on = false;

  /** `own`: the page's lens before VR, degrees from top to bottom. */
  constructor(private readonly own: number) {}

  /** What the page is told instead of this size, with as many pixels. */
  shape(width: number, height: number): [number, number] {
    if (!this.on || height <= width) return [width, height];
    const side = Math.sqrt(width * height);
    return [side, side];
  }

  /** After each frame since the page has its size. `fov`: its lens now. True: it has to be told its size again. */
  see(fov: number, shape: number): boolean {
    if (this.state === 'over') return false;
    if (!(shape < 1 && shape > 1 / MOST) || !(this.own > 0)) { this.state = 'over'; return false; }
    this.calm = Math.abs(fov / this.last - 1) < SAME ? this.calm + 1 : 0;
    this.last = fov;
    const late = ++this.frames > FRAMES;
    if (!late && this.calm < SETTLED) return false;
    const off = Math.abs(fov / this.own - 1);
    if (this.state === 'asking') {
      if (!late && off > this.off * BACK) return false; // it may be on its way yet
      this.state = 'over';
      this.on = off <= this.off * BACK;
      return !this.on;
    }
    if (late) { this.state = 'over'; return false; }
    if (off < CHANGED) return false;
    Object.assign(this, { state: 'asking', on: true, off, frames: 0, calm: 0 });
    return true;
  }
}
