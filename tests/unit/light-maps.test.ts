import { expect, it } from 'vitest';
import { DirectionalLight, RenderTarget, Scene, SpotLight, type Light } from 'three';
import { LightMaps } from '../../src/core/light-maps';
import type { PageTexture } from '../../src/core/eye-memory';

const withMap = <T extends Light & { shadow?: { map: unknown } | null }>(l: T): T => { l.castShadow = true; l.shadow!.map = new RenderTarget(8, 8); return l; };

it('the map that a light has drawn for the first eye stays for the second, and then the light is as before; one that the page times itself is for both', () => {
  const scene = new Scene(), sun = withMap(new DirectionalLight()), still = withMap(new SpotLight()), dark = withMap(new SpotLight());
  still.shadow.autoUpdate = false;
  scene.add(sun, still, dark);
  const mine = (sun.shadow.map as unknown as RenderTarget).texture as unknown as PageTexture;
  const own = (still.shadow.map as unknown as RenderTarget).texture as unknown as PageTexture, all = new LightMaps();
  expect(all.keep(scene, 0, () => false).maps).toEqual([own]);
  expect([sun, still, dark].map((l) => l.shadow.autoUpdate)).toEqual([true, false, true]);
  const { maps, back } = all.keep(scene, 1, (t) => t === mine);
  expect(maps).toEqual([mine, own]);
  expect([sun, still, dark].map((l) => l.shadow.autoUpdate)).toEqual([false, false, true]);
  back();
  expect([sun, still, dark].map((l) => l.shadow.autoUpdate)).toEqual([true, false, true]);
});

it('a map that the page asks for anew is drawn', () => {
  const scene = new Scene(), sun = withMap(new DirectionalLight());
  sun.shadow.needsUpdate = true;
  scene.add(sun);
  const all = new LightMaps();
  for (const eye of [0, 1]) expect(all.keep(scene, eye, () => true).maps).toEqual([]);
  expect(sun.shadow.autoUpdate).toBe(true);
});
