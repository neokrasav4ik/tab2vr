// Pages that draw with WebGPU themselves, without three.js: finds their picture and their camera, and in VR runs their
// drawing once for each eye. `Recorder` keeps what they tell the graphics card, `CameraFinder` knows what of it is the camera.
import { withBox, withWindow } from './eye-frames';
import { add, CameraFinder, lensOfEye, MATRICES, matricesOf, middleOf, raysOf, reaches, rowsOf, scale, sidesOf, UpAxis, vectorOf, type CameraPlaces, type Matrices, type MatrixKind, type PageCamera, type Side, type Spot, type VectorKind } from './gpu-camera';
import { GpuEyes } from './gpu-eyes';
import { GpuRig } from './gpu-rig';
import type { GpuScreen } from './gpu-screen';
import { Recorder, type Tape, type Write } from './gpu-tape';
import type { Log } from './log';
import type { Settings } from './settings';

type Win = Window & typeof globalThis;
interface Kept { write: Write; /** what of the camera is in it, and which one that was */ spots: Spot[]; of: PageCamera | null; misses: number }
interface Eye { camera: PageCamera; matrices: Matrices; /** of its last picture */ before: Matrices | null }

const RECENT = 1000; // ms: a camera that hasn't been seen for so long makes way for another one
const BUFFERS = 64; // whose last contents are kept
const AHEAD = 0.9; // the page's camera moves on before it draws: a little more than the eyes see
const DULL = 30; // looks without finding anything of the camera
const isMatrixKind = (k: Spot['kind']): k is MatrixKind => (MATRICES as readonly string[]).includes(k);

export class GpuPage {
  readonly up = new UpAxis();
  /** What the page last wrote, by buffer and offset: some write their camera only when it moves. */
  private readonly kept = new Map<GPUBuffer, Map<number, Kept>>();
  private readonly canvases = new Map<GPUCanvasContext, GPUCanvasConfiguration>();
  private readonly finder: CameraFinder;
  private best: { camera: PageCamera; key: string; at: number } | null = null;
  private readonly recorder: Recorder;
  private readonly undo: Array<() => void> = [];
  private vr: GpuPageInVr | null = null;

  static supported(win: Win): boolean { return Recorder.supported(win) && 'GPUCanvasContext' in win; }

  /** `history`: see `eyeHistory` in the profile. */
  constructor(private readonly win: Win, private readonly log: Log, known?: CameraPlaces, history = false) {
    this.finder = new CameraFinder(known);
    this.recorder = new Recorder(win, { wrote: (w) => this.wrote(w), gone: (b) => { this.kept.delete(b); } }, history);
    const proto = win.GPUCanvasContext.prototype, { configure, unconfigure, getCurrentTexture } = proto, self = this;
    proto.configure = function (c) {
      configure.call(this, c);
      if (!self.canvases.size) log.info('the page draws with WebGPU without three.js');
      self.canvases.set(this, { ...c });
    };
    proto.unconfigure = function () { self.canvases.delete(this); unconfigure.call(this); };
    proto.getCurrentTexture = function () { 
      const own = self.vr?.canvasTexture(this);
      if (own) return own;
      const texture = getCurrentTexture.call(this);
      if (self.vr) self.recorder.fleeting.add(texture);
      return texture;
    };
    this.undo.push(() => { Object.assign(proto, { configure, unconfigure, getCurrentTexture }); });
  }

  /** The page turned out to be something else. */
  dispose(): void {
    for (const u of this.undo.splice(0)) u();
    this.recorder.dispose();
    this.kept.clear();
    this.canvases.clear();
    this.best = null;
  }

