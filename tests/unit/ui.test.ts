import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Graphics } from '../../src/core/graphics';
import { alphaOf, barRoomOf, barShiftOf, chooseContent, withoutFilmBars, contentIn, cursorY, drawPageUi, liftOwn, type Layout, type TextItem, unstretched, OwnAim, viewOf, withoutShades, fillingOf, cutOf, blurOf, isWhole } from '../../src/core/page-ui';
import { clearSettings, DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../src/core/settings';
import { YawFollower } from '../../src/core/flat-screen';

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
  it('a profile that knows the menus overrules the guess', () => {
    const wordy = layout({ items: Array.from({ length: 11 }, () => text()) });
    expect(chooseContent(wordy, { ...off, menu: false }).state).toBe('empty');
    expect(chooseContent(wordy, { ...off, hud: true, menu: false }).state).toBe('hud');
    expect(chooseContent(play, { ...off, menu: true }).state).toBe('menu');
  });
  it('open settings hide the page', () => {
    expect(chooseContent(play, { ...off, settingsOpen: true }).items).toEqual([text(true)]);
  });
});

it('a HUD that is only a picture is shown, too', () => {
  expect(chooseContent(layout({}), { ...off, hud: true, menu: false, pictures: true }).state).toBe('hud');
  expect(chooseContent(layout({}), { ...off, hud: false, menu: false, pictures: true }).state).toBe('empty');
});

it('gradients across the whole picture are left out, until it is undone', () => {
  const drawn: unknown[] = [];
  class Context { fillStyle: unknown = '#000'; scale = 2; getTransform() { return { a: this.scale }; } fillRect(...a: number[]) { drawn.push(a[2]); } }
  const ctx = new Context(), canvas = { width: 200, getContext: () => ctx } as unknown as HTMLCanvasElement;
  const undo = withoutShades(canvas), gradient = { addColorStop() {} };
  ctx.fillRect(0, 0, 100, 10);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 100, 10);
  ctx.fillRect(0, 0, 40, 10);
  expect(drawn).toEqual([100, 40]);
  undo();
  ctx.fillRect(0, 0, 100, 10);
  expect(drawn).toEqual([100, 40, 100]);
});

it('pictures of the page are drawn in their place, under the text', () => {
  const calls: string[] = [];
  const ctx = new Proxy({ canvas: { width: 200, height: 200 }, drawImage: (...a: unknown[]) => calls.push('image ' + a.slice(1).join()), fillText: () => calls.push('text') } as object,
    { get: (t, k) => (k in t ? t[k as never] : () => {}), set: () => true }) as CanvasRenderingContext2D;
  const item = { ...text(), x: 0, y: 0, w: 1, h: 1, size: 1, color: '#fff', opacity: 1 };
  const canvas = {} as HTMLCanvasElement;
  drawPageUi(ctx, { x: 0, y: 0, w: 100, h: 100 }, { state: 'menu', items: [item], boxes: [], pictures: [{ canvas, x: 10, y: 20, w: 30, h: 40 }] }, '', 'none');
  expect(calls).toEqual(['image 20,40,60,80', 'text']);

  const clips: string[] = [];
  const clipped = new Proxy({ canvas: { width: 200, height: 200 }, rect: (...a: number[]) => clips.push(a.join()), clip: () => clips.push('clip'), drawImage: () => clips.push('image') } as object,
    { get: (t, k) => (k in t ? t[k as never] : () => {}), set: () => true }) as CanvasRenderingContext2D;
  drawPageUi(clipped, { x: 0, y: 0, w: 100, h: 100 }, { state: 'menu', items: [], boxes: [], pictures: [{ canvas, x: 10, y: -20, w: 30, h: 90, clip: { x: 10, y: 5, w: 30, h: 40 } }] }, '', 'none');
  const under: string[] = [];
  const backed = new Proxy({ canvas: { width: 200, height: 200 }, fillRect: (...a: number[]) => under.push('back ' + a.join()), drawImage: () => under.push('image') } as object,
    { get: (t, k) => (k in t ? t[k as never] : () => {}), set: () => true }) as CanvasRenderingContext2D;
  drawPageUi(backed, { x: 0, y: 0, w: 100, h: 100 }, { state: 'hud', items: [], boxes: [], pictures: [{ canvas, x: 10, y: 20, w: 30, h: 40, back: '#123' }] }, '', 'none');
  expect(under, 'the page\'s colour under it').toEqual(['back 20,40,60,80', 'image']);

  expect(clips, 'only what its container shows').toEqual(['20,10,60,80', 'clip', 'image']);
});

