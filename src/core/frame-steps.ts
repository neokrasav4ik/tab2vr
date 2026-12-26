// WebGPU pages that put their picture together with calls of their own: the world into several buffers, then the light, smoother
// edges, glow and colours, one full-screen step after another. The page's frame runs once, and its steps are noted. They are drawn for
// the first eye as the page asks for them, and for the other one after the page's frame, each with the numbers it had.
import type { Matrix4 } from 'three';
import { BlurWidth, type Drawing } from './blur-width';
import { Left, shared, unround, withAreaLimit, withoutLimits, type Detail } from './detail';
import type { Eye } from './eye-pipeline';
import { holdMatrices, withSize } from './eye-pipeline';
import { GpuCanvas, partOf, type Part } from './gpu-canvas';
import { evenLens, boxesOf, withBox, withWindow, standsWith } from './eye-frames';
import { EyeMemory, isSummary, type PageTexture } from './eye-memory';
import { shiftOfLens, type LensMiddle, type Shift } from './lens-middle';
import { eyeLens, EyeNumbers, shiftOf, type Made, type Target } from './eye-numbers';
import { OwnPlace, type Updated } from './own-place';
import type { Material, Mesh, Object3D, PerspectiveCamera, Scene, WebGLRenderer, WebGLRenderTarget } from './three';
import type { GpuRenderer } from './webgpu';

type RenderArgs = Parameters<WebGLRenderer['render']>;
/** A number, matrix or texture that a shader of the page reads. */
interface ValueNode { value: unknown; getUpdateType?(): string }
/** What three.js has bound for a draw: a group of numbers, or a texture. */
interface Binding { uniforms?: Array<{ nodeUniform?: { node?: ValueNode } }>; textureNode?: ValueNode & { isStorageTextureNode?: boolean } }
type Bindings = ReadonlyArray<{ bindings: readonly Binding[] }>;
interface Backend {
  draw(object: { getBindings(): Bindings }, info: unknown): void;
  compute(group: unknown, node: unknown, bindings: Bindings, ...rest: unknown[]): void;
}
interface OutputNode { renderOutput?(toneMapping: number, colorSpace: string): OutputNode }
interface FinishedMaterial { fragmentNode?: OutputNode | null }
interface Computes { compute(...args: unknown[]): unknown; clear(...args: unknown[]): unknown }
interface Color { r: number; g: number; b: number }
/** `value`: as it was, or how the page made it of its camera's matrices. */
interface Reading { node: ValueNode; /** the page's object with that value */ held: unknown; value: unknown; made: Made | null }
interface Step {
  draw(): void;
  /** the same in every frame of the page */
  by: object | null;
  object: Object3D | null;
  camera: PerspectiveCamera | null;
  /** where the page has its camera then */
  home: ArrayLike<number> | null;
  state: State;
  readings: Reading[] | null;
  /** Its shader works with the page's camera, and is given each eye's. */
  aware?: boolean;
  writes: PageTexture[];
  toScreen: boolean;
}

const STATE = ['toneMapping', 'toneMappingExposure', 'outputColorSpace', 'autoClear', 'autoClearColor', 'autoClearDepth', 'autoClearStencil'] as const;
/** How the page has set up its renderer for a step. */
interface State { own: Record<string, unknown>; color: Color; alpha: number; target: WebGLRenderTarget | null; face: number; level: number; mrt: object | null;
  /** QuadMesh gives its material this one only while it is drawn. */
  quad: { material: { vertexNode?: unknown }; vertexNode: unknown } | null;
  /** Many pages draw all their steps with one and the same quad, and only change its material. */
  look: { object: { material: unknown }; material: unknown } | null }

const FEW_DRAWS = 16; // more is a world, not a full-screen step: its numbers stay as they are for the whole frame
const STEADY = 30; // drawn frames in a row: the page skips none
const RETELL = 1000; // ms
const MAX_REPEATS = 5; // more: the page is loading, or the graphics card can't keep up

/** What there is to draw in a world: another number, and there may be things in it whose shaders are not ready. */
export function contentsOf(world: Object3D): number {
  let sum = 0;
  world.traverseVisible((o) => {
    sum = (sum * 31 + o.id) | 0;
    const { material } = o as Mesh;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) sum = (sum * 31 + m.id * 7 + m.version) | 0;
  });
  return sum;
}