  /** The canvas with the game: the biggest one. */
  get picture(): { context: GPUCanvasContext; canvas: HTMLCanvasElement; config: GPUCanvasConfiguration } | null {
    if (this.vr) return this.vr.picture; // an emulator takes the canvas out of the page
    let found: ReturnType<() => GpuPage['picture']> = null;
    for (const [context, config] of this.canvases) {
      const canvas = context.canvas as HTMLCanvasElement;
      if (!canvas.isConnected) continue;
      if (!found || canvas.width * canvas.height > found.canvas.width * found.canvas.height) found = { context, canvas, config };
    }
    return found;
  }
  get device(): GPUDevice | null { return this.picture?.config.device ?? null; }
  /** Does it draw at all? */
  get drawing(): boolean { return this.canvases.size > 0; }
  /** Is there a world to look around in? */
  get ready(): boolean { return !!this.best && !!this.picture; }
  get camera(): PageCamera | null { return this.best?.camera ?? null; }
  get found(): string[] { return this.finder.found; }

  private static numbers({ data }: Write): Float32Array { return new Float32Array(data.buffer, 0, data.length >> 2); }

  /** Is the player's camera in this? */
  private look(write: Write): void {
    const canvas = this.picture?.canvas;
    if (!canvas) return;
    const seen = this.finder.camera(GpuPage.numbers(write), write.offset / 4, write.buffer.size, canvas.width / canvas.height);
    if (!seen) return;
    const { finder, best } = this, at = this.win.performance.now();
    finder.confirm(seen.key);
    // Mirrors and maps have cameras, too: the one that has been there all along stays.
    if (best && best.key !== seen.key && at - best.at < RECENT && finder.trust(seen.key) <= finder.trust(best.key)) return;
    if (!best) this.log.info('camera found: ' + seen.key);
    this.best = { ...seen, at };
    this.up.add(seen.camera);
  }

  private wrote(write: Write): void {
    this.look(write);
    this.keep(write);
  }

  private keep(write: Write): void {
    const { kept } = this, { buffer, offset } = write;
    const places = kept.get(buffer) ?? new Map<number, Kept>();
    const old = places.get(offset);
    places.set(offset, { write, spots: [], of: null, misses: old?.misses ?? 0 });
    kept.delete(buffer);
    kept.set(buffer, places); // the latest are last
    if (kept.size <= BUFFERS) return;
    for (const b of kept.keys()) if (!this.finder.sizes.has(b.size)) { kept.delete(b); return; }
    kept.delete(kept.keys().next().value!);
  }

  /** Contents from before this frame that have the camera in them and that the page has not written again. */
  private leftovers(tape: Tape, camera: PageCamera, moved: boolean): Kept[] {
    const fresh = new Set(tape.writes.map((w) => w.buffer)), out: Kept[] = [];
    for (const [buffer, places] of this.kept) {
      if (fresh.has(buffer)) continue;
      for (const k of places.values()) {
        if (k.misses > DULL && !this.finder.sizes.has(buffer.size)) continue;
        if (k.of !== camera) {
          k.of = camera;
          k.spots = this.finder.spots(GpuPage.numbers(k.write), k.write.offset / 4, buffer.size, camera, null, !moved);
          k.misses = k.spots.length ? 0 : k.misses + 1;
        }
        if (k.spots.length) out.push(k);
      }
    }
    return out;
  }

  /** The session must be one for WebGPU. */
  enter(session: XRSession, space: XRReferenceSpace, settings: Settings, pitch?: number): GpuPageInVr {
    const { picture, recorder } = this;
    if (!picture) throw new Error('the page has no picture');
    const page: PageInside = {
      win: this.win, log: this.log, picture, recorder,
      look: (tape) => {
        const { best } = this;
        const from = best?.camera ?? null;
        for (const w of tape.writes) this.look(w);
        const camera = this.camera;
        if (!camera) return { camera, spots: new Map(), leftovers: [] };
        const moved = camera !== from, spots = new Map<Write, Spot[]>();
        for (const w of tape.writes) {
          const s = this.finder.spots(GpuPage.numbers(w), w.offset / 4, w.buffer.size, camera, from);
          if (!s.length) continue;
          spots.set(w, s);
          recorder.cameras.add(w.buffer);
        }
        const leftovers = this.leftovers(tape, camera, moved);
        for (const { write } of leftovers) recorder.cameras.add(write.buffer);
        for (const w of tape.writes) if (spots.has(w) || this.finder.sizes.has(w.buffer.size)) this.keep(w);
        return { camera, spots, leftovers };
      },
    };
    this.vr = new GpuPageInVr(page, session, space, new GpuRig(this.up.axis, pitch), settings, () => { this.vr = null; });
    return this.vr;
  }
}

