// What a page tells the graphics card in one of its frames is written down instead of being done. Then it is played once for
// each eye, with the page's camera moved there, and again with a new head pose when the page skips a frame.
// The page's own code runs once a frame, so its physics, its timers and its frame limiter notice nothing.

type Fn = (this: any, ...args: never[]) => unknown;
type Methods = Record<string, Fn>;
interface PassRecord { kind: 'beginRenderPass' | 'beginComputePass'; descriptor: GPURenderPassDescriptor & GPUComputePassDescriptor; calls: Call[] }
interface Call { name: string; args: unknown[]; pass?: PassRecord }
type Commands = Call[];
/** Where a write goes and what it brings, all in bytes. */
export interface Write { buffer: GPUBuffer; offset: number; data: Uint8Array<ArrayBuffer> }
type Op =
  | { kind: 'write'; write: Write }
  | { kind: 'submit'; buffers: Array<Commands | GPUCommandBuffer> }
  | { kind: 'once'; act: () => void };

/** Is this the first eye that plays a tape, the last one, or both? */
interface Turn { first: boolean; last: boolean }
/** One pass starts the clock and another one stops it. */
const isWholeFrame = (t: GPURenderPassTimestampWrites): boolean => (t.beginningOfPassWriteIndex === undefined) !== (t.endOfPassWriteIndex === undefined);

const CALLS = Symbol('tab2vr calls'), TEXTURE = Symbol('tab2vr texture'), BUFFERS = Symbol('tab2vr buffers'), TEXTURES = Symbol('tab2vr textures');
type Marked = { [CALLS]?: Call[]; [TEXTURE]?: GPUTexture; [BUFFERS]?: GPUBuffer[]; [TEXTURES]?: GPUTexture[] };
/** A picture that a pass reads as the last frame left it, and the one that takes its place in the next frame. */
interface Older { from: GPUTexture; to: GPUTexture }

// Values of the standard.
const COPY = 0x1 | 0x2, SAMPLED = 0x4, DRAWN = 0x10;
const MAP = 0x3, UNIFORM = 0x40, STORAGE = 0x80;
const CAMERA_SIZE = 16384; // bytes: a camera shares its buffer with the light, not with the world

const isBuffer = (v: unknown): v is BufferSource => ArrayBuffer.isView(v) || v instanceof ArrayBuffer;
/** The page may use the same array for something else before we get to it. */
const keep = (v: unknown): unknown => (Array.isArray(v) ? v.slice() : isBuffer(v) && ArrayBuffer.isView(v) && 'slice' in v ? (v as Uint32Array).slice() : v);
const keepColor = (c: unknown): unknown => (c && typeof c === 'object' && Symbol.iterator in c ? [...(c as Iterable<number>)] : c && { ...c });

function keepPass(d: PassRecord['descriptor'] | undefined): PassRecord['descriptor'] {
  const out = { ...d } as PassRecord['descriptor'];
  if (d?.colorAttachments) {
    out.colorAttachments = [...d.colorAttachments].map((a) => a && ({ ...a, ...(a.clearValue && { clearValue: keepColor(a.clearValue) as GPUColor }) }));
  }
  if (d?.depthStencilAttachment) out.depthStencilAttachment = { ...d.depthStencilAttachment };
  if (d?.timestampWrites) out.timestampWrites = { ...d.timestampWrites };
  return out;
}

/** What a page hands to `writeBuffer`, as bytes of its own. */
export function bytesOf(data: BufferSource, from = 0, size?: number): Uint8Array<ArrayBuffer> {
  const view = ArrayBuffer.isView(data), unit = view && 'BYTES_PER_ELEMENT' in data ? (data as Uint8Array).BYTES_PER_ELEMENT : 1;
  const start = (view ? data.byteOffset : 0) + from * unit;
  const end = size === undefined ? (view ? data.byteOffset : 0) + data.byteLength : start + size * unit;
  return new Uint8Array((view ? data.buffer : data) as ArrayBuffer, start, Math.max(0, end - start)).slice();
}

export interface View { width: number; height: number }

/** Has it the shape of the page's picture, or of a smaller copy of it? */
export function isViewShaped(t: View, view: View): boolean {
  const k = t.width / view.width;
  return Math.abs(t.height - view.height * k) <= 1.5 + 0.004 * t.height;
}