interface Copyable { clone(): Copyable; copy(o: Copyable): unknown }
const isTexture = (v: unknown): v is PageTexture => !!(v as PageTexture | null)?.isTexture;
/** drawn on the graphics card, not loaded */
const isPicture = (t: PageTexture & { isRenderTargetTexture?: boolean; isStorageTexture?: boolean }): boolean => !!(t.isRenderTargetTexture || t.isStorageTexture);
const isCopyable = (v: unknown): v is Copyable => typeof v === 'object' && !!v && !isTexture(v) && typeof (v as Copyable).clone === 'function' && typeof (v as Copyable).copy === 'function';

/** Gives a node this value; the returned function takes it back. Vectors and matrices stay the same objects: the page holds on to them. */
export function lend(node: ValueNode, value: unknown): () => void {
  const now = node.value;
  if (isCopyable(now) && isCopyable(value)) {
    const own = now.clone();
    now.copy(value);
    return () => { now.copy(own); };
  }
  node.value = value;
  return () => { node.value = now; };
}

const texturesOf = (target: WebGLRenderTarget | null): PageTexture[] => (target ? [...(target.textures ?? [target.texture]), ...(target.depthTexture ? [target.depthTexture] : [])] as PageTexture[] : []);

export class FrameSteps {
  /** The page's frame is running. */
  running = false;
  private readonly numbers: EyeNumbers;
  private readonly memory: EyeMemory;
  private readonly homes = new OwnPlace();
  readonly blurs: BlurWidth;
  private steps: Step[] = [];
  private eyes: readonly Eye[] = [];
  /** The page only knows lenses that look straight ahead: it draws such a picture, a little larger, and each eye shows its part of it. Null: no need. */
  private even: { parts: Part[]; grow: readonly [number, number] } | null = null;
  /** The page has laid something over its finished picture. */
  private lies = false;
  private target: WebGLRenderTarget | null = null;
  /** The world, or what is seen of it, is being put together. */
  private begun = false;
  private drew = false;
  /** The world has been drawn since the eyes last looked: that view is what the page's memory shows. */
  private saw = false;
  /** Slow pages may draw the world in one frame and only show it in the next one: how they show it. */
  private showing: Step[] = [];
  private skipped = 0;
  /** After many skipped frames: what was in the page's world, and that it is another one now. */
  private contents: string | null = null;
  private dark = false;
  /** Where the page's frame has ended. Between the frames three.js looks at this to prepare the headset's buffer. */
  private left: WebGLRenderTarget | null = null;
  /** the step that is being drawn, for the notes about what it reads */
  private noting: { step: Step; draws: number } | null = null;
  /** textures that the materials of a world read, by scene */
  private readonly ofWorlds = new WeakMap<object, Set<ValueNode>>();
  private readonly known = new WeakSet<object>();
  private readonly finished = new WeakSet<object>();
  /** What the page has been told of its picture. */
  width = 0;
  height = 0;
  /** How sharp the page draws its world. Null: as it does by itself at the size of the eye. */
  detail: Detail | null = null;
  /** The size of an eye, that of the largest picture of the world lately, and of the one in this frame. */
  private eye: readonly [number, number] = [0, 0];
  private seen: readonly [number, number] = [0, 0];
  private shown: readonly [number, number] | null = null;
  /** What the page's limit in pixels leaves of the world, instead of what the page works out. */
  private share = 1;
  /** see `withoutLimits` */
  private readonly shares = new Map<number, number>();
  private readonly limits = new Left();
  private retold = -Infinity;
  /** The page has to be told again. */
  private stale = false;
  /**
   * How large the page has made its canvas since it was told, in pixels. Null: it hasn't said. Pages that look for a size their card can keep up
   * with work it out again in the middle of a frame, from the window on the monitor: that picture has to fill the eye all the same.
   */
  private asked: readonly [number, number] | null = null;
  private telling = false;
  /** What it made of the size of an eye, and when it was last told because it had made something else of its window. */
  private answer: readonly [number, number] | null = null;
  private corrected = -Infinity;
  /** It has made something else of its window, and has not been told since. */
  private astray = false;
  /** The page draws its world smaller than the rest by a limit in pixels. */
  private hasShare = false;
  /** drawn frames since the last skipped one */
  private steady = Infinity;
  private readonly before: HTMLElement[];
  private get boxes(): HTMLElement[] { return boxesOf(this.renderer.domElement, this.before); }
  private readonly restore: Array<() => void> = [];
  private readonly canvas: GpuCanvas;
  /** The page's own lens in this frame. */
  private lens = 1;