it('a part of the picture gets what is on it, in its place', () => {
  const at = (x: number, y: number) => ({ ...text(), x, y, w: 10, h: 10, size: 10, color: '#fff', opacity: 1 });
  const content = { state: 'hud' as const, items: [at(5, 5), at(600, 300)], boxes: [] };
  expect(contentIn(content, { x: 0, y: 0, w: 320, h: 180 }).items).toEqual([content.items[0]]);
  expect(contentIn(content, { x: 20, y: 0, w: 320, h: 180 }).items, 'its backing reaches over the edge').toHaveLength(1);
  expect(contentIn(content, { x: 320, y: 0, w: 200, h: 180 }).items).toEqual([]);

  const moves: number[][] = [];
  const ctx = new Proxy({ canvas: { width: 10, height: 10 }, setTransform: (...a: number[]) => moves.push(a.slice(4)) } as object,
    { get: (t, k) => (k in t ? t[k as never] : () => {}), set: () => true }) as CanvasRenderingContext2D;
  drawPageUi(ctx, { x: 0, y: -10, w: 100, h: 100 }, content, '', 'none', { width: 200, height: 200 }, { x: 50, y: 0 });
  expect(moves).toEqual([[-50, -0], [-50, 20], [-50, 20]]);
});

it('a full-window canvas laid out for an eye keeps its proportions on the screen', () => {
  const box = { left: 0, top: 0, width: 1280, height: 720 };
  expect(unstretched(box, { width: 1200, height: 1200 })).toEqual({ left: 280, top: 0, width: 720, height: 720 });
  expect(unstretched(box, { width: 2560, height: 1440 }), 'nothing to do').toBeNull();
});

