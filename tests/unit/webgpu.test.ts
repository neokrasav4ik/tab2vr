import { describe, expect, it, vi } from 'vitest';
import type { Log } from '../../src/core/log';
import { sessionOptions } from '../../src/core/session';
import { GpuDevices, gpuProblem, ScenePasses, withoutHeadset, withPlainOutput, type GpuRenderer } from '../../src/core/webgpu';

const fine = { revision: '188', webgpu: true, binding: true, deviceReady: true, lost: false };

describe('why a WebGPU page cannot go into VR', () => {
  it('names the first thing to fix', () => {
    expect(gpuProblem(fine)).toBeNull();
    expect(gpuProblem({ ...fine, revision: '185dev' })).toBeNull();
    expect(gpuProblem({ ...fine, revision: '184', binding: false })).toContain('r185');
    expect(gpuProblem({ ...fine, webgpu: false })).toContain('without WebGPU');
    expect(gpuProblem({ ...fine, binding: false, deviceReady: false })).toContain('chrome://flags/#webxr-webgpu-binding');
    expect(gpuProblem({ ...fine, deviceReady: false })).toContain('reload');
    expect(gpuProblem({ ...fine, lost: true })).toContain('reload the page');
  });
  it('asks for a WebGPU session only for a WebGPU page', () => {
    expect(sessionOptions(true).requiredFeatures).toEqual(['webgpu']);
    expect(sessionOptions(false)).toEqual({ optionalFeatures: ['local-floor'] });
  });
});

describe('devices for the headset', () => {
  const setup = (binding: boolean, xrAdapter: boolean) => {
    const asked: unknown[] = [];
    class GPUAdapter { requestDevice() { return Promise.resolve({}); } }
    class GPU {
      requestAdapter(o?: { xrCompatible?: boolean }) { asked.push(o); return Promise.resolve(o?.xrCompatible && !xrAdapter ? null : new GPUAdapter()); }
    }
    const win = { GPU, GPUAdapter, ...(binding && { XRGPUBinding: class {} }) } as unknown as Window;
    const devices = new GpuDevices(win, { info: vi.fn() } as unknown as Log);
    const open = async () => {
      const device = await (await new GPU().requestAdapter({}))!.requestDevice();
      return devices.ready({ backend: { device } } as unknown as GpuRenderer);
    };
    return { asked, open };
  };
  it('are made from an adapter for the headset', async () => {
    const { asked, open } = setup(true, true);
    expect(await open()).toBe(true);
    expect(asked).toEqual([{ xrCompatible: true }]);
  });
  it('the page gets its own adapter when there is none for the headset', async () => {
    const { asked, open } = setup(true, false);
    expect(await open()).toBe(false);
    expect(asked).toEqual([{ xrCompatible: true }, {}]);
  });
  it('nothing changes without the flag', async () => {
    const { asked, open } = setup(false, true);
    expect(await open()).toBe(false);
    expect(asked).toEqual([{}]);
  });
});

it('finds the scenes of a pipeline, with the camera they have now', () => {
  const cam = (mask: number) => ({ isPerspectiveCamera: true, layers: { mask } });
  const world = { isPassNode: true, scene: { isScene: true }, camera: cam(1) as object };
  const flat = { isPassNode: true, scene: { isScene: true }, camera: {}, };
  const glow = { isPassNode: true, scene: world.scene, camera: cam(1), getLayers: () => ({ mask: 4 }) };
  const traverse = vi.fn((f: (n: object) => void) => [{}, world, flat, glow].forEach(f));
  const quad = { material: { fragmentNode: { traverse } } } as never;
  const passes = new ScenePasses();
  expect(passes.of(quad).map((p) => p.mask)).toEqual([1, 4]);
  world.camera = cam(2);
  expect(passes.of(quad).map((p) => p.mask)).toEqual([2, 4]);
  expect(traverse).toHaveBeenCalledTimes(1);
  expect(passes.of({ material: {} } as never)).toEqual([]);
});

it('looks at each node of a pipeline once, however many ways lead to it', () => {
  const pass = { isPassNode: true, scene: { isScene: true }, camera: { isPerspectiveCamera: true, layers: { mask: 1 } }, getChildren: () => [] as object[] };
  let looked = 0, last: { getChildren(): object[] } = pass;
  // 40 steps, each of which uses the one before twice: 2^40 ways.
  for (let i = 0; i < 40; i++) { const before = last; last = { getChildren: () => { looked++; return [before, before]; } }; }
  const round = { getChildren: () => [last, round] as object[] };
  expect(new ScenePasses().of({ material: { fragmentNode: round } } as never)).toHaveLength(1);
  expect(looked).toBe(40);
});

it('finds the scenes of a pipeline in the order of three.js', async () => {
  const { Node } = await import('three/webgpu');
  const pass = (mask: number, ...inside: object[]) => Object.assign(new Node(), { isPassNode: true, scene: { isScene: true }, camera: { isPerspectiveCamera: true, layers: { mask } }, inside });
  const node = (...inside: object[]) => Object.assign(new Node(), { inside });
  const shared = pass(1);
  const first = node(node(node(pass(2)), shared), pass(4, pass(8)), shared, pass(16));
  const order: number[] = [];
  first.traverse((n) => { const p = n as unknown as { isPassNode?: boolean; camera: { layers: { mask: number } } }; if (p.isPassNode) order.push(p.camera.layers.mask); });
  expect(order).toEqual([2, 1, 4, 8, 16]);
  expect(new ScenePasses().of({ material: { fragmentNode: first } } as never).map((p) => p.mask)).toEqual(order);
});

it('the renderer gets its settings back even when a draw fails', () => {
  const target = { depthBuffer: false };
  let output: unknown = target, mrt: unknown = 'several';
  const r = {
    toneMapping: 4, outputColorSpace: 'srgb', dithering: true,
    getMRT: () => mrt, setMRT: (m: unknown) => { mrt = m; },
    getOutputRenderTarget: () => output, setOutputRenderTarget: (t: unknown) => { output = t; },
  } as unknown as GpuRenderer;
  const fail = () => { throw new Error('x'); };
  withPlainOutput(r, () => { expect(r.toneMapping).toBe(0); expect(mrt).toBeNull(); expect(target.depthBuffer).toBe(true); });
  expect(() => withPlainOutput(r, fail)).toThrow();
  expect(() => withoutHeadset(r, () => { expect(output).toBeNull(); fail(); })).toThrow();
  expect(r).toMatchObject({ toneMapping: 4, outputColorSpace: 'srgb', dithering: true });
  expect(target.depthBuffer).toBe(false);
  expect(output).toBe(target);
  expect(mrt).toBe('several');
});