  /** `place`: puts the rig where the page's camera is, and tells what the eyes see from there. */
  constructor(
    private readonly win: Window, private readonly renderer: WebGLRenderer, private readonly gpu: GpuRenderer, private readonly render: WebGLRenderer['render'],
    private readonly camera: PerspectiveCamera, private readonly world: () => Scene | null, private readonly place: (what?: 'world' | 'again') => readonly Eye[], private readonly scale: () => number,
    /** The page's own lens, see `HeadCamera.ownLens`. */
    private readonly ownLens: () => number,
    private readonly middle: LensMiddle,
  ) {
    this.numbers = new EyeNumbers(camera);
    this.numbers.pictures = () => this.sizes();
    this.memory = new EyeMemory(gpu);
    this.canvas = new GpuCanvas(renderer, gpu);
    this.blurs = new BlurWidth(renderer.domElement.height);
    const canvas = renderer.domElement;
    this.before = canvas.parentElement ? [canvas, canvas.parentElement] : [canvas];
    this.watchBackend();
    this.watchSize();
    middle.start();
    this.restore.push(() => { middle.stop(); });
    this.restore.unshift(this.blurs.listen(gpu.backend as unknown as Drawing)); // the last to listen is the first to stop
  }

  private watchSize(): void {
    const r = this.renderer as unknown as Record<string, unknown>;
    let ratio = 1, depth = 0; // of before the session: there it is told one pixel to a px
    const watch = (name: string, note: (...args: number[]) => void) => {
      const own = Object.getOwnPropertyDescriptor(r, name), run = r[name] as ((...args: unknown[]) => unknown) | undefined;
      if (!run) return;
      const mine = r[name] = function (this: unknown, ...args: unknown[]) {
        if (!depth) note(...(args as number[]));
        depth++; // it calls the others itself
        try { return run.apply(this, args); } finally { depth--; }
      };
      this.restore.push(() => { if (r[name] !== mine) return; if (own) Object.defineProperty(r, name, own); else delete r[name]; });
    };
    const size = (w: number, h: number) => {
      const [x, y] = [Math.floor(w * ratio), Math.floor(h * ratio)];
      // Between two frames as well: a page that has a sharpness of its own for its menu changes it when a button is pressed. Not one that always answers
      // late, when its window is the monitor's again: to tell it once more would bring the same.
      if (!this.telling && !this.running && !this.answer) return;
      this.asked = x > 1 && y > 1 ? [x, y] : null;
      if (this.telling) { this.answer = this.asked; return; }
      const { asked, answer } = this;
      this.astray = !!asked && !(answer && asked[0] === answer[0] && asked[1] === answer[1]);
    };
    watch('setPixelRatio', (n) => { if (n) ratio = n; });
    watch('setSize', size);
    watch('setDrawingBufferSize', (w, h, n) => { if (n) ratio = n; size(w!, h!); });
  }

  /** Of the page's pictures in this frame, and of its canvas. */
  private *sizes(): Iterable<readonly [number, number]> {
    const known = new Set<string>(), of = this.steps.flatMap(({ state: { target: t } }) => (t ? [[t.width, t.height] as const] : []));
    for (const size of [[this.width, this.height] as const, ...(this.asked ? [this.asked] : []), ...of]) if (!known.has(size.join())) { known.add(size.join()); yield size; }
  }

  /** How large the page believes its canvas to be: as large as it has made it, when its pictures in this frame are of that size and none is of the size it was told. */
  private get canvasSize(): readonly [number, number] {
    const { asked, width, height } = this, told = [width, height] as const;
    if (!asked) return told;
    const made = (w: number, h: number) => this.steps.some(({ state: { target: t } }) => t && Math.abs(t.width - w) < 3 && Math.abs(t.height - h) < 3);
    return made(...asked) && !made(...told) ? asked : told;
  }

  /** Runs the page's frame. Returns what `page` returns. */
  run(target: WebGLRenderTarget, page: () => number): number {
    this.target = target;
    this.fit(target);
    this.numbers.watch(this.saw);
    this.begun = this.drew = this.saw = false;
    this.lens = this.ownLens();
    this.memory.frame();
    const last = this.steps;
    this.steps = [];
    this.running = true;
    const { renderer: r } = this;
    r.setRenderTarget(this.left);
    let ran = 0;
    try {
      withSize(this.renderer as never, this.width, this.height, () => {
        try { ran = page(); } finally { this.numbers.pause(); this.running = false; }
        this.showAtOnce(last);
        if (this.drew) { this.others(); this.seeEven(); }
      });
    } finally {
      if (this.drew) { this.skipped = 0; this.dark = false; this.steady++; } else { this.steps = last; this.steady = 0; }
      this.left = r.getRenderTarget() as WebGLRenderTarget | null;
      r.setRenderTarget(null);
    }
    return ran;
  }

