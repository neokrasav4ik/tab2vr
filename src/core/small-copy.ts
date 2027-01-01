// Looking at what is on a canvas of the page. Its pixels are on the graphics card, and whoever asks for them there waits until the card
// has done all that it was given before, the game's last frame included: up to 10 ms, and a frame of the headset is late. So the card is
// asked to put them aside, and they are fetched when it has. To bring all of a large canvas over takes long, too: it is made small there first.
// Chrome up to 160 waits even then: getBufferSubData asks the graphics process, and that first does all the game has given it, 20 to 170 ms on
// a weak card. So a thread of our own fetches them, and the game does not stand still. Not every page lets us have one: then we fetch them here.

/** What the page draws with a graphics context is gone from its canvas once the frame is over: this is what was on it then. */
const kept = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** How often it has been put aside. */
const times = new WeakMap<HTMLCanvasElement, number>();
export const timesKept = (canvas: HTMLCanvasElement): number => times.get(canvas) ?? 0;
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
  times.set(canvas, timesKept(canvas) + 1);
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
  private aside: Aside | null = null;
  private alone = false; // no thread here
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
    this.aside?.dispose();
    this.aside = null;
    this.card?.dispose();
    this.card = null;
  }

  private *read(canvas: HTMLCanvasElement, sizes: ReadonlyArray<readonly [number, number]>, whole = true): Reading {
    if (!this.broken && !this.alone) {
      try {
        const { win } = this, aside = (this.aside ??= new Aside(win)), answer = aside.ask(canvas, sizes, whole), from = win.performance.now();
        while (answer.pixels === undefined && win.performance.now() - from < PATIENCE) yield true;
        if (answer.pixels) return answer.pixels;
        if (this.aside !== aside) return null; // we have left VR meanwhile
      } catch (e) {
        if ((e as Error).name === 'SecurityError') return null;
      }
      this.alone = true;
      this.aside?.dispose();
      this.aside = null;
    }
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

type Sizes = ReadonlyArray<readonly [number, number]>;

/** A graphics context of our own, it makes canvases small. */
class Shrinker {
  readonly gl: WebGL2RenderingContext;
  private readonly source: WebGLFramebuffer;
  private readonly steps: Array<{ frame: WebGLFramebuffer; pixels: WebGLRenderbuffer; w: number; h: number }> = [];

  constructor(win: Window & typeof globalThis, readonly canvas = new win.OffscreenCanvas(1, 1)) {
    // Not multiplied by their alpha: that is how the pixels are read.
    const gl = canvas.getContext('webgl2', { antialias: false, depth: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no context');
    this.gl = gl;
    const texture = gl.createTexture();
    this.source = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture); // stays bound
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.source);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  }

  /** What is to be read is bound after it, its first row is the top one. */
  shrink(canvas: HTMLCanvasElement, sizes: Sizes, whole: boolean): void {
    const { gl } = this;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    let [from, fw, fh] = [this.source, canvas.width, canvas.height];
    if (whole) sizes.forEach(([w, h], i) => {
      const { frame } = this.step(i, w, h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame);
      gl.blitFramebuffer(0, 0, fw, fh, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      [from, fw, fh] = [frame, w, h];
    });
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
  }

  dispose(): void { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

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

/** The pixels, once they are there. Null: there won't be any. */
interface Answer { pixels?: Bytes | null }

/** A thread of our own fetches them. */
class Aside {
  private readonly small: Shrinker;
  private readonly worker: Worker;
  private readonly url: string;
  private readonly waiting = new Map<number, Answer>();
  private asked = 0;
  private dead = false;

  constructor(private readonly win: Window & typeof globalThis) {
    this.small = new Shrinker(win);
    this.url = win.URL.createObjectURL(new win.Blob([`(${fetching.toString()})()`], { type: 'text/javascript' }));
    try {
      this.worker = new win.Worker(this.url);
      this.worker.onmessage = ({ data: { id, pixels } }: MessageEvent<{ id: number; pixels: Bytes | null }>) => {
        const answer = this.waiting.get(id);
        if (answer) answer.pixels = pixels;
        this.waiting.delete(id);
      };
      this.worker.onerror = (e) => { e.preventDefault(); this.end(); }; // the page's rules may forbid it, that comes later
    } catch (e) {
      this.small.dispose();
      win.URL.revokeObjectURL(this.url);
      throw e;
    }
  }

  ask(canvas: HTMLCanvasElement, sizes: Sizes, whole: boolean): Answer {
    const { small, waiting } = this, { gl, canvas: own } = small, [w, h] = sizes.at(-1)!, answer: Answer = {};
    if (this.dead || gl.isContextLost()) return { pixels: null };
    small.shrink(canvas, sizes, whole);
    // Another size waits for the card, 70 to 150 ms on a busy one, and a HUD is read in two sizes in turn: so it only grows, and what is read is in its top left corner.
    if (own.width < w) own.width = w;
    if (own.height < h) own.height = h;
    const top = own.height;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, w, h, 0, top, w, top - h, gl.COLOR_BUFFER_BIT, gl.NEAREST); // a canvas has its first row at the bottom
    const picture = own.transferToImageBitmap(), id = ++this.asked;
    waiting.clear(); // nobody waits for an earlier one any more
    waiting.set(id, answer);
    this.worker.postMessage({ id, picture, w, h }, [picture]);
    return answer;
  }

  dispose(): void {
    this.end();
    this.worker.terminate();
    this.small.dispose();
    this.win.URL.revokeObjectURL(this.url);
  }

  private end(): void {
    this.dead = true;
    for (const answer of this.waiting.values()) answer.pixels = null;
    this.waiting.clear();
  }
}

/** Runs in the thread, from its text: nothing from outside of it is there. One picture after another, they come in this order. */
function fetching(): void {
  const scope = globalThis as unknown as { onmessage: unknown; postMessage(message: unknown, transfer?: Transferable[]): void };
  let gl: WebGL2RenderingContext | null = null, last: Promise<void> = Promise.resolve();
  const start = (): WebGL2RenderingContext | null => {
    const g = new OffscreenCanvas(1, 1).getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!g) return null;
    const texture = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, texture);
    g.bindFramebuffer(g.READ_FRAMEBUFFER, g.createFramebuffer());
    g.framebufferTexture2D(g.READ_FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, texture, 0);
    g.bindBuffer(g.PIXEL_PACK_BUFFER, g.createBuffer());
    return g;
  };
  const read = async (picture: ImageBitmap, w: number, h: number): Promise<Uint8ClampedArray<ArrayBuffer> | null> => {
    const g = (gl ??= start());
    if (!g) return null;
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, picture);
    picture.close();
    // Still not all at once: the graphics process, too, would stop for it until the card is ready, and the game's next frame with it.
    g.bufferData(g.PIXEL_PACK_BUFFER, w * h * 4, g.STREAM_READ);
    g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, 0);
    const sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return null;
    g.flush();
    // Chrome up to 160 lets the fetching, too, wait behind all that the game has given the card. To wait for the word that it is ready
    // and only then get in line takes twice as long, half a second on a weak card: a head start is enough.
    for (const from = performance.now(); performance.now() - from < 20 && !g.isContextLost() && g.getSyncParameter(sync, g.SYNC_STATUS) !== g.SIGNALED;) await new Promise((done) => setTimeout(done, 2));
    g.deleteSync(sync);
    if (g.isContextLost()) return null;
    const pixels = new Uint8ClampedArray(w * h * 4);
    g.getBufferSubData(g.PIXEL_PACK_BUFFER, 0, pixels);
    return pixels;
  };
  scope.onmessage = ({ data: { id, picture, w, h } }: MessageEvent<{ id: number; picture: ImageBitmap; w: number; h: number }>) => {
    last = last.then(() => read(picture, w, h)).catch(() => null).then((pixels) => { scope.postMessage({ id, pixels }, pixels ? [pixels.buffer] : []); });
  };
}

/** Fetched here. */
class Card {
  private readonly gl: WebGL2RenderingContext;
  /** One for each part: the browser hands over without a wait only what is fetched first from a buffer, then it asks the card again. */
  private readonly buffers: WebGLBuffer[] = [];
  private asked: { w: number; h: number; rows: number; sync: WebGLSync } | null = null;

  constructor(win: Window & typeof globalThis, private readonly small = new Shrinker(win)) { this.gl = small.gl; }

  /** Returns whether it is there. */
  ask(canvas: HTMLCanvasElement, sizes: Sizes, whole: boolean): () => boolean {
    const { gl } = this;
    this.forget();
    this.small.shrink(canvas, sizes, whole);
    const [w, h] = sizes.at(-1)!;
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

  dispose(): void { this.small.dispose(); }

  private forget(): void {
    if (this.asked) this.gl.deleteSync(this.asked.sync);
    this.asked = null;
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
