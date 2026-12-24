// The texture of the headset in WebGPU: each frame comes in another one, and three.js only borrows it. Some versions lose sight of that.
import type { GpuRenderer } from './webgpu';

interface Data { texture?: GPUTexture; format?: string; externalTexture?: unknown; xrViewDescriptors?: unknown; layerDescriptors?: unknown }
interface Pass { renderTarget: { texture: object } | null }
interface Backend {
  get(of: object): Data;
  beginRender(pass: Pass, ...rest: unknown[]): void;
  createTexture(texture: object, ...rest: unknown[]): void;
  destroyTexture(texture: object, ...rest: unknown[]): void;
}
const NAMES = ['beginRender', 'createTexture', 'destroyTexture'] as const;

/**
 * r185 remembers the texture of the first frame for what is drawn to both eyes at once: the HUD, the menus and the ray are then in every second
 * frame only, and flicker. And when the number of samples changes in the middle of a frame, three.js makes a texture of its own in place of the
 * headset's: what is drawn after that is to be seen nowhere, or the frame fails. Returns how to put it back.
 */
export function holdTexture(r: GpuRenderer, revision: string): () => void {
  const backend = r.backend as unknown as Backend, forgets = parseInt(revision, 10) === 185;
  if (NAMES.some((k) => typeof backend[k] !== 'function')) return () => {};
  const before = NAMES.map((k) => [k, backend[k], Object.getOwnPropertyDescriptor(backend, k)] as const);
  const { beginRender, createTexture, destroyTexture } = backend, lent = new WeakMap<object, Data>();
  const isLent = (d: Data) => d.externalTexture === true; // a frame of a video is kept under the same name
  const mine: Pick<Backend, (typeof NAMES)[number]> = {
    beginRender(this: Backend, pass, ...rest) {
      if (forgets && pass.renderTarget && isLent(this.get(pass.renderTarget.texture))) delete this.get(pass).layerDescriptors;
      beginRender.call(this, pass, ...rest);
    },
    destroyTexture(this: Backend, texture, ...rest) {
      const d = this.get(texture);
      if (isLent(d)) {
        const { format, xrViewDescriptors } = d;
        lent.set(texture, { texture: d.texture!, format: format!, externalTexture: true, xrViewDescriptors });
        delete d.texture; // it is not three.js's to destroy
      }
      destroyTexture.call(this, texture, ...rest);
    },
    createTexture(this: Backend, texture, ...rest) {
      createTexture.call(this, texture, ...rest);
      const back = lent.get(texture);
      if (!back) return;
      lent.delete(texture);
      const d = this.get(texture);
      d.texture?.destroy(); // its buffers for the samples stay, they are right now
      Object.assign(d, back);
    },
  };
  Object.assign(backend, mine);
  return () => {
    for (const [k, , own] of before) {
      if (backend[k] !== mine[k]) continue; // somebody has built upon it
      if (own) Object.defineProperty(backend, k, own); else delete (backend as Partial<Backend>)[k];
    }
  };
}