  get drawn(): boolean { return this.drew; }

  /**
   * The page has only shown what it drew before (some move it a little, to seem faster). The head has moved too: this frame counts as skipped,
   * and the world is drawn anew. And a world that would be shown in the next frame is shown now.
   */
  private showAtOnce(last: readonly Step[]): void {
    if (!this.saw) {
      if (!this.drew || !last.some((s) => s.camera)) return;
      this.showing = this.steps.filter((s) => s.toScreen);
      this.drew = false;
    } else if (this.showing.length && !this.steps[this.steps.length - 1]!.toScreen) {
      this.steps = [...this.steps.filter((s) => !s.toScreen), ...this.showing];
      const undo = this.numbers.toEye(0, this.world()), now = this.stateNow(null, this.renderer.getRenderTarget() as WebGLRenderTarget | null);
      try { for (const s of this.showing) this.redraw(0, s); } finally { this.setState(now); undo(); }
      this.drew = true;
    }
  }

  /** A call of the page's renderer. False: it is not a step of the player's picture. */
  takes(args: RenderArgs, toScreen: boolean): boolean {
    const camera = args[1] as PerspectiveCamera;
    if (camera.isPerspectiveCamera && !this.isPlayers(camera)) return false;
    if (!this.saw && !camera.isPerspectiveCamera && !toScreen) return false; // before the world: simulations, and pictures for its materials
    // A page may show its last picture first and then draw the next one in the same frame, from a place further on.
    if (camera.isPerspectiveCamera && !this.saw) this.begun = false;
    this.begin(camera.isPerspectiveCamera ? 'world' : undefined);
    const [object] = args, { renderer: r } = this;
    const target = r.getRenderTarget() as WebGLRenderTarget | null;
    if (toScreen) this.finish(object);
    const state = this.stateNow(object, target);
    const step: Step = {
      draw: () => { this.render.apply(r, args); }, by: state.quad?.material ?? object, object, camera: camera.isPerspectiveCamera ? camera : null, home: camera.isPerspectiveCamera ? camera.matrixWorld.elements.slice() : null, state, readings: [],
      writes: toScreen ? [] : texturesOf(target), toScreen,
    };
    this.live(step);
    if (toScreen) this.drew = true;
    if (step.camera) {
      this.saw = true;
      const [w, h] = target ? [target.width, target.height] : [this.width, this.height];
      if (!this.shown || w * h > this.shown[0] * this.shown[1]) this.shown = [w, h];
    }
    return true;
  }

  /**
   * The page has skipped a frame: its last steps again, from where the head is now. Darkness when there are none yet: it is still loading.
   * A page that skips many may be loading. As soon as its world is another one, there is only darkness until the page draws again:
   * all the new shaders would be prepared at once.
   */
  repeat(target: WebGLRenderTarget, clear: () => void): boolean {
    this.target = target;
    const dark = () => { this.eyes = this.place(); this.eyes.forEach((_, i) => this.toScreen(i, clear)); };
    if (!this.steps.length) { dark(); return true; }
    this.numbers.skipped();
    if (++this.skipped >= MAX_REPEATS) {
      const contents = this.dark ? null : this.steps.filter((s) => s.camera && s.object).map((s) => contentsOf(s.object!)).join();
      if (this.skipped === MAX_REPEATS) this.contents = contents;
      else if (contents !== this.contents) this.dark = true;
      if (this.dark) { dark(); return true; }
    }
    this.begun = false;
    this.memory.again(!this.saw);
    if (this.saw) this.numbers.again(); else this.numbers.same();
    this.begin('again');
    this.saw = this.steps.some((s) => s.camera);
    withSize(this.renderer as never, this.width, this.height, () => { this.eyes.forEach((_, i) => this.again(i)); });
    return true;
  }

  dispose(): void {
    this.renderer.setRenderTarget(this.left);
    for (const f of this.restore.splice(0)) f();
    this.numbers.dispose();
    this.memory.dispose();
    this.homes.dispose();
    this.canvas.dispose();
    this.steps = [];
  }

