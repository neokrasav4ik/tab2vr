import * as THREE from 'three';
import { expect, it } from 'vitest';
import { shapeOf } from '../../src/core/flat-screen';
import { VrScreen } from '../../src/core/vr-screen';

it('every part of the screen has its turn, however often the page changes them all', () => {
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  const doc = { createElement: () => { const c = { width: 1, height: 1, getContext: () => new Proxy(ctx, { get: (t, k) => (k === 'canvas' ? c : Reflect.get(t, k)) }) }; return c; } };
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: new THREE.Texture() })));
  const renderer = { render() {}, autoClear: true, clippingPlanes: [], outputColorSpace: 'srgb' };
  const screen = new VrScreen({ document: doc } as never, renderer as never, scene, null);
  screen.fit(shapeOf({ width: 2, distance: 1 }, { width: 800, height: 600 }, { x: 0, y: 0, w: 800, h: 600 }));
  const eye = new THREE.PerspectiveCamera();
  const rig = { eye, meter: 1, world: new THREE.Matrix4() };
  const shown = (screen as unknown as { tiles: { mesh: THREE.Mesh }[] }).tiles;
  for (let frame = 0; frame < 24; frame++) {
    if (frame % 4 === 0) screen.show(() => null, () => {}); // at 20 frames a second there are 4 between two updates: room for 12 parts of 16
    screen.draw(() => {}, rig as never, null, null);
  }
  expect(shown.map((t) => t.mesh.visible)).toEqual(shown.map(() => true));
});

it('nothing of ours is drawn on the graphics card: the first frame with the pointer would wait for it', () => {
  const asked: unknown[] = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  const doc = { createElement: () => { const c = { width: 1, height: 1, getContext: (_: string, how: unknown) => { asked.push(how); return new Proxy(ctx, { get: (t, k) => (k === 'canvas' ? c : Reflect.get(t, k)) }); } }; return c; } };
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: new THREE.Texture() })));
  const screen = new VrScreen({ document: doc } as never, { outputColorSpace: 'srgb' } as never, scene, null);
  (screen as unknown as { sprite: (n: number) => unknown }).sprite(0);
  expect(asked.length).toBeGreaterThan(5);
  expect(asked).toEqual(asked.map(() => ({ willReadFrequently: true })));
});
