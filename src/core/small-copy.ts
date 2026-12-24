// Looking at what is on a canvas of the page. Its pixels are on the graphics card, and whoever asks for them there waits until the card
// has done all that it was given before, the game's last frame included: up to 10 ms, and a frame of the headset is late. So the card is
// asked to put them aside, and they are fetched when it has. To bring all of a large canvas over takes long, too: it is made small there first.

/** What the page draws with a graphics context is gone from its canvas once the frame is over: this is what was on it then. */
const kept = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** Where the picture of this canvas can be read. */
export const pictureOf = (canvas: HTMLCanvasElement): HTMLCanvasElement => kept.get(canvas) ?? canvas;
export const isKept = (canvas: HTMLCanvasElement): boolean => kept.has(canvas);
export function forget(canvas: HTMLCanvasElement): void { kept.delete(canvas); }

/** Call in the task that has drawn it. */
export function keep(canvas: HTMLCanvasElement): void {
  const { width, height } = canvas, copy = kept.get(canvas) ?? canvas.ownerDocument.createElement('canvas'), ctx = copy.getContext('2d');
  if (!ctx || !width || !height) return;
  if (copy.width !== width || copy.height !== height) { copy.width = width; copy.height = height; } else ctx.clearRect(0, 0, width, height);
  ctx.drawImage(canvas, 0, 0);
  kept.set(canvas, copy);
}

type Bytes = Uint8ClampedArray<ArrayBuffer>;
/** True: not there yet. */
export type Reading = Generator<true, Bytes | null>;

// ms, then we wait after all. That stops the game until the card has done all it was given, on a busy one for seconds: only for a card
// that never says it is ready.
const PATIENCE = 10000;
const PART = 1 << 19; // bytes that are fetched at a time: all of a HUD at once takes 1.5 ms, and that is a late frame in a game that has none to spare

/** Reads canvases of the page, and our own, one after another. */
export class CanvasReader {
  private card: Card | null = null;
  private usual: SmallCopy;
  private broken = false;

  constructor(private readonly win: Window & typeof globalThis) { this.usual = new SmallCopy(win.document); }

  /** All of it, made this small. RGBA bytes. Null: they can't be read, the canvas has pictures of another site. */
  small(canvas: HTMLCanvasElement, width: number, height: number): Reading {
    const from = pictureOf(canvas);
    return this.read(from, halves(from.width, from.height, width, height));
  }

  /** The top left part of it as it is. */
  part(canvas: HTMLCanvasElement, width: number, height: number): Reading { return this.read(canvas, [[width, height]], false); }

  release(): void {
    this.card?.dispose();
    this.card = null;
  }

  private *read(canvas: HTMLCanvasElement, sizes: ReadonlyArray<readonly [number, number]>, whole = true): Reading {
    if (!this.broken) {
      try {
        const { win } = this, card = (this.card ??= new Card(win)), ready = card.ask(canvas, sizes, whole), from = win.performance.now();
        while (!ready() && win.performance.now() - from < PATIENCE) yield true;
        const pixels = this.card === card ? yield* card.take() : null;
        if (pixels) return pixels;
      } catch (e) {
        if ((e as Error).name === 'SecurityError') return null;
      }
      this.broken = true; // no second graphics context here
      this.release();
    }
    return this.usual.read(canvas, sizes, whole);
  }
}

/** A graphics context of our own. */
class Card {
  private readonly gl: WebGL2RenderingContext;
  private readonly source: WebGLFramebuffer;
  /** One for each part: the browser hands over without a wait only what is fetched first from a buffer, then it asks the card again. */
  private readonly buffers: WebGLBuffer[] = [];
  private readonly steps: Array<{ frame: WebGLFramebuffer; pixels: WebGLRenderbuffer; w: number; h: number }> = [];
  private asked: { w: number; h: number; rows: number; sync: WebGLSync } | null = null;

  constructor(win: Window & typeof globalThis) {
    const gl = new win.OffscreenCanvas(1, 1).getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no context');
    this.gl = gl;
    const texture = gl.createTexture();
    this.source = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture); // stays bound
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.source);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  }

  /** Returns whether it is there. */
  ask(canvas: HTMLCanvasElement, sizes: ReadonlyArray<readonly [number, number]>, whole: boolean): () => boolean {
    const { gl } = this;
    this.forget();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    let [from, fw, fh] = [this.source, canvas.width, canvas.height];
    if (whole) sizes.forEach(([w, h], i) => {
      const { frame } = this.step(i, w, h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame);
      gl.blitFramebuffer(0, 0, fw, fh, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      [from, fw, fh] = [frame, w, h];
    });
    const [w, h] = sizes.at(-1)!;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    const rows = Math.max(1, Math.floor(PART / (w * 4))), parts = Math.ceil(h / rows);
    for (const b of this.buffers.splice(parts)) gl.deleteBuffer(b);
    for (let i = 0; i < parts; i++) {
      const y = i * rows, n = Math.min(rows, h - y);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, (this.buffers[i] ??= gl.createBuffer()));
      gl.bufferData(gl.PIXEL_PACK_BUFFER, w * n * 4, gl.STREAM_READ);
      gl.readPixels(0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) throw new Error('context lost');
    gl.flush();
    this.asked = { w, h, rows, sync };
    return () => gl.isContextLost() || this.asked?.sync !== sync || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED;
  }

  /** A part at a time. */
  *take(): Reading {
    const { gl, asked, buffers } = this;
    if (!asked) return null;
    const pixels = new Uint8ClampedArray(asked.w * asked.h * 4), size = asked.w * asked.rows * 4;
    for (let i = 0, at = 0; at < pixels.length; i++, at += size) {
      if (at) yield true;
      if (this.asked !== asked || gl.isContextLost()) return null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffers[i]!);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels, at, Math.min(size, pixels.length - at));
    }
    this.forget();
    return pixels;
  }

  dispose(): void { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  private forget(): void {
    if (this.asked) this.gl.deleteSync(this.asked.sync);
    this.asked = null;
  }

  private step(i: number, w: number, h: number): { frame: WebGLFramebuffer } {
    const { gl } = this, s = (this.steps[i] ??= { frame: gl.createFramebuffer(), pixels: gl.createRenderbuffer(), w: 0, h: 0 });
    if (s.w === w && s.h === h) return s;
    Object.assign(s, { w, h });
    gl.bindRenderbuffer(gl.RENDERBUFFER, s.pixels);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.frame);
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, s.pixels);
    return s;
  }
}

/** The usual way, with the wait. */
class SmallCopy {
  private steps: CanvasRenderingContext2D[] = [];
  private here: CanvasRenderingContext2D | null = null;

  constructor(private readonly doc: Document) {}

  read(canvas: HTMLCanvasElement, sizes: ReadonlyArray<readonly [number, number]>, whole: boolean): Bytes | null {
    const [w, h] = sizes.at(-1)!;
    try {
      let from = canvas;
      if (whole) sizes.forEach(([x, y], i) => {
        const ctx = (this.steps[i] ??= this.context(false)), own = ctx.canvas;
        if (own.width !== x || own.height !== y) { own.width = x; own.height = y; } else ctx.clearRect(0, 0, x, y);
        ctx.drawImage(from, 0, 0, x, y);
        from = own;
      });
      const here = (this.here ??= this.context(true)); // not read from the last one: the browser would take that off the graphics card
      if (here.canvas.width !== w || here.canvas.height !== h) { here.canvas.width = w; here.canvas.height = h; } else here.clearRect(0, 0, w, h);
      here.drawImage(from, 0, 0);
      return here.getImageData(0, 0, w, h).data as Bytes;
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