  /** After the session, when three.js has its canvas back: the page takes the size of its window again. */
  leave(): void { this.win.dispatchEvent(new (this.win as Window & typeof globalThis).Event('resize')); }

  /** On its way to the screen three.js turns the page's light into the colours of a screen. The headset's buffer takes the numbers as they are. */
  private finish(object: Object3D): void {
    const { toneMapping, outputColorSpace } = this.gpu, material = (object as Mesh).material as unknown as FinishedMaterial | undefined;
    const node = material?.fragmentNode;
    if (!node?.renderOutput || this.finished.has(node) || (toneMapping === 0 && outputColorSpace === 'srgb-linear')) return;
    const own = node, done = node.renderOutput(toneMapping, outputColorSpace);
    this.finished.add(done);
    Object.assign(material!, { fragmentNode: done, needsUpdate: true });
    this.restore.push(() => { if (material!.fragmentNode === done) Object.assign(material!, { fragmentNode: own, needsUpdate: true }); });
  }

  private isPlayers(camera: PerspectiveCamera): boolean { return camera === this.camera || standsWith(camera, this.camera); }

  /**
   * The page is told its size. Its buffers are empty then, and if it skips the frame there is nothing to show: a page that
   * skips some gets another size right after one of those.
   */
  private fit(target: WebGLRenderTarget): void {
    // Some set it in every frame: they are not told every time, or they would make their buffers anew all the time. Others set it once, and wait to be told.
    const now = this.win.performance.now();
    if (this.astray && now - this.corrected >= RETELL) { this.corrected = now; this.stale = true; }
    const eye = [target.width, target.height].map((n, k) => Math.round(n * this.scale() * (this.even?.grow[k] ?? 1))) as [number, number], { scale = 1, free = false } = this.detail?.told ?? {};
    const { size, share } = free && this.hasShare ? shared(scale, this.detail!.own) : { size: scale, share: 1 };
    const [width, height] = eye.map((n) => (free ? unround(n * size) : Math.round(n * size))) as [number, number], other = eye.some((n, i) => n !== this.eye[i]);
    if (!other && width === this.width && height === this.height && share === this.share && !this.stale) return;
    if (!other && this.steady > 0 && this.steady < STEADY) return;
    this.eye = eye;
    this.share = share;
    this.stale = false;
    this.resize(width, height, free, other);
  }

  private resize(width: number, height: number, free: boolean, anew: boolean): void {
    this.width = width;
    this.height = height;
    this.steps = []; // the buffers they were for are gone
    if (anew) this.showing = [];
    const { Math: math } = this.win as Window & typeof globalThis, tell = () => this.leave();
    this.asked = this.answer = null;
    this.astray = false;
    this.telling = true;
    try { withBox(this.boxes, width, height, () => withWindow(this.win, width, height, 1, () => withSize(this.renderer as never, width, height, () => {
      if (free) withoutLimits(math, [width, height], tell, this.share, this.shares, this.limits); else this.hasShare = withAreaLimit(math, width * height, null, tell, this.limits) || (this.hasShare && !anew);
    }))); } finally { this.telling = false; }
  }

  /** After a frame: the page may have to draw larger or smaller from the next one on. */
  tune(period: number, now: number): void {
    const { shown, eye: [width, height] } = this;
    this.shown = null;
    if (this.stale) return; // a picture for the monitor's window tells nothing about the eye's
    if (shown) this.seen = shown;
    const { detail, seen: [w, h] } = this, sharp = Math.sqrt((w * h) / (width * height));
    if (!detail) return;
    // Pages work out their size again for reasons of their own, and nobody has lifted their limit then.
    if (shown && this.hasShare && detail.told.free && this.share > detail.own * 1.05 && Math.abs(w / (this.width * detail.own) - 1) < 0.02) {
      if (now - this.retold < RETELL) return;
      this.retold = now;
      this.stale = true;
      return;
    }
    detail.frame(sharp, h && (w / h) * (height / width), period, now);
  }

  private begin(what?: 'world' | 'again'): void {
    if (this.begun) return;
    this.begun = true;
    this.eyes = this.look(what);
    this.eyes.forEach((e, i) => this.numbers.look(i, e.matrixWorld, e.projectionMatrix));
    this.memory.begin(0);
  }

  private look(what?: 'world' | 'again'): readonly Eye[] {
    const eyes = this.place(what), { even } = this;
    if (!even) return eyes;
    even.parts = eyes.map((e) => partOf(e.projectionMatrix));
    return eyes.map((e) => ({ matrixWorld: e.matrixWorld, projectionMatrix: evenLens(e.projectionMatrix.clone(), e.projectionMatrix) }));
  }