interface Look { camera: PageCamera | null; spots: Map<Write, Spot[]>; leftovers: Kept[] }
interface PageInside { win: Win; log: Log; picture: NonNullable<GpuPage['picture']>; recorder: Recorder; look(tape: Tape): Look }
/** What became of the page's frame: it has drawn, an older picture was drawn again, or there is none yet. */
export type Shown = 'main' | 'repeated' | 'nothing';

export class GpuPageInVr {
  readonly eyes: GpuEyes;
  readonly device: GPUDevice;
  private texture: GPUTexture | null = null;
  private tape: Tape | null = null;
  private seen: Look = { camera: null, spots: new Map(), leftovers: [] };
  private readonly last = new Map<string, Matrices>();
  private readonly unbox: () => void;
  private scale = 0;
  /** the sides of what each eye sees */
  private sight: Side[][] = [];
  /** How many of the page's callbacks the last frame ran. */
  ran = 0;

  constructor(
    private readonly page: PageInside, readonly session: XRSession, readonly space: XRReferenceSpace, readonly rig: GpuRig,
    private readonly settings: Settings, private readonly onLeave: () => void,
  ) {
    const { canvas, config } = page.picture;
    this.device = config.device;
    this.eyes = new GpuEyes(page.win, session, this.device);
    const own = ['clientWidth', 'clientHeight'].map((k) => [k, Object.getOwnPropertyDescriptor(canvas, k)] as const);
    for (const [i, k] of (['clientWidth', 'clientHeight'] as const).entries()) Object.defineProperty(canvas, k, { configurable: true, get: () => this.size[i] });
    this.unbox = () => {
      for (const [k, d] of own) if (d) Object.defineProperty(canvas, k, d); else delete (canvas as unknown as Record<string, unknown>)[k];
    };
    page.recorder.start(this.device);
  }

  get picture(): PageInside['picture'] { return this.page.picture; }

  /** Of the page's canvas, px: as many pixels as an eye has. */
  private get size(): [number, number] {
    const { eyes, settings: { framebufferScale: k } } = this, ratio = this.page.win.devicePixelRatio || 1;
    return [Math.round((eyes.width * k) / ratio), Math.round((eyes.height * k) / ratio)];
  }

