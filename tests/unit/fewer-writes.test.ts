import { beforeAll, expect, it } from 'vitest';
import { fewerWrites, inOnePiece } from '../../src/core/fewer-writes';
import type { GpuRenderer } from '../../src/core/webgpu';

beforeAll(() => { Object.assign(globalThis, { GPUBufferUsage: { UNIFORM: 64, COPY_DST: 8 } }); });

interface Buffer { size: number; now: number[] }
/** A card that does what it is told when a pass ends, and a renderer that treats bindings the way three.js does. */
function card() {
  const data = new Map<object, Record<string, any>>(), seen: number[][] = [], tally = { writes: 0, groups: 0, destroyed: [] as Buffer[] };
  let queued: Array<() => void> = [];
  const stack: Array<Array<Buffer>> = [];
  const make = (size: number): Buffer => ({ size, now: [] });
  const backend: any = {
    isWebGPUBackend: true,
    device: { createBuffer: ({ size }: { size: number }) => make(size), queue: { writeBuffer(to: Buffer, _at: number, from: Uint8Array) { tally.writes++; to.now = [...new Float32Array(from.slice().buffer)]; } } },
    get(o: object) { let d = data.get(o); if (!d) data.set(o, d = {}); return d; },
    updateBindings(group: any) { tally.groups++; backend.get(group).group = group.bindings.map((b: object) => backend.get(b).buffer); },
    updateBinding(b: any) { tally.writes++; backend.get(b).buffer.now = [...b.buffer]; },
    destroyUniformBuffer(b: object) { tally.destroyed.push(backend.get(b).buffer); data.delete(b); },
    beginRender() { stack.push([]); },
    draw(drawn: any) { for (const g of drawn.getBindings()) stack.at(-1)!.push(...backend.get(g).group); },
    finishRender() { for (const b of stack.pop()!) queued.push(() => seen.push([...b.now])); queued.forEach((f) => f()); queued = []; },
  };
  const thing = (list: () => Float32Array) => {
    const binding = { isNodeUniformBuffer: true, get buffer() { return list(); } }, all = [{ bindings: [binding] }];
    backend.get(binding).buffer = make(list().byteLength);
    backend.updateBindings(all[0]);
    return { binding, draw: () => { backend.updateBinding(binding); backend.draw({ getBindings: () => all }, null); } };
  };
  const pass = (f: () => void): number[][] => { const c = {}; seen.length = 0; backend.beginRender(c); f(); backend.finishRender(c); return [...seen]; };
  return { backend, tally, thing, pass };
}
const install = (backend: object) => { fewerWrites({ backend } as unknown as GpuRenderer); fewerWrites({ backend } as unknown as GpuRenderer); };

it('changed numbers go in one piece, and three.js\'s own notes of them stay', () => {
  const a = { start: 8, count: 4 }, b = { start: 2, count: 1 }, ranges = [a, b, { start: 20, count: 3 }];
  inOnePiece(ranges);
  expect(ranges).toEqual([{ start: 2, count: 21 }]);
  expect([a, b]).toEqual([{ start: 8, count: 4 }, { start: 2, count: 1 }]);
});

it('a list that many things read is told once a frame', () => {
  const { backend, tally, thing, pass } = card(), list = new Float32Array([1, 2]), things = Array.from({ length: 50 }, () => thing(() => list));
  install(backend);
  const all = () => things.forEach((t) => t.draw());
  pass(all); pass(all);
  tally.writes = tally.groups = 0;
  for (let i = 0; i < 5; i++) { list[0] = 10 + i; expect(pass(all)).toEqual(things.map(() => [10 + i, 2])); }
  expect(tally).toMatchObject({ writes: 5, groups: 0 });
  pass(all);
  expect(tally.writes, 'nothing has changed').toBe(5);
});

it('a list that changes in the middle of a pass is right for each thing', () => {
  const { backend, thing, pass } = card(), list = new Float32Array([1]), things = Array.from({ length: 4 }, () => thing(() => list));
  install(backend);
  for (let i = 1; i < 30; i++) expect(pass(() => things.forEach((t, k) => { list[0] = i * 10 + k; t.draw(); }))).toEqual(things.map((_, k) => [i * 10 + k]));
  const within = pass(() => { list[0] = 1; things[0]!.draw(); const inner = {}; backend.beginRender(inner); list[0] = 2; things[1]!.draw(); backend.finishRender(inner); things[2]!.draw(); });
  expect(within).toEqual([[2], [1], [2]]);
});

it('a thing whose list is another each time, and one that goes away', () => {
  const { backend, tally, thing, pass } = card(), lists = [new Float32Array([1]), new Float32Array([2])];
  let k = 0;
  const a = thing(() => lists[k]!), b = thing(() => lists[0]!), c = thing(() => lists[1]!), own = backend.get(a.binding).buffer;
  install(backend);
  for (let i = 0; i < 40; i++) { k = i % 2; expect(pass(() => { a.draw(); b.draw(); c.draw(); })).toEqual([[k + 1], [1], [2]]); }
  tally.groups = 0;
  k = 0; pass(() => a.draw());
  expect(tally.groups).toBe(0);
  backend.destroyUniformBuffer(a.binding);
  backend.destroyUniformBuffer(b.binding);
  expect(tally.destroyed[0]).toBe(own);
  expect(pass(() => c.draw())).toEqual([[2]]);
});

// A game puts the numbers of many things in one large buffer: what three.js then holds for a thing is the game's own note of a place in it.
it('a page that keeps the numbers of its things on the card in its own way is left alone', () => {
  const { backend, tally, thing, pass } = card(), list = new Float32Array([1]), things = Array.from({ length: 3 }, () => thing(() => list));
  const places = things.map(({ binding }) => (backend.get(binding).buffer = { at: 0, bytes: 4, now: [1] }));
  things.forEach((t) => { backend.updateBindings({ bindings: [t.binding] }); });
  const { createBuffer } = backend.device;
  backend.device.createBuffer = (d: { size?: number }) => { if (typeof d.size !== 'number') throw new TypeError('size'); return createBuffer(d); };
  install(backend);
  tally.groups = 0;
  for (let i = 1; i < 4; i++) { list[0] = i; pass(() => things.forEach((t) => t.draw())); }
  expect(things.map(({ binding }) => backend.get(binding).buffer)).toEqual(places);
  things.forEach(({ binding }, i) => { expect(backend.get(binding).buffer).toBe(places[i]); });
  expect(places.map((p) => p.now)).toEqual([[3], [3], [3]]);
  expect(tally.groups).toBe(0);
});