  /** From the next frame on. What the page lays over its finished picture would not go through the part: such a page keeps its lenses. */
  private seeEven(): void {
    const shown = this.steps.filter((s) => s.toScreen).length;
    if (shown > 1) { this.lies = true; this.even = null; }
    if (this.even || this.lies || !this.numbers.evenOnly || !this.eyes.length || shown !== 1) return;
    const off = [8, 9].map((k) => 1 + Math.max(...this.eyes.map((e) => Math.abs(e.projectionMatrix.elements[k]!)))) as [number, number];
    if (off[0] > 1.001 || off[1] > 1.001) this.even = { parts: [], grow: off };
  }

  /** Draws it for the first eye, in the middle of the page's frame. */
  private live(step: Step): void {
    this.readsOfWorld(step);
    const outer = this.noting;
    this.noting = { step, draws: 0 };
    const back = this.numbers.toEye(0, this.world());
    this.blurs.look(this.height, this.eyes[0]!.projectionMatrix, this.lens);
    // For the other eye the width of a blur is among the numbers that the step had.
    try { this.blurs.during(step.object, () => { this.drawFor(0, step); }); } finally {
      back();
      if (step.readings && this.noting.draws > FEW_DRAWS) step.readings = null;
      this.noting = outer;
    }
    this.memory.wrote(step.writes, step.by);
    this.steps.push(step);
  }

  private others(): void {
    this.memory.end();
    for (let i = 1; i < this.eyes.length; i++) this.again(i);
  }

  /** All steps for eye `i`. */
  private again(i: number): void {
    this.memory.begin(i);
    const back = this.numbers.toEye(i, this.world());
    const now = this.stateNow(null, this.renderer.getRenderTarget() as WebGLRenderTarget | null);
    try {
      for (const step of this.steps) {
        if (i && step.writes.length && step.writes.every(isSummary)) continue;
        this.redraw(i, step);
        this.memory.wrote(step.writes, step.by);
      }
    } finally {
      this.setState(now);
      back();
    }
    this.memory.end();
  }

  /** With the numbers it had when the page asked for it. */
  private redraw(i: number, step: Step): void {
    this.readsOfWorld(step);
    for (const { value } of step.readings ?? []) if (isTexture(value)) this.memory.reads(value);
    this.setState(step.state);
    const undo = (step.readings ?? []).map(({ node, held, value, made }) => {
      const { value: now } = node;
      node.value = held; // some nodes hold another object by now, which is not ours to write to
      const back = made ? this.numbers.lend(held as Target, this.numbers.valueFor(made, i)) : lend(node, value);
      return () => { back(); node.value = now; };
    });
    try { this.drawFor(i, step); } finally { for (const f of undo.reverse()) f(); }
  }

  private drawFor(i: number, step: Step): void {
    const eye = this.eyes[i]!, { camera } = step;
    const back = camera ? this.through(camera, eye) : null;
    const { quad: sheet, look } = step.state, quad = sheet?.material, own = quad?.vertexNode, worn = look?.object.material;
    const draw = camera || !step.object ? step.draw : () => { this.middle.during(() => this.shiftOf(i, step), step.draw); };
    if (look) look.object.material = look.material;
    if (quad) quad.vertexNode = step.state.quad!.vertexNode;
    try { if (step.toScreen) this.toScreen(i, draw, step); else if (camera) this.homes.during(camera, step.home!, () => { this.apart(step.draw); }); else this.apart(draw); } finally { if (quad) quad.vertexNode = own; if (look) look.object.material = worn; back?.(); }
  }

  /** For a finishing touch on the whole picture: drops, dark corners. Asked when its shader is about to run, and what it reads is known. */
  private shiftOf(i: number, step: Step): Shift | null {
    if (step.aware || !step.readings) return null;
    const { target } = step.state, { width, height } = target && !step.toScreen ? target : this.painted ?? this;
    // Pages that make a small picture and enlarge it at the end may put these on the small one.
    return width >= 256 && Math.abs(width * this.height - height * this.width) <= this.width + this.height + width + height ? shiftOfLens(this.eyes[i]!.projectionMatrix.elements, width, height) : null;
  }

