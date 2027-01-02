// A page may keep what it tells the card about its still things, and play that again in the next pictures: three.js has BundleGroup for it, and some
// pages do it on their own with its tools. For a headset three.js (WebGPU) draws both eyes at once, each on a layer of its own, and has no open pass
// meanwhile. There such a recording has nowhere to go: the frame ends with an error at the first one. It wouldn't fit either, for it says nothing of
// which eye it is for. So there only the things are noted that would be in it, and when it is to be played three.js draws them in the usual way.
import type { GpuRenderer } from './webgpu';

interface Drawn { context: object }
interface Data { currentPass?: unknown; bundleEncoders?: unknown; encoder?: GPUCommandEncoder }
interface Backend {
  isWebGPUBackend?: boolean;
  device: GPUDevice;
  pipelineUtils?: { createBundleEncoder?(context: object, ...label: unknown[]): unknown };
  get(of: object): Data;
  draw(drawn: Drawn, info: unknown): void;
  _draw?(drawn: Drawn, info: unknown, ...more: unknown[]): void;
  beginRender(context: object): void;
  copyFramebufferToTexture?(picture: object, context: object, ...more: unknown[]): void;
}

const done = new WeakSet<object>();

/** Stands in for a recording. */
class Noted {
  readonly things: Array<{ drawn: Drawn; info: unknown }> = [];
  finish(): this { return this; }
}

/** Call it once the page's renderer has its backend. */
export function pageBundles(r: GpuRenderer): void {
  const backend = r.backend as unknown as Backend, utils = backend?.pipelineUtils;
  if (!backend?.isWebGPUBackend || !utils?.createBundleEncoder || !backend._draw || !backend.beginRender || done.has(backend)) return;
  done.add(backend);
  const { beginRender, _draw, draw, copyFramebufferToTexture: copy } = backend, { createBundleEncoder } = utils;
  // The page's own draw may be what plays its recordings: then it would begin again for each thing in one.
  let own = Object.getPrototypeOf(backend) as Backend | null;
  while (own && !Object.hasOwn(own, 'draw')) own = Object.getPrototypeOf(own) as Backend | null;
  const plain = own?.draw ?? draw;
  let copied: Data | null = null;
  const pass = {
    executeBundles(all: Iterable<unknown>): void {
      for (const one of all) {
        if (!(one instanceof Noted)) throw new TypeError('a recording for one eye');
        for (const { drawn, info } of one.things) plain.call(backend, drawn, info);
      }
    },
    /** Before r188 three.js ends an open pass to copy what is drawn so far, and begins another one. There is none: it sends the copy by itself, as without us. */
    end(): void {
      if (copied) Object.assign(copied, { currentPass: null, encoder: backend.device.createCommandEncoder() });
    },
  };
  const isOurs = (data: Data): boolean => data.currentPass === pass || data.currentPass instanceof Noted;
  Object.assign(backend, {
    beginRender(this: Backend, context: object) {
      beginRender.call(this, context);
      const data = backend.get(context);
      if (!data.currentPass && data.bundleEncoders) data.currentPass = pass;
    },
    draw(this: Backend, drawn: Drawn, info: unknown) {
      const { currentPass } = backend.get(drawn.context);
      if (currentPass instanceof Noted) currentPass.things.push({ drawn, info }); else draw.call(this, drawn, info);
    },
    _draw(this: Backend, drawn: Drawn, info: unknown, ...more: unknown[]) {
      const noted = more.find((m): m is Noted => m instanceof Noted);
      if (noted) noted.things.push({ drawn, info }); else _draw.call(this, drawn, info, ...more);
    },
  });
  if (copy) backend.copyFramebufferToTexture = function (picture, context, ...more) {
    const data = backend.get(context), { encoder } = data;
    if (data.currentPass !== pass) return copy.call(this, picture, context, ...more);
    copied = data;
    try { copy.call(this, picture, context, ...more); } finally {
      copied = null;
      Object.assign(data, { currentPass: pass, encoder });
    }
  };
  // three.js names the recordings that it makes for the eyes itself.
  utils.createBundleEncoder = function (context, ...label) { return !label.length && isOurs(backend.get(context)) ? new Noted() : createBundleEncoder.call(this, context, ...label); };
}