it('our row of buttons moves above the page, the page stays', () => {
  const bar = { bottom: 148, height: 40 }; // inside a dialog of the page
  const shift = barShiftOf(bar);
  expect(shift).toBe(156);
  expect(barShiftOf(null)).toBe(0);
  const items = [{ ...text(), y: 10 }, { ...text(true), y: 114 }];
  expect(liftOwn({ state: 'menu', items, boxes: [] }, shift).items.map((i) => i.y)).toEqual([10, -42]);
  const row = { left: 100, right: 300, top: 8, bottom: 48 };
  expect([60, 48, 20, 0].map((y) => cursorY({ x: 200, y }, row, 56)), 'pushed up, the mouse is on the row').toEqual([60, -8, -28, -28]);
  expect(cursorY({ x: 50, y: 0 }, row, 56), 'beside it').toBe(0);
  expect(cursorY({ x: 200, y: 0 }, null, 0)).toBe(0);
  expect(viewOf(layout({}), null, barRoomOf(bar))).toEqual({ x: 0, y: -56, w: 100, h: 156 });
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
  it('a page that switched its shadows off keeps its shaders for as long as the shadow maps are there', () => {
    for (const drop of [(l: THREE.DirectionalLight) => { l.shadow.map = null; }, (l: THREE.DirectionalLight) => { l.shadow.map!.dispose(); }]) {
      const { g, scene, shadowMap, light, material } = setup(), draw = () => g.draw(9, DEFAULT_SETTINGS, () => {});
      light.shadow.map = new THREE.WebGLRenderTarget(8, 8) as typeof light.shadow.map;
      shadowMap.enabled = false;
      const { version } = material;
      g.apply(scene, DEFAULT_SETTINGS);
      draw();
      shadowMap.enabled = true;
      draw();
      shadowMap.enabled = false;
      draw();
      expect(material.version).toBe(version);
      drop(light);
      draw();
      draw();
      expect(material.version, 'told once').toBe(version + 1);
      shadowMap.enabled = true;
      draw();
      expect(material.version, 'and when they are back').toBe(version + 2);
    }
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

describe('the page aims with pieces of its own, and ours is in the world', () => {
  const box = (x: number, y: number, w: number, h: number, color = '#fff') => ({ x, y, w, h, kind: 'plate' as const, own: false, color });
  const cross = (open = 0, color = '#fff') => [box(622 - open, 359, 10, 2, color), box(648 + open, 359, 10, 2, color), box(639, 342 - open, 2, 10, color), box(639, 368 + open, 2, 10, color)];
  const hit = [box(625, 345, 8, 8), box(647, 345, 8, 8), box(625, 367, 8, 8), box(647, 367, 8, 8)];
  const rest = [box(590, 400, 100, 6), box(20, 650, 120, 40)];
  const text = (s: string, x: number) => ({ text: s, x, y: 350, w: 12, h: 20, own: false }) as TextItem;
  const look = (aim: OwnAim, now: number, boxes: Layout['boxes'], items: TextItem[] = []) => aim.without({ state: 'hud', items, boxes }, { width: 1280, height: 720 }, 0.1, now);
  const still = (aim: OwnAim) => { for (let t = 0; t <= 700; t += 100) look(aim, t, [...cross(), ...rest]); };

  it('its crosshair goes, also when it opens and turns red; the bar and the words beside it stay', () => {
    const aim = new OwnAim();
    still(aim);
    expect(look(aim, 800, [...cross(), ...rest]).boxes).toEqual(rest);
    aim.shotAt = 900;
    expect(look(aim, 900, [...cross(6, '#f00'), ...rest]).boxes).toEqual(rest);
    for (let t = 1500; t <= 2200; t += 100) look(aim, t, [], [text('+', 634), text('8', 640), text('+', 100)]);
    expect(look(aim, 2300, [], [text('+', 634), text('8', 640), text('+', 100)]).items.map((i) => [i.text, i.x])).toEqual([['8', 640], ['+', 100]]);
  });

  it('the mark of a hit stays, also when one shot follows the other for long', () => {
    const aim = new OwnAim();
    still(aim);
    for (let t = 800; t <= 4000; t += 100) {
      aim.shotAt = t;
      expect(look(aim, t, [...cross(), ...hit, ...rest]).boxes).toEqual([...hit, ...rest]);
    }
    expect(look(aim, 4300, [...cross(), ...hit, ...rest]).boxes, 'the last one fades').toEqual([...hit, ...rest]);
    expect(look(aim, 4400, [...cross(), ...rest]).boxes).toEqual(rest);
  });
});

it('an emblem that is cut out has the colour of what covers it, not of its edge', () => {
  const el = { clipPath: 'polygon(0 0, 100% 0, 50% 100%)', width: '68px', height: '68px' }, over = { content: '""', position: 'absolute', opacity: '1', width: '65px', height: '65px', backgroundColor: 'rgb(8, 27, 38)', backgroundImage: 'none' };
  const of = (cs: object, before: object) => fillingOf({} as Element, cs as never, { getComputedStyle: (_: Element, which?: string) => (which === '::before' ? before : { content: 'none' }) } as never);
  expect(of(el, over)).toBe('rgb(8, 27, 38)');
  expect(of({ ...el, clipPath: 'none' }, over)).toBeNull();
  expect(of(el, { ...over, height: '1px' })).toBeNull();
  expect(of(el, { ...over, backgroundColor: 'rgba(8, 27, 38, 0.2)' })).toBeNull();
});

it('a shape that is cut out of its box takes only a part of it', () => {
  expect(cutOf('none', 100, 50)).toBe(1);
  expect(cutOf('polygon(0px 0px, 100% 0px, 100% 100%)', 100, 50)).toBeCloseTo(0.5);
  expect(cutOf('polygon(10px 0px, 100% 0px, calc(100% - 10px) 100%, 0px 100%)', 100, 50)).toBeCloseTo(0.9);
  expect(cutOf('polygon(100% 0px, calc(100% - 95px) 0px, calc(100% - 137px) 18.5px, calc(100% - 143px) 46px, calc(100% - 132px) 70px, calc(100% - 31px) 83px, calc(100% - 8px) 100%, 100% 100%)', 167, 106), 'a corner that is turned over').toBeLessThan(0.7);
});

it('only a panel that is the same all over hides what is behind it', () => {
  const of = (backgroundColor: string, backgroundImage = 'none', maskImage = 'none') => isWhole({ backgroundColor, backgroundImage, maskImage });
  expect(of('rgba(14, 22, 34, 0.9)')).toBe(true);
  expect(of('rgba(0, 0, 0, 0)', 'linear-gradient(rgb(1, 2, 3), rgba(4, 5, 6, 0.95))')).toBe(true);
  expect(of('rgba(0, 0, 0, 0)', 'radial-gradient(rgba(0, 0, 0, 0) 40%, rgb(0, 0, 0) 41%)')).toBe(false);
  expect(of('rgba(0, 0, 0, 0)', 'linear-gradient(rgba(8, 14, 24, 0.82), rgba(8, 14, 24, 0.62) 40%)'), 'a thin one darkens').toBe(true);
  expect(of('rgb(0, 0, 0)', 'none', 'radial-gradient(rgba(0, 0, 0, 0) 40%, rgb(0, 0, 0) 41%)')).toBe(false);
  expect(blurOf({ backdropFilter: 'saturate(1.2) blur(6px)' })).toBe(6);
  expect(blurOf({ backdropFilter: 'none' })).toBe(0);
});

describe('the black bars of a film', () => {
  const size = { width: 1280, height: 720 }, bar = (y: number, h = 76, more = {}) => ({ kind: 'plate', own: false, x: 0, y, w: 1280, h, color: 'rgb(0, 0, 0)', ...more }) as Layout['boxes'][number];
  const skip = { text: 'Skip', own: false, x: 1180, y: 670, w: 40, h: 16 } as TextItem, plate = bar(500, 60, { x: 400, w: 480, color: 'rgb(90, 20, 30)' });
  it('are left out, and what stands on them stays', () => {
    expect(withoutFilmBars([bar(0), plate, bar(644)], [skip], size)).toEqual([plate]);
    expect(chooseContent(layout({ ...size, items: [skip], boxes: [bar(0), bar(644)] }), { ...off, hud: true, menu: false })).toMatchObject({ state: 'hud', items: [skip], boxes: [] });
  });
  it.each([
    ['only one of them', [bar(0)], []],
    ['two of different heights', [bar(0), bar(600, 120)], []],
    ['with a text on each of them', [bar(0), bar(644)], [skip, { ...skip, y: 20 }]],
    ['of a colour', [bar(0, 76, { color: 'rgb(40, 60, 90)' }), bar(644, 76, { color: 'rgb(40, 60, 90)' })], []],
    ['you can see through', [bar(0, 76, { color: 'rgba(0, 0, 0, 0.5)' }), bar(644, 76, { color: 'rgba(0, 0, 0, 0.5)' })], []],
    ['not as wide as the window', [bar(0, 76, { w: 900 }), bar(644, 76, { w: 900 })], []],
  ] as Array<[string, Layout['boxes'], TextItem[]]>)('%s: a part of the HUD', (_n, boxes, items) => {
    expect(withoutFilmBars(boxes, items, size)).toBe(boxes);
  });
});
