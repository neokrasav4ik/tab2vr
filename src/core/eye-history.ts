// WebGPU pages whose whole pipeline runs once for each eye: what its effects remember of the last picture (smoother edges, blur of what
// moves) must be the last picture of the same eye. Mixed up, all that is near seems to have moved sideways by the distance of the eyes,
// and is smeared by it.
import { copyPicture, isSummary, type PageTexture } from './eye-memory';
import type { GpuRenderer } from './webgpu';

/** What three.js tells a node before a draw. */
interface Frame { frameId: number; camera: object | null; object: object | null }
interface Updated { type?: string; update?(frame: Frame): unknown; updateAfter?(frame: Frame): unknown }
interface ValueNode { value?: unknown; getUpdateType?(): string }
interface Binding { uniforms?: Array<{ nodeUniform?: { node?: ValueNode } }>; textureNode?: ValueNode & { isStorageTextureNode?: boolean } }
type Bindings = ReadonlyArray<{ bindings: readonly Binding[] }>;
interface Drawn { object?: { isQuadMesh?: boolean }; material?: object; context?: Pass; getBindings(): Bindings; getNodeBuilderState?(): { updateNodes?: readonly Updated[]; updateAfterNodes?: readonly Updated[] } }
interface Pass { textures?: readonly PageTexture[] | null; depthTexture?: PageTexture | null }
interface Backend {
  draw(object: Drawn, info: unknown): void;
  finishRender(pass: Pass): void;
  compute(group: unknown, node: unknown, bindings: Bindings, ...rest: unknown[]): void;
  copyTextureToTexture(from: PageTexture, to: PageTexture, ...rest: unknown[]): void;
  get(of: object): { texture?: GPUTexture };
  device?: GPUDevice;
}
/** A vector or matrix that a shader reads and an effect sets by itself. */
interface Numbers { toArray(): number[]; fromArray(n: readonly number[]): unknown }
interface Kept { from: GPUTexture | null; copies: Array<GPUTexture | undefined> }
type Written = Map<object, readonly PageTexture[] | null>;

const isTexture = (v: unknown): v is PageTexture => !!(v as PageTexture | null)?.isTexture;
const isNumbers = (v: unknown): v is Numbers => typeof v === 'object' && !!v && !isTexture(v) && typeof (v as Numbers).toArray === 'function' && typeof (v as Numbers).fromArray === 'function';
const same = (a: readonly number[] | undefined, b: readonly number[] | undefined): boolean => !!a && !!b && a.length === b.length && a.every((n, i) => n === b[i]);

/**
 * For each eye another object that has everything of this one: what three.js notes about it is noted for that eye.
 * Not made with `Object.create`: the browser gives every object that others inherit from a shape of its own, and with hundreds of
 * things in a scene each with its own, all that three.js and the page do with them takes 3 to 5 times as long.
 */
export class StandIns {
  private readonly known = new WeakMap<object, object[]>();
  of<T extends object>(o: T, eye: number): T {
    let all = this.known.get(o);
    if (!all) this.known.set(o, all = []);
    return (all[eye] ??= new Proxy(o, {})) as T;
  }
}

export class EyeHistory {
  private eye = -1;
  private last = -1;
  /** textures that the page's pipeline draws to, and those that it reads before it has drawn them anew */
  private readonly own = new WeakSet<object>();
  private readonly remembered = new Map<PageTexture, Kept>();
  private readonly written = new Set<PageTexture>();
  private readonly given = new Set<PageTexture>();
  /** What drew a texture last. Many effects have two that change places: the memory of an eye may lie in the other one. */
  private readonly drawnBy = new WeakMap<PageTexture, { by: object; k: number }>();
  /** by eye: what each full-screen step drew to in its last picture and in this one, and all that was drawn. Null: to several. */
  private readonly before: Written[] = [];
  private readonly now: Written[] = [];
  private readonly drew: Array<ReadonlySet<PageTexture>> = [];
  private readonly numbers = new Set<Numbers>();
  /** Those that an effect has set by itself while an eye was drawn. All others are the page's: the same for both eyes, and new in every frame. */
  private readonly ofEyes = new Set<Numbers>();
  private readonly starts = new Map<Numbers, number[]>();
  private readonly ends: Array<Map<Numbers, number[]>> = [];
  private readonly pictures = new WeakMap<object, ValueNode[]>();
  private readonly patched = new WeakSet<object>();
  private readonly standIns = new StandIns();
  /** three.js's frame as a node sees it that keeps something by camera or by object. */
  private told: { of: Frame; frame: Frame } | null = null;
  /** The number of the page's frame: the same for both eyes. */
  private frameId = 0;
  private readonly backend: Backend;
  private readonly restore: Array<() => void> = [];