  /** The camera looks through an eye, with the page's depth and its shift by a part of a pixel. */
  private through(camera: PerspectiveCamera, eye: Eye): () => void {
    const { matrixWorld, matrixWorldInverse, projectionMatrix, projectionMatrixInverse } = camera;
    const all = [matrixWorld, matrixWorldInverse, projectionMatrix, projectionMatrixInverse], saved = all.map((m) => m.elements.slice());
    const set = (m: Matrix4, from: ArrayLike<number>) => { for (let k = 0; k < 16; k++) m.elements[k] = from[k]!; };
    const lens = eyeLens(eye.projectionMatrix.clone(), eye.projectionMatrix, projectionMatrix, shiftOf(projectionMatrix));
    set(matrixWorld, eye.matrixWorld.elements);
    set(matrixWorldInverse, eye.matrixWorld.clone().invert().elements);
    set(projectionMatrix, lens.elements);
    set(projectionMatrixInverse, lens.invert().elements);
    const letGo = holdMatrices(camera);
    return () => {
      const asked = letGo();
      all.forEach((m, k) => set(m, saved[k]!));
      if (asked) camera.updateProjectionMatrix();
    };
  }

  /** Draws with the headset itself out of three.js's sight. */
  private apart(draw: () => void): void {
    const { gpu, renderer: r } = this, { enabled } = r.xr, output = gpu.getOutputRenderTarget();
    r.xr.enabled = false;
    gpu.setOutputRenderTarget(null);
    try { draw(); } finally {
      gpu.setOutputRenderTarget(output);
      r.xr.enabled = enabled;
    }
  }

  /** What the last step for the screen is drawn into: the eye itself, or a canvas as large as the page believes. */
  private painted: { width: number; height: number } | null = null;

  private toScreen(i: number, draw: () => void, step?: Step): void {
    const r = this.renderer, target = this.target!, { depthBuffer } = target, previous = r.getRenderTarget();
    Object.assign(target, { samples: 0, depthBuffer: false }); // no samples until the end of the frame, as in EyePipeline
    r.setRenderTarget(target, i);
    // Only the first one: what follows lies over the picture that is in the eye by then.
    const { canvas } = this, [width, height] = this.canvasSize, object = step?.object, first = object && (this.steps.find((s) => s.toScreen) ?? step) === step;
    const paint = () => { this.apart(object ? () => canvas.watch(object, draw) : draw); };
    try {
      const part = first ? this.even?.parts[i] : undefined, own = !!part || (first && (width !== target.width || height !== target.height) && canvas.wanted(object));
      this.painted = own ? { width, height } : target;
      if (own) canvas.draw(target, i, width, height, paint, part); else paint();
    } finally {
      target.depthBuffer = depthBuffer;
      r.setRenderTarget(previous);
    }
  }

  private stateNow(object: Object3D | null, target: WebGLRenderTarget | null): State {
    const r = this.renderer as unknown as Record<string, unknown>, m = (object as Mesh | null)?.material as (Material & { vertexNode?: unknown }) | undefined;
    const color: Color = { r: 0, g: 0, b: 0 };
    this.renderer.getClearColor({ copy: ({ r, g, b }: Color) => Object.assign(color, { r, g, b }) } as never);
    return {
      color, alpha: this.renderer.getClearAlpha(), own: Object.fromEntries(STATE.map((k) => [k, r[k]])), target, face: this.renderer.getActiveCubeFace(), level: this.renderer.getActiveMipmapLevel(), mrt: this.gpu.getMRT(),
      quad: m && !Array.isArray(m) && 'vertexNode' in m ? { material: m, vertexNode: m.vertexNode } : null,
      look: m ? { object: object as unknown as { material: unknown }, material: m } : null,
    };
  }

  private setState({ own, color, alpha, target, face, level, mrt }: State): void {
    Object.assign(this.renderer, own);
    this.renderer.setClearColor({ isColor: true, ...color } as never, alpha);
    this.renderer.setRenderTarget(target, face, level);
    this.gpu.setMRT(mrt);
  }

  /** Reflections in the world may come from the picture of the frame before. */
  private readsOfWorld(step: Step): void { if (step.camera && step.object) for (const n of this.ofWorlds.get(step.object) ?? []) this.reads(n); }

  private reads(node: ValueNode): void { if (isTexture(node.value)) this.memory.reads(node.value); }

