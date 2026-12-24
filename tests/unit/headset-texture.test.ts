import { describe, expect, it, vi } from 'vitest';
import { holdTexture } from '../../src/core/headset-texture';

const page = () => {
  const data = new Map<object, Record<string, unknown>>(), seen: unknown[] = [];
  class Backend {
    get(of: object) { if (!data.has(of)) data.set(of, {}); return data.get(of)!; }
    beginRender(pass: object) { seen.push(this.get(pass)['layerDescriptors']); }
    createTexture(texture: object) { Object.assign(this.get(texture), { texture: { destroy: vi.fn() }, format: 'own', msaaTextures: ['new'] }); }
    destroyTexture(texture: object) { (this.get(texture)['texture'] as { destroy(): void } | undefined)?.destroy(); data.delete(texture); }
  }
  const backend = new Backend(), texture = {}, headset = { destroy: vi.fn() }, target = { texture };
  Object.assign(backend.get(texture), { texture: headset, format: 'bgra8unorm', externalTexture: true, xrViewDescriptors: ['l', 'r'] });
  return { backend, texture, target, headset, seen };
};

describe('holdTexture', () => {
  it('r185 finds the texture of this frame anew, for the headset only', () => {
    const p = page(), world = { renderTarget: p.target }, own = { renderTarget: { texture: {} } }, canvas = { renderTarget: null };
    const back = holdTexture({ backend: p.backend } as never, '185');
    for (const pass of [world, own, canvas]) { p.backend.get(pass)['layerDescriptors'] = 'old'; p.backend.beginRender(pass); }
    expect(p.seen).toEqual([undefined, 'old', 'old']);
    back();
    expect(Object.keys(p.backend)).toEqual([]);
  });
  it('later versions do that themselves', () => {
    const p = page(), pass = { renderTarget: p.target };
    holdTexture({ backend: p.backend } as never, '187');
    p.backend.get(pass)['layerDescriptors'] = 'old';
    p.backend.beginRender(pass);
    expect(p.seen).toEqual(['old']);
  });
  it('other samples in the middle of a frame: new buffers, but still the texture of the headset', () => {
    const p = page();
    holdTexture({ backend: p.backend } as never, '187');
    p.backend.destroyTexture(p.texture);
    p.backend.createTexture(p.texture);
    expect(p.headset.destroy).not.toHaveBeenCalled();
    expect(p.backend.get(p.texture)).toEqual({ texture: p.headset, format: 'bgra8unorm', externalTexture: true, xrViewDescriptors: ['l', 'r'], msaaTextures: ['new'] });
  });
  it('the page has its own textures destroyed and made as ever', () => {
    const p = page(), mine = {};
    holdTexture({ backend: p.backend } as never, '187');
    p.backend.createTexture(mine);
    const { destroy } = p.backend.get(mine)['texture'] as { destroy: () => void };
    p.backend.destroyTexture(mine);
    p.backend.createTexture(mine);
    expect(destroy).toHaveBeenCalledOnce();
    expect(p.backend.get(mine)['format']).toBe('own');
  });
});