export class Tape {
  readonly ops: Op[] = [];
  /** the page has drawn its picture */
  drawn = false;
  played = false;
  /** also for the last eye */
  finished = false;
  /** pictures from the last frame that it goes on with */
  older: Older[] = [];
  /** what it wants to know when the card is done with this frame */
  readonly after: Array<() => void> = [];

  get writes(): Write[] { return this.ops.flatMap((o) => (o.kind === 'write' ? [o.write] : [])); }
}

export interface TapeListener {
  /** A small write, made while nothing is being recorded. */
  wrote(write: Write): void;
  /** The page has destroyed this buffer. */
  gone(buffer: GPUBuffer): void;
}

/**
 * Stands between the page and WebGPU. Until `start` it only looks at small writes; from `start` to `stop` everything that
 * the page does inside of `record` goes on a tape.
 */
export class Recorder {
  tape: Tape | null = null;
  private device: GPUDevice | null = null;
  private view: View = { width: 1, height: 1 };
  /** The page fills these several times within a frame: every play needs what was in them at that moment. */
  private rewritten = new WeakSet<GPUBuffer>();
  private touched = new Map<GPUBuffer, number>();
  private submits = 0;
  /** What the page has destroyed, but a tape may still need. */
  private doomed: Array<() => void> = [];
  private doomedNow: Array<() => void> = [];
  private readonly raw: { encoder: Methods; render: Methods; compute: Methods; queue: Methods; device: Methods };
  private readonly undo: Array<() => void> = [];
  private readonly undoStart: Array<() => void> = [];

  static supported(win: Window & typeof globalThis): boolean { return 'GPUQueue' in win && 'GPUCommandEncoder' in win; }

  constructor(private readonly win: Window & typeof globalThis, private readonly listener: TapeListener, public history = false) {
    const methods = (c: { prototype: object }): Methods => Object.fromEntries(Object.getOwnPropertyNames(c.prototype)
      .filter((k) => k !== 'constructor' && typeof Object.getOwnPropertyDescriptor(c.prototype, k)!.value === 'function')
      .map((k) => [k, (c.prototype as Methods)[k]!]));
    this.raw = {
      encoder: methods(win.GPUCommandEncoder), render: methods(win.GPURenderPassEncoder), compute: methods(win.GPUComputePassEncoder),
      queue: methods(win.GPUQueue), device: methods(win.GPUDevice),
    };
    const self = this;
    // These things don't say later what they were made of.
    this.replace(this.undo, win.GPUTexture.prototype, 'createView', (own) => function (this: GPUTexture, ...a) {
      const view = own.apply(this, a) as Marked;
      view[TEXTURE] = this;
      return view;
    });
    this.replace(this.undo, win.GPUDevice.prototype, 'createBindGroup', (own) => function (this: GPUDevice, ...a) {
      const group = own.apply(this, a) as Marked;
      const entries = [...(a[0] as unknown as GPUBindGroupDescriptor).entries];
      if (self.history) group[TEXTURES] = entries.flatMap(({ resource: r }) => (r as Marked)[TEXTURE] ?? []);
      group[BUFFERS] = entries.flatMap(({ resource: r }) => (r instanceof win.GPUBuffer ? [r] : 'buffer' in r ? [r.buffer] : []));
      return group;
    });
    this.replace(this.undo, win.GPUDevice.prototype, 'createTexture', (own) => function (this: GPUDevice, d: GPUTextureDescriptor) {
      const copied = self.history && (d.usage & (SAMPLED | DRAWN)) === (SAMPLED | DRAWN) && (d.sampleCount ?? 1) === 1;
      return own.call(this, (copied ? { ...d, usage: d.usage | COPY } : d) as never);
    } as Fn);
    this.replace(this.undo, win.GPUBuffer.prototype, 'destroy', (own) => function (this: GPUBuffer) {
      self.listener.gone(this);
      own.apply(this);
    });
    this.replace(this.undo, win.GPUQueue.prototype, 'writeBuffer', (own) => function (this: GPUQueue, ...a) {
      const [buffer, offset, data, from, size] = a as unknown as Parameters<GPUQueue['writeBuffer']>;
      if (self.write(this, buffer, offset, data as BufferSource, from, size)) return;
      return own.apply(this, a);
    });
  }

  dispose(): void { this.stop(); for (const u of this.undo.splice(0)) u(); }

  /** Changes a method on a prototype until `undo` is run. */
  private replace(undo: Array<() => void>, proto: object, name: string, make: (own: Fn) => Fn): void {
    const d = Object.getOwnPropertyDescriptor(proto, name);
    if (!d || typeof d.value !== 'function') return;
    Object.defineProperty(proto, name, { ...d, value: make(d.value) });
    undo.push(() => { Object.defineProperty(proto, name, d); });
  }

