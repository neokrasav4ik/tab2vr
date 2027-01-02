import { expect, it } from 'vitest';
import { pageBundles } from '../../src/core/page-bundles';
import type { GpuRenderer } from '../../src/core/webgpu';

/** As three.js does it: for a headset there is no open pass, only an encoder for each eye. */
function card(eyes: boolean) {
  const data = new Map<object, any>(), drawn: string[] = [], real = { executeBundles: (all: string[][]) => { drawn.push(...all.flat()); } };
  class Backend {
    isWebGPUBackend = true;
    pipelineUtils = { createBundleEncoder: (_: object, label?: string) => { const all: string[] = []; return { label, all, finish: () => all }; } };
    get(o: object) { let d = data.get(o); if (!d) data.set(o, d = {}); return d; }
    beginRender(context: object) { Object.assign(this.get(context), eyes ? { currentPass: null, bundleEncoders: [1, 2] } : { currentPass: real, bundleEncoders: undefined }); }
    device = { createCommandEncoder: () => ({ own: true }) };
    /** As before r188. */
    copyFramebufferToTexture(_: object, context: object) {
      const held = this.get(context);
      let encoder = { own: true };
      if (held.currentPass) { held.currentPass.end(); encoder = held.encoder; }
      if (held.currentPass) held.currentPass = 'another pass'; else drawn.push(encoder.own ? 'a copy of its own' : 'a copy that ends the picture');
    }
    draw(o: any) { if (eyes) drawn.push(`${o.name} left`, `${o.name} right`); else this._draw(o, null, this.get(o.context).currentPass); }
    _draw(o: any, _: unknown, to: any) { if (to.all) to.all.push(o.name); else drawn.push(o.name); }
  }
  const backend = new Backend() as any;
  pageBundles({ backend } as unknown as GpuRenderer);
  return { backend, drawn };
}

it('a recording is drawn for each eye where there is no pass, in its turn', () => {
  const { backend, drawn } = card(true), context = {}, thing = { name: 'road', context };
  backend.beginRender(context);
  const encoder = backend.pipelineUtils.createBundleEncoder(context);
  backend._draw(thing, null, encoder, {});
  const bundle = encoder.finish();
  expect(drawn).toEqual([]);
  for (let i = 0; i < 2; i++) { backend.get(context).currentPass.executeBundles([bundle]); backend.draw({ name: 'car', context }); }
  expect(drawn).toEqual(['road left', 'road right', 'car left', 'car right', 'road left', 'road right', 'car left', 'car right']);
});

it('what three.js draws while it records is noted only', () => {
  const { backend, drawn } = card(true), context = {};
  backend.beginRender(context);
  const held = backend.get(context), pass = held.currentPass;
  held.currentPass = backend.pipelineUtils.createBundleEncoder(context);
  backend.draw({ name: 'rock', context });
  const bundle = held.currentPass.finish();
  held.currentPass = pass;
  expect(drawn).toEqual([]);
  pass.executeBundles([bundle]);
  expect(drawn).toEqual(['rock left', 'rock right']);
  expect(() => pass.executeBundles([{}])).toThrow(TypeError);
});

it('the encoders of the eyes are real ones, and so is everything in a usual picture', () => {
  const eyes = card(true), context = {};
  eyes.backend.beginRender(context);
  expect(eyes.backend.pipelineUtils.createBundleEncoder(context, 'eye 0').label).toBe('eye 0');
  const flat = card(false);
  flat.backend.beginRender(context);
  const encoder = flat.backend.pipelineUtils.createBundleEncoder(context);
  flat.backend._draw({ name: 'road', context }, null, encoder);
  flat.backend.get(context).currentPass.executeBundles([encoder.finish()]);
  flat.backend.draw({ name: 'car', context });
  expect(flat.drawn).toEqual(['road', 'car']);
});

it('a copy of what is drawn so far is sent by itself, and the picture goes on', () => {
  const { backend, drawn } = card(true), context = {}, encoder = {};
  backend.beginRender(context);
  const held = backend.get(context), { currentPass } = held;
  held.encoder = encoder;
  backend.copyFramebufferToTexture({}, context);
  expect(drawn).toEqual(['a copy of its own']);
  expect(held.currentPass).toBe(currentPass);
  expect(held.encoder).toBe(encoder);
});
