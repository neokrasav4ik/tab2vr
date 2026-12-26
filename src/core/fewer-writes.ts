// three.js r185+ (WebGPU) tells the card the numbers of every thing on its own: each changed number by a call of its own, and a list that hundreds
// of things read (lamps, waves, footprints) once for every one of them. In a world of hundreds of things that is thousands of small copies in a
// frame. Here all numbers of a thing go in one piece, and a list lies on the card once, for all that read it.
import type { GpuRenderer } from './webgpu';

interface Range { start: number; count: number }
interface Binding { buffer?: ArrayBufferView | null; uniforms?: readonly unknown[]; updateRanges?: Range[]; isNodeUniformBuffer?: boolean; groupNode?: { shared?: boolean } }
interface Group { bindings: readonly Binding[] }
interface Drawn { bundle?: object | null; getBindings(): readonly Group[] }
interface Data { buffer?: GPUBuffer; groups?: unknown; versions?: unknown }
interface Backend {
  isWebGPUBackend?: boolean;
  device?: GPUDevice;
  get(of: object): Data;
  draw(drawn: Drawn, info: unknown): void;
  beginRender(context: object): void;
  finishRender(context: object): void;
  updateBinding(binding: Binding): void;
  updateBindings(group: Group, all: readonly Group[], key: string, version: number): void;
  destroyUniformBuffer(binding: Binding): void;
}
/** A pass goes to the card when it ends: until then a list that it reads has to stay as it is. */
interface Pass { context: object; open: boolean }
/** One list of the page's, as it lies on the card. */
interface List { gpu: GPUBuffer | null; told: Uint8Array; pass: Pass | null; first: Binding; shared: boolean; clashes: number }
/** One thing's sight of a list. `grouped`: the buffer that its group was made with. */
interface Sight { own: GPUBuffer; list: List | null; grouped: GPUBuffer; turns: number; off: boolean }
interface Slot { group: Group; binding: Binding }

const GIVE_UP = 8; // changes of the buffer after which a thing keeps its own
const NAMES = ['draw', 'beginRender', 'finishRender', 'updateBinding', 'updateBindings', 'destroyUniformBuffer'] as const;
const done = new WeakSet<object>();

const bytes = (v: ArrayBufferView): Uint8Array => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
function alike(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** From the first changed number to the last one: what lies between them has not changed, so it may go along. */
export function inOnePiece(ranges: Range[]): void {
  if (ranges.length < 2) return;
  let from = Infinity, to = 0;
  for (const { start, count } of ranges) { from = Math.min(from, start); to = Math.max(to, start + count); }
  ranges.splice(0, ranges.length, { start: from, count: to - from }); // a new one: three.js uses the others again
}

/** For good: it is right without a headset too, and what is on the card then need not be made anew. */
export function fewerWrites(r: GpuRenderer): void {
  const backend = r.backend as unknown as Backend;
  if (done.has(backend) || !backend.isWebGPUBackend || !backend.device || NAMES.some((k) => typeof backend[k] !== 'function')) return;
  done.add(backend);
  const { device } = backend, lists = new WeakMap<object, List>(), sights = new WeakMap<Binding, Sight>(), plans = new WeakMap<object, readonly Slot[]>();
  const passes: Pass[] = [];
  const { draw, beginRender, finishRender, updateBinding, updateBindings, destroyUniformBuffer } = backend;

  /** Also those within it that broke off. */
  const close = (context: object): void => { if (passes.some((p) => p.context === context)) for (let p; (p = passes.pop());) { p.open = false; if (p.context === context) break; } };

  const listOf = (binding: Binding): List => {
    let list = lists.get(binding.buffer!);
    if (!list) lists.set(binding.buffer!, list = { gpu: null, told: new Uint8Array(0), pass: null, first: binding, shared: false, clashes: 0 });
    return list;
  };
  /** The list on the card is what the page has now. */
  const tell = (list: List, binding: Binding, size: number): void => {
    const now = bytes(binding.buffer!);
    if (list.gpu && alike(list.told, now)) return;
    if (list.gpu && list.pass?.open) { list.gpu = null; list.clashes++; } // what is drawn already in this pass reads the old one
    list.gpu ??= device.createBuffer({ label: 'tab2vr list', size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(list.gpu, 0, now as Uint8Array<ArrayBuffer>);
    list.told = now.slice();
    list.pass = null;
  };
  /** Which buffer the thing reads from now on. False: its own one, and nobody has filled that. */
  const settle = (binding: Binding, sight: Sight): boolean => {
    const data = backend.get(binding), list = listOf(binding);
    if (sight.list !== list) { if (sight.list && ++sight.turns > GIVE_UP) sight.off = true; sight.list = list; }
    if (sight.off || list.clashes > GIVE_UP || binding.buffer!.byteLength > sight.own.size) { data.buffer = sight.own; return false; }
    tell(list, binding, sight.own.size);
    data.buffer = list.gpu!;
    return true;
  };
  const slotsOf = (drawn: Drawn): readonly Slot[] => {
    const all = drawn.getBindings();
    let slots = plans.get(all);
    if (!slots) plans.set(all, slots = all.flatMap((group) => group.bindings
      .filter((b) => b.isNodeUniformBuffer && !b.groupNode?.shared && ArrayBuffer.isView(b.buffer)).map((binding) => ({ group, binding }))));
    return slots;
  };
  /** Before a thing is drawn: its group has to hold the buffer that it is to read. */
  const ready = (drawn: Drawn): void => {
    if (drawn.bundle) return; // the page's own record of a drawing: it is not made anew when a buffer changes
    for (const { group, binding } of slotsOf(drawn)) {
      let sight = sights.get(binding);
      const data = backend.get(binding);
      if (!sight) {
        const list = listOf(binding);
        if (list.first === binding && !list.shared) continue; // nobody else reads it so far
        if (typeof data.buffer?.size !== 'number') continue; // none yet, or the page keeps its numbers on the card in its own way
        list.shared = true;
        sights.set(binding, sight = { own: data.buffer, list, grouped: data.buffer, turns: 0, off: false });
        settle(binding, sight);
      }
      if (sight.list && data.buffer !== sight.own) sight.list.pass = sight.list.pass?.open ? sight.list.pass : passes.at(-1) ?? null;
      if (sight.grouped === data.buffer) continue;
      const held = backend.get(group);
      held.groups = held.versions = undefined; // three.js keeps some for textures that come back: they hold the old buffer
      updateBindings.call(backend, group, drawn.getBindings(), '', 0);
      sight.grouped = data.buffer!;
    }
  };

  const mine: Pick<Backend, 'draw' | 'beginRender' | 'finishRender' | 'updateBinding' | 'destroyUniformBuffer'> = {
    draw(drawn, info) { ready(drawn); draw.call(this, drawn, info); },
    beginRender(context) { close(context); passes.push({ context, open: true }); beginRender.call(this, context); },
    finishRender(context) { finishRender.call(this, context); close(context); },
    updateBinding(binding) {
      if (binding.uniforms) { if (binding.updateRanges) inOnePiece(binding.updateRanges); } else {
        const sight = sights.get(binding);
        if (sight && settle(binding, sight)) return;
      }
      updateBinding.call(this, binding);
    },
    destroyUniformBuffer(binding) {
      const sight = sights.get(binding);
      if (sight) { backend.get(binding).buffer = sight.own; sights.delete(binding); } // others may still read the list
      destroyUniformBuffer.call(this, binding);
    },
  };
  Object.assign(backend, mine);
}