  private write(queue: GPUQueue, buffer: GPUBuffer, offset: number, data: BufferSource, from?: number, size?: number): boolean {
    const bytes = () => ({ buffer, offset, data: bytesOf(data, from, size) });
    const small = !!(buffer.usage & (UNIFORM | STORAGE)) && buffer.size <= CAMERA_SIZE;
    const { tape } = this;
    if (!tape || queue !== this.device?.queue) {
      if (small) this.listener.wrote(bytes());
      return false;
    }
    const at = this.touched.get(buffer);
    if (at !== undefined && at !== this.submits) this.rewritten.add(buffer);
    this.touched.set(buffer, this.submits);
    // Everything from before this frame has been handed over, so what comes first may go straight to the card.
    if (!small && !this.submits && !this.rewritten.has(buffer)) return false;
    const write = bytes(), last = tape.ops.findLast((o) => o.kind !== 'write' || o.write.buffer === buffer);
    if (last?.kind === 'write' && last.write.offset === offset && last.write.data.length === write.data.length) last.write = write; // nobody has seen the one before
    else tape.ops.push({ kind: 'write', write });
    return true;
  }

  /** From here on `record` works for this device. */
  start(device: GPUDevice): void {
    this.stop();
    this.device = device;
    const { win, undoStart: undo, raw } = this, self = this;
    const pass = (kind: PassRecord['kind'], proto: object) => {
      this.replace(undo, win.GPUCommandEncoder.prototype, kind, (own) => function (this: Marked, ...a) {
        const list = this[CALLS];
        if (!list) return own.apply(this, a);
        const record: PassRecord = { kind, descriptor: keepPass(a[0] as never), calls: [] };
        list.push({ name: kind, args: [], pass: record });
        return stand(proto, record.calls, (a[0] as { label?: string } | undefined)?.label);
      });
    };
    pass('beginRenderPass', win.GPURenderPassEncoder.prototype);
    pass('beginComputePass', win.GPUComputePassEncoder.prototype);
    const record = (proto: object, names: string[]) => {
      for (const name of names) this.replace(undo, proto, name, (own) => function (this: Marked, ...a) {
        const list = this[CALLS];
        if (!list) return own.apply(this, a);
        list.push({ name, args: (a as unknown[]).map(keep) });
      });
    };
    record(win.GPUCommandEncoder.prototype, Object.keys(raw.encoder).filter((n) => !/^begin|^finish$/.test(n)));
    record(win.GPURenderPassEncoder.prototype, Object.keys(raw.render));
    record(win.GPUComputePassEncoder.prototype, Object.keys(raw.compute));
    this.replace(undo, win.GPUCommandEncoder.prototype, 'finish', (own) => function (this: Marked, ...a) {
      const list = this[CALLS];
      return list ? stand(win.GPUCommandBuffer.prototype, list, (a[0] as { label?: string } | undefined)?.label) : own.apply(this, a);
    });
    this.replace(undo, win.GPUDevice.prototype, 'createCommandEncoder', (own) => function (this: GPUDevice, ...a) {
      if (!self.tape || this !== self.device) return own.apply(this, a);
      return stand(win.GPUCommandEncoder.prototype, [], (a[0] as { label?: string } | undefined)?.label);
    });
    const queue = win.GPUQueue.prototype;
    this.replace(undo, queue, 'submit', (own) => function (this: GPUQueue, ...a) {
      const buffers = [...(a[0] as unknown as Iterable<GPUCommandBuffer>)].map((b) => (b as Marked)[CALLS] ?? b);
      const { tape } = self;
      if (tape && this === self.device?.queue) {
        tape.ops.push({ kind: 'submit', buffers });
        self.submits++;
        return;
      }
      if (buffers.every((b) => !Array.isArray(b))) return own.apply(this, a);
      self.submit(buffers, { first: true, last: true }); // started inside of a frame, finished after it
    });
    for (const name of ['writeTexture', 'copyExternalImageToTexture']) this.replace(undo, queue, name, (own) => function (this: GPUQueue, ...a) {
      const { tape } = self;
      if (!tape || !self.submits || this !== self.device?.queue) return own.apply(this, a);
      const args = (a as unknown[]).map(keep) as never[];
      tape.ops.push({ kind: 'once', act: () => { own.apply(this, args); } });
    });
    const later = (proto: object, name: string) => this.replace(undo, proto, name, (own) => function (this: unknown, ...a) {
      const { tape } = self;
      if (!tape) return own.apply(this, a);
      return new Promise((resolve, reject) => { tape.after.push(() => { (own.apply(this, a) as Promise<unknown>).then(resolve, reject); }); });
    });
    later(queue, 'onSubmittedWorkDone');
    later(win.GPUBuffer.prototype, 'mapAsync');
    for (const proto of [win.GPUBuffer.prototype, win.GPUTexture.prototype]) this.replace(undo, proto, 'destroy', (own) => function (this: unknown) {
      self.doomedNow.push(() => { own.apply(this); });
    });
  }

