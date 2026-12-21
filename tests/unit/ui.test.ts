import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Graphics } from '../../src/core/graphics';
import { alphaOf, chooseContent, type Layout, type TextItem } from '../../src/core/page-ui';
import { clearSettings, DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../src/core/settings';
import { YawFollower } from '../../src/core/vr-screen';

const text = (own = false) => ({ text: 'x', own }) as TextItem;
const layout = (p: Partial<Layout>): Layout => ({ width: 100, height: 100, items: [], boxes: [], dialog: false, ...p });
const off = { hud: false, settingsOpen: false, mouseActive: false };

describe('chooseContent', () => {
  const play = layout({ items: [text(), text(true)] });
  it('hides the page text during play, unless the HUD is on', () => {
    expect(chooseContent(play, off)).toMatchObject({ state: 'empty', items: [] });
    expect(chooseContent(play, { ...off, hud: true })).toMatchObject({ state: 'hud', items: [{ own: false }] });
  });
  it.each([
    ['a selected item', { boxes: [{ kind: 'selected', own: false, x: 0, y: 0, w: 1, h: 1 }] }],
    ['an open dialog', { dialog: true }],
    ['a lot of text', { items: Array.from({ length: 11 }, () => text()) }],
  ] as const)('%s means a menu', (_n, p) => {
    expect(chooseContent(layout({ ...play, ...(p as Partial<Layout>) }), off).state).toBe('menu');
  });
  it('open settings hide the page', () => {
    expect(chooseContent(play, { ...off, settingsOpen: true }).items).toEqual([text(true)]);
  });
});

it('alphaOf', () => {
  expect(['rgb(1, 2, 3)', 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.5)', 'color(srgb 1 1 1 / 0.2)', 'transparent'].map(alphaOf)).toEqual([1, 0, 0.5, 0.2, 0]);
});

it('YawFollower ignores small turns and catches up after big ones, the short way round', () => {
  const f = new YawFollower();
  f.snap(3);
  for (let i = 0; i < 100; i++) f.step(3.5);
  expect(f.yaw).toBe(3);
  for (let i = 0; i < 100; i++) f.step(-2.5); // = 3.78
  expect(f.yaw).toBeGreaterThan(3.7);
  expect(f.yaw).toBeLessThan(3.79);
});

it('settings: only changed keys are saved', () => {
  const m = new Map<string, string>();
  const storage = {
    getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k),
  } as unknown as Storage;
  saveSettings({ up: 1 }, storage);
  saveSettings({ shadows: false }, storage);
  expect(loadSettings({ forward: 2 }, storage)).toEqual({ ...DEFAULT_SETTINGS, up: 1, shadows: false, forward: 2 });
  clearSettings(storage);
  expect(loadSettings({}, storage)).toEqual(DEFAULT_SETTINGS);
});

describe('Graphics', () => {
  const setup = () => {
    const shadowMap = { enabled: true, type: THREE.PCFSoftShadowMap as THREE.ShadowMapType, autoUpdate: true, needsUpdate: false };
    const renderer = { shadowMap, toneMappingExposure: 1.5 } as unknown as THREE.WebGLRenderer;
    const scene = new THREE.Scene();
    const light = new THREE.DirectionalLight();
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 1024);
    const mesh = new THREE.Mesh();
    scene.add(light, mesh);
    return { renderer, shadowMap, scene, light, material: mesh.material as THREE.Material, g: new Graphics(renderer) };
  };
  it('touches nothing with the default settings', () => {
    const { g, scene, shadowMap, light, material } = setup();
    g.apply(scene, DEFAULT_SETTINGS);
    expect(shadowMap).toMatchObject({ enabled: true, type: THREE.PCFSoftShadowMap });
    expect(light.shadow.mapSize.toArray()).toEqual([2048, 1024]);
    expect(material.version).toBe(0);
  });
  it('applies shadow settings and puts everything back', () => {
    const { g, scene, shadowMap, light, material } = setup();
    const dispose = vi.fn();
    Object.assign(light.shadow, { map: { dispose } });
    g.apply(scene, { ...DEFAULT_SETTINGS, shadows: false, softShadows: false, shadowSize: 512 });
    expect(shadowMap).toMatchObject({ enabled: false, type: THREE.PCFShadowMap });
    expect(light.shadow.mapSize.toArray()).toEqual([512, 256]);
    expect(dispose).toHaveBeenCalledOnce();
    expect(material.version).toBe(1);
    g.restore();
    expect(shadowMap).toMatchObject({ enabled: true, type: THREE.PCFSoftShadowMap });
    expect(light.shadow.mapSize.toArray()).toEqual([2048, 1024]);
    expect(material.version).toBe(2);
  });
  it('brightness and rare shadow updates last only for the draw', () => {
    const { g, renderer, shadowMap } = setup();
    const seen: unknown[] = [];
    for (const frame of [4, 5]) {
      shadowMap.needsUpdate = false;
      g.draw(frame, { ...DEFAULT_SETTINGS, shadowEvery: 2, exposure: 2 }, () => seen.push([renderer.toneMappingExposure, shadowMap.autoUpdate, shadowMap.needsUpdate]));
    }
    expect(seen).toEqual([[3, false, true], [3, false, false]]);
    expect(renderer.toneMappingExposure).toBe(1.5);
    expect(shadowMap.autoUpdate).toBe(true);
  });
});
