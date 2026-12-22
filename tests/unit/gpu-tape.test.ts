import { beforeEach, expect, it } from 'vitest';
import { bytesOf, isViewShaped, Recorder, type Write } from '../../src/core/gpu-tape';

/** What the graphics card was told to do. */
let done: string[] = [];
function fakeWindow() {
  const say = (s: string) => { done.push(s); };
  class GPUBuffer { constructor(readonly name: string, readonly size: number, readonly usage: number) {} destroy() { say('destroy ' + this.name); } mapAsync() { say('map ' + this.name); return Promise.resolve(); } }
  class GPUTexture { constructor(readonly name: string, readonly width: number, readonly height: number) {} createView() { return { of: this.name }; } destroy() { say('destroy ' + this.name); } }
  class Pass { constructor(private readonly kind: string) {} setBindGroup() {} setBlendConstant(c: number[]) { say('blend ' + c); } draw(n: number) { say(this.kind + ' ' + n); } dispatchWorkgroups(n: number) { say(this.kind + ' ' + n); } end() {} }
  class GPURenderPassEncoder extends Pass { override setBindGroup() {} override setBlendConstant(c: number[]) { super.setBlendConstant(c); } override draw(n: number) { super.draw(n); } override end() {} }
  class GPUComputePassEncoder extends Pass { override setBindGroup() {} override dispatchWorkgroups(n: number) { super.dispatchWorkgroups(n); } override end() {} }
  class GPUCommandBuffer {}
  class GPUCommandEncoder {
    beginRenderPass(d: { label?: string; timestampWrites?: object }) { return new GPURenderPassEncoder((d.label ?? 'draw') + (d.timestampWrites ? ' timed' : '')); }
    beginComputePass() { return new GPUComputePassEncoder('compute'); }
    copyBufferToBuffer(from: GPUBuffer, _a: number, to: GPUBuffer) { say('copy ' + from.name + ' ' + to.name); }
    finish() { return new GPUCommandBuffer(); }
  }
  class GPUQueue {
    writeBuffer(b: GPUBuffer, offset: number, data: BufferSource) { say('write ' + b.name + '@' + offset + ' ' + [...bytesOf(data)]); }
    submit(b: unknown[]) { say('submit ' + b.length); }
    onSubmittedWorkDone() { return Promise.resolve(); }
  }
  class GPUDevice {
    readonly queue = new GPUQueue();
    createCommandEncoder() { return new GPUCommandEncoder(); }
    createBindGroup() { return {}; }
  }
  return { GPUBuffer, GPUTexture, GPURenderPassEncoder, GPUComputePassEncoder, GPUCommandBuffer, GPUCommandEncoder, GPUQueue, GPUDevice };
}