  stop(): void {
    for (const u of this.undoStart.splice(0)) u();
    for (const act of [...this.doomed.splice(0), ...this.doomedNow.splice(0)]) act();
    this.device = this.tape = null;
    for (const pictures of this.pasts.values()) for (const t of pictures) t.destroy();
    this.pasts.clear();
    this.rewritten = new WeakSet();
  }

  /** `view`: size of the page's picture. */
  record(view: View, run: () => void): Tape {
    const tape = this.tape = new Tape();
    this.view = view;
    this.submits = 0;
    this.touched.clear();
    const before = this.doomedNow;
    this.doomedNow = [];
    try { run(); } finally { this.tape = null; }
    if (this.history) tape.older = this.olderIn(tape);
    if (tape.drawn) { // the tape before this one won't be played any more
      for (const act of [...this.doomed, ...before]) act();
      this.doomed = this.doomedNow;
      this.doomedNow = [];
    } else this.doomedNow = [...before, ...this.doomedNow];
    return tape;
  }

  /** `data`: the write as this eye needs it. Null: as the page made it. `all`: something else may have been drawn since the last play.
   * `last`: no other eye comes after this one. What the page measures and reads back goes from the first eye to the last.
   * `eye`: whose older pictures it goes on with. */
  play(tape: Tape, data: (w: Write) => Uint8Array<ArrayBuffer> | null, all = true, last = true, eye = ''): void {
    const turn: Turn = { first: !tape.played, last: last && !tape.finished }, { first } = turn;
    this.remember(tape.older, eye, false);
    for (const op of tape.ops) {
      if (op.kind === 'once') { if (first) op.act(); continue; }
      if (op.kind === 'submit') { this.submit(op.buffers, turn); continue; }
      const { write } = op, own = data(write);
      if (own || all || this.rewritten.has(write.buffer)) this.put(write, own ?? write.data);
    }
    this.remember(tape.older, eye, true);
    tape.played = true;
    if (!turn.last) return;
    tape.finished = true;
    for (const act of tape.after.splice(0)) act();
  }

  /** The older pictures of each eye. */
  private readonly pasts = new Map<string, GPUTexture[]>();

  private olderIn(tape: Tape): Older[] {
    const drawn = new Set<GPUTexture>(), out: Older[] = [];
    for (const op of tape.ops) for (const list of op.kind === 'submit' ? op.buffers : []) for (const { pass } of Array.isArray(list) ? list : []) {
      if (pass?.kind !== 'beginRenderPass') continue;
      const targets = [...(pass.descriptor.colorAttachments ?? [])].flatMap((a) => (a && [a.view, a.resolveTarget].flatMap((v) => (v && textureOf(v)) || [])) || []);
      const read = new Set(pass.calls.flatMap((c) => (c.name === 'setBindGroup' && (c.args[1] as Marked | null)?.[TEXTURES]) || []));
      for (const from of read) {
        if (drawn.has(from) || !(from.usage & DRAWN) || !isViewShaped(from, this.view) || out.some((o) => o.from === from)) continue;
        const to = targets.find((t) => t !== from && t.format === from.format && t.width === from.width && t.height === from.height);
        if (to) out.push({ from, to });
      }
      for (const t of targets) drawn.add(t);
    }
    return out;
  }