  /** Everything that is drawn passes here, with what its shader reads. */
  private watchBackend(): void {
    const backend = this.gpu.backend as unknown as Backend, r = this.renderer as unknown as Computes;
    const { draw, compute } = backend, own = (['compute', 'clear'] as const).map((k) => [k, Object.getOwnPropertyDescriptor(r, k)] as const), { compute: original, clear } = r;
    let over = false;
    const self = this;
    backend.draw = function (this: Backend, object, info) {
      if (!over && self.noting) self.noteDraw(object);
      draw.call(this, object, info);
    };
    backend.compute = function (this: Backend, group, node, bindings, ...rest) {
      if (!over && self.noting) self.noteBindings(bindings);
      compute.call(this, group, node, bindings, ...rest);
    };
    const mine = [backend.draw, backend.compute] as const;
    r.compute = function (this: Computes, ...args: unknown[]) {
      return !over && self.running && self.saw && !self.noting ? self.computes(() => original.apply(r, args), args[0] as object) : original.apply(this, args);
    };
    r.clear = function (this: Computes, ...args: unknown[]) {
      const target = self.renderer.getRenderTarget() as WebGLRenderTarget | null;
      if (over || !self.running || !self.saw || self.noting || !target) return clear.apply(this, args);
      self.live({ draw: () => { clear.apply(r, args); }, by: null, object: null, camera: null, home: null, state: self.stateNow(null, target), readings: [], writes: texturesOf(target), toScreen: false });
    };
    this.restore.push(() => {
      over = true; // the page may have put a function of its own over ours meanwhile
      if (backend.draw === mine[0]) backend.draw = draw;
      if (backend.compute === mine[1]) backend.compute = compute;
      for (const [k, d] of own) if (d) Object.defineProperty(r, k, d); else delete (r as Partial<Computes>)[k];
    });
  }

  /** Work on the picture (glow) is a step like the others; a simulation is only done once. */
  private computes(run: () => unknown, by: object): unknown {
    let result: unknown;
    const step: Step = { draw: () => { result = run(); }, by, object: null, camera: null, home: null, state: this.stateNow(null, this.renderer.getRenderTarget() as WebGLRenderTarget | null), readings: [], writes: [], toScreen: false };
    this.live(step);
    if (!step.readings?.some(({ value }) => isTexture(value) && this.memory.draws(value))) this.steps.pop();
    return result;
  }

  private noteDraw(object: { getBindings(): Bindings }): void {
    const { step, draws } = this.noting!;
    this.noting!.draws++;
    if (step.camera) { // a world: only its textures, once for each object
      if (draws <= FEW_DRAWS) this.noteBindings(object.getBindings());
      if (this.known.has(object)) return;
      this.known.add(object);
      const scene = (object as unknown as { scene: object }).scene;
      let all = this.ofWorlds.get(scene);
      if (!all) this.ofWorlds.set(scene, all = new Set());
      for (const g of object.getBindings()) for (const { textureNode, uniforms } of g.bindings) {
        if (textureNode && isTexture(textureNode.value) && isPicture(textureNode.value)) all.add(textureNode);
        for (const { nodeUniform } of uniforms ?? []) if (nodeUniform?.node) { this.numbers.seen(nodeUniform.node.value); this.homes.watch(nodeUniform.node as Updated); }
      }
    } else if (draws <= FEW_DRAWS) this.noteBindings(object.getBindings());
  }

  private noteBindings(groups: Bindings): void {
    const { step } = this.noting!;
    for (const { bindings } of groups) for (const { uniforms, textureNode } of bindings) {
      if (textureNode) {
        this.reads(textureNode);
        this.note(textureNode);
        if (textureNode.isStorageTextureNode && isTexture(textureNode.value) && !step.writes.includes(textureNode.value)) step.writes.push(textureNode.value);
      }
      for (const { nodeUniform } of uniforms ?? []) if (nodeUniform?.node) { this.numbers.seen(nodeUniform.node.value, !step.camera); this.note(nodeUniform.node); }
    }
  }

  private note(node: ValueNode): void {
    const { step } = this.noting!, { value } = node;
    step.aware ||= this.numbers.owns(value) || !!this.numbers.madeOf(value);
    if (!step.readings || value === undefined || value === null || step.readings.some((r) => r.node === node)) return;
    // three.js or the page sets it for each draw (with a texture it is only how that lies)
    if ((!isTexture(value) && (node.getUpdateType?.() ?? 'none') !== 'none') || this.numbers.owns(value)) return;
    if (typeof value === 'object' && !isTexture(value) && !isCopyable(value)) return; // buffers
    step.readings.push({ node, held: value, value: isCopyable(value) ? value.clone() : value, made: this.numbers.madeOf(value) });
  }
}