  /** The page's picture during its frame. Null: that canvas stays as it is. */
  canvasTexture(context: GPUCanvasContext): GPUTexture | null {
    const { recorder: { tape }, picture: { context: main, canvas, config } } = this.page;
    if (!tape || context !== main) return null;
    tape.drawn = true;
    const { width, height } = canvas;
    if (this.texture?.width !== width || this.texture.height !== height) {
      this.texture?.destroy();
      this.texture = this.device.createTexture({
        size: [Math.max(1, width), Math.max(1, height)], format: config.format, viewFormats: [...(config.viewFormats ?? [])],
        usage: (config.usage ?? GPUTextureUsage.RENDER_ATTACHMENT) | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
    }
    return this.texture;
  }

  /** `run`: the page's own frame. `place`: puts the screen with the menus before the player, once the page's frame is over. */
  frame(pose: XRViewerPose | null | undefined, run: () => number, place: () => GpuScreen | null): Shown {
    const { recorder, picture: { canvas }, look } = this.page;
    this.fit();
    this.lookAhead(pose?.views ?? []);
    const tape = recorder.record(canvas, () => { this.ran = run(); });
    if (tape.drawn) { this.tape = tape; this.seen = look(tape); } else recorder.play(tape, () => null); // what the page prepares while it shows nothing new
    const { tape: shown, seen: { camera, spots, leftovers } } = this;
    const views = pose?.views ?? [];
    if (!shown) {
      const screen = place();
      for (const v of views) this.eyes.show(null, v, screen);
      return 'nothing';
    }
    if (!views.length) { // the page must not wait for the player to put the headset on
      if (tape.drawn) recorder.play(tape, () => null);
      return 'nothing';
    }
    if (camera) this.rig.follow(camera, this.settings);
    const screen = place();
    this.eyes.begin(this.settings.exposure);
    views.forEach((view, i) => {
      const eye = camera && this.eyeOf(camera, view);
      if (eye) for (const { write, spots: s } of leftovers) recorder.put(write, patch(write, s, eye));
      recorder.play(shown, (w) => { const s = eye && spots.get(w); return s ? patch(w, s, eye) : null; }, !i, i === views.length - 1, view.eye);
      this.eyes.show(this.texture, view, screen);
    });
    return tape.drawn ? 'main' : 'repeated';
  }

  /** What the eyes are about to see, from the page's camera as it was in the last frame. */
  private lookAhead(views: readonly XRView[]): void {
    const page = this.seen.camera;
    this.sight = page && this.rig.standing ? views.map((v) => {
      const lens = lensOfEye(v.projectionMatrix, page), eye = this.rig.place(v.transform);
      return sidesOf({ ...eye, ...lens, sx: lens.sx * AHEAD, sy: lens.sy * AHEAD, at: add(eye.at, scale(page.at, -1)) });
    }) : [];
  }

  /** Is any of this box in view? Its middle, from the page's camera, and half its size. Undefined: not known yet. */
  sees(x: number, y: number, z: number, ex: number, ey: number, ez: number): boolean | undefined {
    const { sight } = this;
    return sight.length ? sight.some((sides) => reaches(sides, x, y, z, ex, ey, ez)) : undefined;
  }

  private eyeOf(page: PageCamera, view: XRView): Eye {
    const camera: PageCamera = { ...this.rig.place(view.transform), ...lensOfEye(view.projectionMatrix, page) };
    const matrices = matricesOf(camera), before = this.last.get(view.eye) ?? null;
    this.last.set(view.eye, matrices);
    return { camera, matrices, before };
  }

  /** The page takes the size of its picture from its canvas, or from the window when that changes. */
  private fit(): void {
    const { win, picture: { canvas } } = this.page, [width, height] = this.size;
    if (this.scale === width) return;
    this.scale = width;
    const boxes = canvas.parentElement ? [canvas, canvas.parentElement] : [canvas];
    withWindow(win, width, height, win.devicePixelRatio, () => withBox(boxes, width, height, () => { win.dispatchEvent(new win.Event('resize')); }));
  }

  /** The page draws for itself again. */
  leave(): void {
    const { recorder, win } = this.page;
    try {
      for (const { write } of this.seen.leftovers) recorder.put(write, write.data);
    } finally {
      recorder.stop();
      this.unbox();
      this.onLeave();
      this.eyes.dispose();
      this.texture?.destroy();
      win.dispatchEvent(new win.Event('resize'));
    }
  }
}

/** The page's data with its camera moved to this eye. */
function patch(write: Write, spots: readonly Spot[], eye: Eye): Uint8Array<ArrayBuffer> {
  const data = write.data.slice(), numbers = new Float32Array(data.buffer, 0, data.length >> 2);
  const { camera } = eye, rays = (['right', 'up'] as const).every((k) => spots.some((s) => s.kind === k && s.wide));
  for (const { at, kind, before, wide } of spots) {
    if (kind === 'rows') { rowsOf((eye.before ?? eye.matrices).viewProjection).forEach((v, k) => numbers.set(v, at + k * 4)); continue; }
    if (kind === 'rays') { raysOf(camera).forEach((v, k) => numbers.set(v, at + k * 4)); continue; }
    if (isMatrixKind(kind)) { numbers.set(((before && eye.before) || eye.matrices)[kind], at); continue; }
    numbers.set(rays && kind === 'forward' ? middleOf(camera) : vectorOf(camera, kind as VectorKind), at);
    if (wide) numbers[at + 3] = 1 / (kind === 'right' ? camera.sx : camera.sy);
  }
  return data;
}