  constructor(gpu: GpuRenderer) {
    this.backend = gpu.backend as unknown as Backend;
    this.listen();
  }

  /** From here on eye `i` is drawn. */
  begin(i: number, frameId: number): void {
    if (i === 0) this.frameId = frameId;
    const { last } = this, mine = this.ends[i], others = last === i ? undefined : this.ends[last];
    if (mine && others) for (const v of this.ofEyes) {
      const n = mine.get(v), o = others.get(v);
      if (n && !same(n, o) && same(v.toArray(), o)) v.fromArray(n); // not what the page has set since
    }
    this.starts.clear();
    for (const v of this.numbers) if (!this.ofEyes.has(v)) this.starts.set(v, v.toArray());
    this.eye = i;
    this.written.clear();
    this.given.clear();
    this.before[i] = this.now[i] ?? new Map();
    this.now[i] = new Map();
  }

  /** Was it drawn for this eye in its last picture? */
  drewFor(eye: number, t: PageTexture): boolean { return !!this.drew[eye]?.has(t); }

  /** Does it read a picture that every eye has its own one of? */
  remembers(object: object): boolean { return !!this.pictures.get(object)?.some((n) => isTexture(n.value) && this.remembered.has(n.value)); }

  /** They have been drawn for the first eye and serve this one too: no memory of an earlier picture. */
  share(maps: readonly PageTexture[]): void {
    for (const t of maps) {
      this.given.add(t);
      const kept = this.remembered.get(t);
      if (kept) { this.free(kept); this.remembered.delete(t); }
    }
  }

  /** The picture of this eye is finished: keep what it will need again. */
  end(): void {
    const { eye } = this;
    if (eye < 0) return;
    for (const t of this.written) {
      const kept = this.remembered.get(t), texture = kept && this.textureOf(t);
      if (!kept || !texture) continue;
      if (kept.from !== texture) { this.free(kept); kept.from = texture; }
      kept.copies[eye] = copyPicture(this.backend.device!, texture, kept.copies[eye]);
    }
    this.drew[eye] = new Set(this.written);
    for (const [v, was] of this.starts) if (!same(v.toArray(), was)) this.ofEyes.add(v);
    this.ends[eye] = new Map([...this.ofEyes].map((v) => [v, v.toArray()]));
    this.last = eye;
    this.eye = -1;
  }

  dispose(): void {
    for (const f of this.restore.splice(0)) f();
    for (const k of this.remembered.values()) this.free(k);
    this.remembered.clear();
    for (const all of [this.numbers, this.ofEyes, this.starts]) all.clear();
  }

  /** A step is about to read it. Not drawn yet for this eye: it is a memory of an earlier picture, and the other eye's lies there. */
  private reads(t: PageTexture): void {
    if (!this.own.has(t) || this.written.has(t) || this.given.has(t) || isSummary(t)) return;
    this.given.add(t);
    if (!this.remembered.has(t)) { this.remembered.set(t, { from: null, copies: [] }); return; }
    const texture = this.textureOf(t), drawn = this.drawnBy.get(t), from = (drawn && this.before[this.eye]!.get(drawn.by)?.[drawn.k]) ?? t;
    const kept = this.remembered.get(from), copy = kept?.copies[this.eye];
    // Something that is not drawn for every picture (shadows that stand still) is the same for both eyes.
    if (!texture || !copy || !this.drew[this.eye]?.has(from) || kept!.from !== this.textureOf(from)) return;
    if ((['width', 'height', 'format', 'mipLevelCount', 'sampleCount', 'depthOrArrayLayers'] as const).every((k) => copy[k] === texture[k])) copyPicture(this.backend.device!, copy, texture);
  }

  private writes(t: PageTexture): void {
    this.own.add(t);
    this.written.add(t);
  }

  private wrote(by: object, all: readonly PageTexture[]): void {
    const now = this.now[this.eye]!, before = now.get(by);
    if (!all.length) return;
    now.set(by, before === undefined || before?.[0] === all[0] ? all : null);
    all.forEach((t, k) => this.drawnBy.set(t, { by, k }));
  }