const view = { width: 1000, height: 1100 };
const UNIFORM = 0x40;
const setup = () => {
  const win = fakeWindow(), wrote: Write[] = [];
  const recorder = new Recorder(win as never, { wrote: (w) => wrote.push(w), gone: () => {} });
  const device = new win.GPUDevice();
  recorder.start(device as never);
  const camera = new win.GPUBuffer('camera', 64, UNIFORM), big = new win.GPUBuffer('big', 1e6, UNIFORM), texture = (name: string, w: number, h: number) => new win.GPUTexture(name, w, h);
  const pass = (label: string, target: object, more: object = {}) => {
    const e = device.createCommandEncoder() as unknown as { beginRenderPass(d: object): { draw(n: number): void; end(): void }; finish(): object };
    const p = e.beginRenderPass({ label, colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store' }], ...more });
    p.draw(3);
    p.end();
    device.queue.submit([e.finish()]);
  };
  const record = (run: () => void) => recorder.record(view, () => { recorder.tape!.drawn = true; run(); });
  return { win, recorder, device, camera, big, texture, pass, record, wrote };
};
const asIs = () => null;
beforeEach(() => { done = []; });

it('nothing is drawn until the tape is played, and then once for each eye with its own data', () => {
  const { recorder, device, camera, texture, pass, record } = setup();
  const data = new Uint8Array([1, 2, 3, 4]);
  const tape = record(() => {
    device.queue.writeBuffer(camera, 0, data);
    data.fill(9); // the page goes on using its array
    pass('scene', texture('screen', 1000, 1100).createView());
  });
  expect(done).toEqual([]);
  recorder.play(tape, (w) => new Uint8Array(w.data).map((n) => n + 10));
  recorder.play(tape, (w) => new Uint8Array(w.data).map((n) => n + 20), false);
  expect(done).toEqual(['write camera@0 11,12,13,14', 'scene 3', 'submit 1', 'write camera@0 21,22,23,24', 'scene 3', 'submit 1']);
});

it("shadows, the page's measurements and what adds up are done once", () => {
  const { win, recorder, device, texture, pass, record } = setup();
  const tape = record(() => {
    pass('shadow', {}, { colorAttachments: [], depthStencilAttachment: { view: texture('shadow', 2048, 2048).createView() } });
    pass('depth', {}, { colorAttachments: [], depthStencilAttachment: { view: texture('depth', 1000, 1100).createView() } });
    pass('marks', {}, { colorAttachments: [{ view: texture('ground', 512, 512).createView(), loadOp: 'load', storeOp: 'store' }] });
    pass('half', texture('half', 500, 550).createView(), { timestampWrites: {} });
    const e = device.createCommandEncoder() as never as { copyBufferToBuffer(...a: unknown[]): void; beginComputePass(): { dispatchWorkgroups(n: number): void; end(): void }; finish(): object };
    e.copyBufferToBuffer(new win.GPUBuffer('times', 64, 0), 0, new win.GPUBuffer('read', 64, 1), 0, 64);
    const p = e.beginComputePass();
    p.dispatchWorkgroups(8);
    p.end();
    device.queue.submit([e.finish()]);
  });
  recorder.play(tape, asIs);
  expect(done.filter((s) => !/submit/.test(s))).toEqual(['shadow 3', 'depth 3', 'marks 3', 'half timed 3', 'copy times read', 'compute 8']);
  done = [];
  recorder.play(tape, asIs, false);
  expect(done.filter((s) => !/submit/.test(s))).toEqual(['depth 3', 'half 3']);
});

it('a clock that one pass starts and another one stops runs for all eyes', async () => {
  const { win, recorder, device, texture, pass, record } = setup();
  const screen = texture('screen', 1000, 1100).createView(), results = new win.GPUBuffer('results', 64, 1);
  const tape = record(() => {
    pass('first', screen, { timestampWrites: { beginningOfPassWriteIndex: 0 } });
    pass('own', screen, { timestampWrites: { beginningOfPassWriteIndex: 2, endOfPassWriteIndex: 3 } });
    pass('last', screen, { timestampWrites: { endOfPassWriteIndex: 1 } });
    const e = device.createCommandEncoder() as never as { copyBufferToBuffer(...a: unknown[]): void; finish(): object };
    e.copyBufferToBuffer(new win.GPUBuffer('times', 64, 0), 0, results, 0, 64);
    device.queue.submit([e.finish()]);
    void results.mapAsync();
  });
  const played = (last: boolean) => { done = []; recorder.play(tape, asIs, false, last); return done.filter((s) => !/submit/.test(s)); };
  expect(played(false)).toEqual(['first timed 3', 'own timed 3', 'last 3']);
  expect(played(true)).toEqual(['first 3', 'own 3', 'last timed 3', 'copy times results', 'map results']);
  expect(played(true), 'shown again later').toEqual(['first 3', 'own 3', 'last 3']);
});

it("the picture of the page's other canvas is drawn once: it is gone after the frame", () => {
  const { recorder, texture, pass, record } = setup();
  const preview = texture('preview', 1000, 1100);
  recorder.fleeting.add(preview as never);
  const tape = record(() => {
    pass('preview', preview.createView());
    pass('smooth preview', {}, { colorAttachments: [{ view: texture('samples', 1000, 1100).createView(), resolveTarget: preview.createView(), loadOp: 'clear', storeOp: 'discard' }] });
    pass('scene', texture('screen', 1000, 1100).createView());
  });
  recorder.play(tape, asIs);
  done = [];
  recorder.play(tape, asIs, false);
  expect(done.filter((s) => !/submit/.test(s))).toEqual(['scene 3']);
});

it('a buffer that is filled several times in a frame has the right data at every moment, for every eye', () => {
  const { recorder, device, big, texture, pass, record } = setup();
  const frame = () => record(() => {
    device.queue.writeBuffer(big, 0, new Uint8Array([1, 1, 1, 1]));
    pass('first', texture('screen', 1000, 1100).createView());
    device.queue.writeBuffer(big, 0, new Uint8Array([2, 2, 2, 2]));
    pass('second', texture('screen', 1000, 1100).createView());
  });
  recorder.play(frame(), asIs); // here it is found out
  done = [];
  const tape = frame();
  expect(done).toEqual([]);
  recorder.play(tape, asIs);
  recorder.play(tape, asIs, false);
  const eye = ['write big@0 1,1,1,1', 'first 3', 'submit 1', 'write big@0 2,2,2,2', 'second 3', 'submit 1'];
  expect(done).toEqual([...eye, ...eye]);
});

it('what the page throws away lives until the next picture, and it reads results only after they are there', async () => {
  const { win, recorder, texture, pass, record } = setup();
  const old = texture('old', 1000, 1100), results = new win.GPUBuffer('results', 64, 1);
  let read = false;
  const tape = record(() => {
    pass('scene', old.createView());
    old.destroy();
    void results.mapAsync().then(() => { read = true; });
  });
  recorder.play(tape, asIs);
  expect(done).toEqual(['scene 3', 'submit 1', 'map results']);
  await Promise.resolve();
  await Promise.resolve();
  expect(read).toBe(true);
  record(() => {});
  expect(done.at(-1)).toBe('destroy old');
});

it('outside of its frame the page talks to the card itself, and afterwards always', () => {
  const { win, recorder, device, camera, texture, pass, wrote } = setup();
  device.queue.writeBuffer(camera, 0, new Uint8Array(4));
  pass('thumbnail', texture('small', 100, 100).createView());
  expect(done).toEqual(['write camera@0 0,0,0,0', 'thumbnail 3', 'submit 1']);
  expect(wrote).toHaveLength(1);
  recorder.dispose();
  const fresh = fakeWindow();
  for (const k of ['GPUQueue', 'GPUDevice', 'GPUCommandEncoder', 'GPURenderPassEncoder', 'GPUTexture', 'GPUBuffer'] as const) {
    for (const m of Object.getOwnPropertyNames(fresh[k].prototype)) {
      if (m !== 'constructor') expect(String((win[k].prototype as never)[m]), k + '.' + m).toBe(String((fresh[k].prototype as never)[m]));
    }
  }
});

it('knows the shape of the view', () => {
  expect(isViewShaped({ width: 500, height: 550 }, view)).toBe(true);
  expect(isViewShaped({ width: 63, height: 69 }, view)).toBe(true);
  expect(isViewShaped({ width: 2048, height: 2048 }, view)).toBe(false);
  expect([...bytesOf(new Uint16Array([1, 2, 3]), 1, 1)]).toEqual([2, 0]);
});

it('a picture that the page goes on with in its next frame is kept for each eye', () => {
  const win = fakeWindow(), made: Array<{ usage: number }> = [];
  class Texture extends win.GPUTexture {
    readonly format = 'rgba16float';
    constructor(name: string, w: number, h: number, readonly usage: number) { super(name, w, h); }
  }
  const { GPUDevice: { prototype: device }, GPUCommandEncoder: { prototype: encoder } } = win;
  Object.assign(device, { createTexture(this: unknown, d: { label?: string; size: number[]; usage: number }) { made.push(d); return new Texture(d.label ?? 'kept' + made.length, d.size[0]!, d.size[1]!, d.usage); } });
  Object.assign(encoder, { copyTextureToTexture(a: { texture: Texture }, b: { texture: Texture }) { done.push(`copy ${a.texture.name} ${b.texture.name}`); } });
  const recorder = new Recorder(win as never, { wrote: () => {}, gone: () => {} }, true), card = new win.GPUDevice() as InstanceType<typeof win.GPUDevice> & { createTexture(d: object): Texture; createBindGroup(d: object): object };
  recorder.start(card as never);
  const clouds = ['one', 'two'].map((label) => card.createTexture({ label, size: [500, 550], usage: 0x14 }));
  const map = card.createTexture({ label: 'map', size: [256, 256], usage: 0x14 });
  expect(clouds[0]!.usage & 3, 'can be copied').toBe(3);
  made.length = 0;
  const frame = (n: number) => recorder.record(view, () => {
    recorder.tape!.drawn = true;
    const e = card.createCommandEncoder() as unknown as { beginRenderPass(d: object): { setBindGroup(i: number, g: object): void; draw(n: number): void; end(): void }; finish(): object };
    const p = e.beginRenderPass({ label: 'clouds', colorAttachments: [{ view: clouds[n]!.createView(), loadOp: 'clear', storeOp: 'store' }] });
    p.setBindGroup(0, card.createBindGroup({ entries: [{ binding: 0, resource: clouds[1 - n]!.createView() }, { binding: 1, resource: map.createView() }] }));
    p.draw(3);
    p.end();
    card.queue.submit([e.finish()]);
  });
  const play = (n: number) => { const tape = frame(n); done = []; recorder.play(tape, asIs, true, false, 'left'); recorder.play(tape, asIs, false, true, 'right'); return done.filter((s) => !/submit/.test(s)); };
  expect(play(0), 'nothing older yet').toEqual(['clouds 3', 'copy one kept1', 'clouds 3', 'copy one kept2']);
  expect(play(1)).toEqual(['copy kept1 one', 'clouds 3', 'copy two kept1', 'copy kept2 one', 'clouds 3', 'copy two kept2']);
  recorder.stop();
  expect(done.filter((s) => /destroy/.test(s))).toEqual(['destroy kept1', 'destroy kept2']);
});