  /** `after`: the eye has drawn, and keeps its picture for the next time. Before that it gets the one from last time. */
  private remember(older: readonly Older[], eye: string, after: boolean): void {
    if (!older.length) return;
    const encoder = this.raw.device['createCommandEncoder']!.call(this.device) as GPUCommandEncoder, past = this.pasts.get(eye) ?? [];
    this.pasts.set(eye, past);
    older.forEach(({ from, to }, i) => {
      const { width, height, format } = from, fits = past[i]?.width === width && past[i].height === height && past[i].format === format;
      if (!after && !fits) return; // its first picture
      if (!fits) {
        past[i]?.destroy();
        past[i] = this.raw.device['createTexture']!.call(this.device, { size: [width, height], format, usage: COPY } as never) as GPUTexture;
      }
      const copy = this.raw.encoder['copyTextureToTexture']!;
      copy.call(encoder, ...([{ texture: after ? to : past[i]! }, { texture: after ? past[i]! : from }, [width, height]] as never[]));
    });
    this.raw.queue['submit']!.call(this.device!.queue, [this.raw.encoder['finish']!.call(encoder)] as never);
  }

  put({ buffer, offset }: Write, data: Uint8Array<ArrayBuffer>): void {
    this.raw.queue['writeBuffer']!.call(this.device!.queue, ...([buffer, offset, data] as never[]));
  }

  private submit(buffers: Array<Commands | GPUCommandBuffer>, turn: Turn): void {
    const ready = buffers.flatMap((b) => (Array.isArray(b) ? [this.encode(b, turn)] : turn.first ? [b] : []));
    if (ready.length) this.raw.queue['submit']!.call(this.device!.queue, ready as never);
  }

  private encode(calls: Commands, { first, last }: Turn): GPUCommandBuffer {
    const { encoder: raw } = this.raw;
    const encoder = this.raw.device['createCommandEncoder']!.call(this.device) as GPUCommandEncoder;
    for (const { name, args, pass } of calls) {
      if (!pass) {
        if (last || !this.isOnce(name, args)) raw[name]!.apply(encoder, args as never[]);
        continue;
      }
      const settled = this.isSettled(pass);
      if (!first && settled) continue;
      const { timestampWrites: times, ...rest } = pass.descriptor;
      const timed = times && (isWholeFrame(times) && !settled ? (times.beginningOfPassWriteIndex === undefined ? last : first) : first);
      const target = raw[pass.kind]!.call(encoder, (timed ? pass.descriptor : rest) as never);
      const methods = pass.kind === 'beginRenderPass' ? this.raw.render : this.raw.compute;
      for (const c of pass.calls) methods[c.name]!.apply(target, c.args as never[]);
    }
    return raw['finish']!.call(encoder) as GPUCommandBuffer;
  }

  /** The page's own measurements, and buffers that it may be reading by now. */
  private isOnce(name: string, args: unknown[]): boolean {
    return name === 'resolveQuerySet' || name === 'writeTimestamp' || args.some((a) => {
      const b = (a as { buffer?: unknown } | null)?.buffer ?? a;
      return b instanceof this.win.GPUBuffer && !!(b.usage & MAP);
    });
  }

  /** Has this pass done all it had to in the first play? What it draws is then the same for every eye, or adds up. */
  private isSettled({ kind, descriptor: d, calls }: PassRecord): boolean {
    if (kind === 'beginComputePass') return !calls.some((c) => c.name === 'setBindGroup' && (c.args[1] as Marked | null)?.[BUFFERS]?.some((b) => this.cameras.has(b)));
    if ([...(d.colorAttachments ?? [])].some((a) => a && [a.view, a.resolveTarget].some((v) => v && this.fleeting.has(textureOf(v)!)))) return true;
    const sizeOf = (v: GPUTexture | GPUTextureView | undefined) => (v ? textureOf(v) : undefined);
    const colors = [...(d.colorAttachments ?? [])].filter((a) => !!a);
    if (!colors.length) { // a shadow map
      const depth = sizeOf(d.depthStencilAttachment?.view);
      return !!depth && !isViewShaped(depth, this.view);
    }
    return colors.every((a) => { const t = sizeOf(a.view); return a.loadOp === 'load' && !!t && !isViewShaped(t, this.view); });
  }

  /** Pictures of the page's other canvases (a preview in a menu): they are gone once the frame is over. */
  readonly fleeting = new WeakSet<GPUTexture>();
  /** Buffers that hold the page's camera. */
  cameras = new WeakSet<GPUBuffer>();
}

const textureOf = (v: GPUTexture | GPUTextureView): GPUTexture | undefined => ('width' in v ? v : (v as Marked)[TEXTURE]);

/** What the page gets instead of the real thing while it is being recorded. */
function stand(proto: object, calls: Call[], label = ''): object {
  return Object.defineProperties(Object.create(proto), { [CALLS]: { value: calls }, label: { value: label, writable: true } });
}
