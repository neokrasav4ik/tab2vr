import { expect, it } from 'vitest';
import { EyeMemory, type PageTexture } from '../../src/core/eye-memory';
import type { GpuRenderer } from '../../src/core/webgpu';

/** Textures that hold a word, and a device that copies it. */
function setup() {
  interface Fake { word: string; usage: number; width: number; height: number; depthOrArrayLayers: number; format: string; mipLevelCount: number; sampleCount: number; destroy(): void }
  const fake = (word = ''): Fake => ({ word, usage: 3, width: 64, height: 64, depthOrArrayLayers: 1, format: 'rgba16float', mipLevelCount: 1, sampleCount: 1, destroy() {} });
  const all = new Map<object, Fake>(), page = (): PageTexture => { const t = { isTexture: true, image: { width: 64, height: 64 } }; all.set(t, fake()); return t; };
  const device = {
    createTexture: () => fake(), queue: { submit() {} },
    createCommandEncoder: () => ({ copyTextureToTexture: (from: { texture: Fake }, to: { texture: Fake }) => { to.texture.word = from.texture.word; }, finish: () => null }),
  };
  const memory = new EyeMemory({ backend: { device, get: (t: object) => ({ texture: all.get(t) }) } } as unknown as GpuRenderer);
  const step = {}, seen: string[] = [];
  /** One frame for both eyes: a step smooths `to` with `from`. */
  const draw = (name: string, from: PageTexture, to: PageTexture) => {
    for (const eye of [0, 1]) {
      memory.begin(eye);
      memory.reads(from);
      seen.push(all.get(from)!.word);
      all.get(to)!.word = name + eye;
      memory.wrote([to], step);
      memory.end();
    }
    return seen.splice(0);
  };
  return { memory, page, draw };
}

it('a page smooths with two textures in turn: a frame drawn once more gets the picture that was drawn last, not the one before it', () => {
  const { memory, page, draw } = setup(), [a, b] = [page(), page()];
  memory.frame(); draw('1-', b, a);
  memory.frame(); draw('2-', a, b);
  memory.frame(); draw('3-', b, a);
  memory.frame(); expect(draw('4-', a, b)).toEqual(['3-0', '3-1']);
  memory.frame(); memory.again(); // the page has skipped this one
  expect(draw('5-', a, b)).toEqual(['4-0', '4-1']);
  memory.frame(); memory.again();
  expect(draw('6-', a, b)).toEqual(['5-0', '5-1']);
  memory.frame(); expect(draw('7-', b, a), 'and the next frame goes on from there').toEqual(['6-0', '6-1']);
});

it('a page that smooths with one texture: that is the picture drawn last anyway', () => {
  const { memory, page, draw } = setup(), a = page();
  for (const k of [1, 2, 3]) { memory.frame(); draw(k + '-', a, a); }
  memory.frame(); memory.again();
  expect(draw('4-', a, a)).toEqual(['3-0', '3-1']);
});

it('the very same frame once more gets the picture that it had then, however often; the next one goes on from what was drawn last', () => {
  const { memory, page, draw } = setup(), [a, b] = [page(), page()];
  memory.frame(); draw('0-', a, b);
  memory.frame(); draw('1-', b, a);
  memory.frame(); draw('2-', a, b);
  memory.frame(); expect(draw('3-', b, a)).toEqual(['2-0', '2-1']);
  for (const k of [4, 5]) { memory.frame(); memory.again(true); expect(draw(k + '-', b, a)).toEqual(['2-0', '2-1']); }
  memory.frame(); expect(draw('6-', a, b)).toEqual(['5-0', '5-1']);
});

it('the same for a page that smooths with one texture', () => {
  const { memory, page, draw } = setup(), a = page();
  for (const k of [1, 2, 3]) { memory.frame(); draw(k + '-', a, a); }
  for (const k of [4, 5]) { memory.frame(); memory.again(true); expect(draw(k + '-', a, a)).toEqual(['2-0', '2-1']); }
  memory.frame(); expect(draw('6-', a, a)).toEqual(['5-0', '5-1']);
  memory.frame(); memory.again(true); expect(draw('7-', a, a)).toEqual(['5-0', '5-1']);
});