  /** Everything that is drawn passes here, with what its shader reads. */
  private listen(): void {
    const { backend } = this, self = this, { draw, finishRender, compute, copyTextureToTexture } = backend;
    const mine: Pick<Backend, 'draw' | 'finishRender' | 'compute' | 'copyTextureToTexture'> = {
      finishRender(pass) {
        finishRender.call(this, pass);
        if (self.eye < 0) return;
        for (const t of pass.textures ?? []) self.writes(t);
        if (pass.depthTexture) self.writes(pass.depthTexture);
      },
      draw(object, info) {
        if (self.eye >= 0) {
          let pictures = self.pictures.get(object);
          if (!pictures) self.pictures.set(object, pictures = self.lookAt(object));
          for (const node of pictures) if (isTexture(node.value)) self.reads(node.value);
          if (object.object?.isQuadMesh && object.material) self.wrote(object.material, object.context?.textures ?? []);
        }
        draw.call(this, object, info);
      },
      compute(group, node, bindings, ...rest) {
        const drawn: PageTexture[] = [];
        if (self.eye >= 0) for (const g of bindings) for (const { textureNode } of g.bindings) if (isTexture(textureNode?.value)) {
          if (textureNode.isStorageTextureNode) drawn.push(textureNode.value); else self.reads(textureNode.value);
        }
        compute.call(this, group, node, bindings, ...rest);
        for (const t of drawn) self.writes(t);
      },
      copyTextureToTexture(from, to, ...rest) {
        if (self.eye >= 0) {
          self.reads(from);
          self.writes(to);
          self.drawnBy.delete(to);
        }
        copyTextureToTexture.call(this, from, to, ...rest);
      },
    };
    Object.assign(backend, mine);
    this.restore.push(() => {
      this.eye = -1; // the page may have put a function of its own over ours meanwhile
      for (const [k, own] of Object.entries({ draw, finishRender, compute, copyTextureToTexture })) if (backend[k as keyof typeof mine] === mine[k as keyof typeof mine]) Object.assign(backend, { [k]: own });
    });
  }

  /** Once for each thing that is drawn. Returns where its shader reads pictures. */
  private lookAt(object: Drawn): ValueNode[] {
    const pictures: ValueNode[] = [], state = object.getNodeBuilderState?.();
    for (const { bindings } of object.getBindings()) for (const { uniforms, textureNode } of bindings) {
      if (textureNode) pictures.push(textureNode);
      if (object.object?.isQuadMesh) for (const { nodeUniform } of uniforms ?? []) {
        const node = nodeUniform?.node, value = node?.value;
        if (isNumbers(value) && (node!.getUpdateType?.() ?? 'none') === 'none') this.numbers.add(value);
      }
    }
    for (const node of [...(state?.updateNodes ?? []), ...(state?.updateAfterNodes ?? [])]) if (node.type === 'VelocityNode' || node.type === 'EventNode') this.patch(node);
    return pictures;
  }

  /**
   * three.js keeps where things and the camera were in the last frame by camera and by object, and takes a new number of the frame for a
   * new frame. For each eye it gets others of these, and figures take their next pose once for both.
   */
  private patch(node: Updated): void {
    if (this.patched.has(node)) return;
    this.patched.add(node);
    const self = this, apart = node.type === 'VelocityNode';
    for (const k of ['update', 'updateAfter'] as const) {
      const own = Object.getOwnPropertyDescriptor(node, k), original = node[k];
      if (typeof original !== 'function') continue;
      const mine = function (this: Updated, frame: Frame): unknown { return original.call(this, self.eye >= 0 ? self.tell(frame, apart) : frame); };
      node[k] = mine;
      this.restore.push(() => { if (node[k] !== mine) return; if (own) Object.defineProperty(node, k, own); else delete node[k]; });
    }
  }

  private tell(frame: Frame, apart: boolean): Frame {
    if (this.told?.of !== frame) {
      const told = Object.create(frame) as Frame;
      for (const k of ['frameId', 'camera', 'object'] as const) Object.defineProperty(told, k, { value: null, writable: true });
      this.told = { of: frame, frame: told };
    }
    const { told: { frame: told }, eye, standIns } = this, { camera, object } = frame;
    told.frameId = this.frameId;
    told.camera = apart && camera ? standIns.of(camera, eye) : camera;
    told.object = apart && object ? standIns.of(object, eye) : object;
    return told;
  }

  private free(k: Kept): void { for (const c of k.copies.splice(0)) c?.destroy(); }

  private textureOf(t: PageTexture): GPUTexture | undefined {
    const { texture } = this.backend.get(t);
    return texture && texture.usage & 1 && texture.usage & 2 ? texture : undefined;
  }
}
