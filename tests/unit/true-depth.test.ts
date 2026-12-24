import { BufferGeometry, Float32BufferAttribute, type BufferAttribute, Matrix4, Mesh, BoxGeometry, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { comesTo, lensIn, SPOTS, strengthOf, asScreen } from '../../src/core/lens-check';
import { netOf, stepOf, straight, worthIt } from '../../src/core/lens-grid';
import { lensFor, put, SideView, surrounds } from '../../src/core/side-views';
import { ViewChain, worldOf } from '../../src/core/view-chain';
import { aroundBoth, roundEye } from '../../src/core/eye-frames';

const target = (width = 100, height = 50) => ({ width, height, texture: new Texture() }) as never as { texture: Texture };
const step = (...reads: Array<{ texture: Texture }>) => new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: Object.fromEntries(reads.map((t, i) => ['m' + i, { value: t.texture }])) }));
const flat = new OrthographicCamera(), flatCamera = flat;

describe('ViewChain: what the finished picture is made of', () => {
  const world = new Scene(), car = new Scene(), crowd = new Scene();
  const eye = new PerspectiveCamera(60, 2, 0.1, 100), driver = new PerspectiveCamera(60, 2, 0.1, 12), lamp = new PerspectiveCamera(55, 2, 0.1, 40);
  const outside = target(), inside = target(), light = target(2560, 1280), between = target();
  const frame = (c: ViewChain, now: number, last = step(between, inside)) => {
    const note = (o: never, cam: never, t: unknown, n: number) => c.note(o, cam, t as never, n, now, [2]);
    note(crowd as never, lamp as never, light, 9e6);
    note(world as never, eye as never, outside, 1000);
    note(car as never, driver as never, inside, 2000);
    note(step(outside) as never, flat as never, between, 2);
    note(last as never, flat as never, null, 2);
  };
  it('a light map is no part of it, however large', () => {
    const c = new ViewChain();
    frame(c, 0); frame(c, 16);
    expect(new Set(c.seen.map((s) => s.scene))).toEqual(new Set([world, car]));
    expect(c.world?.camera, 'the world reaches furthest').toBe(eye);
  });
  it('a map that a step reads as well has another shape', () => {
    const c = new ViewChain(), beam = new PerspectiveCamera(55, 1, 0.1, 400), map = target(1024, 1024);
    c.note(crowd as never, beam as never, map as never, 9e6, 0, [2]);
    frame(c, 0, step(between, inside, map)); frame(c, 16, step(between, inside, map));
    expect(c.world?.camera).toBe(eye);
  });
  it('a page that draws straight to the screen tells nothing', () => {
    const c = new ViewChain();
    c.note(world as never, eye as never, null, 1000, 0, [2]);
    c.note(step() as never, flat as never, null, 2, 0, [2]);
    expect(c.world).toBeNull();
  });
  it('what the player holds, drawn straight over the world', () => {
    const over = { wipes: false, corner: false }, play = (first: object, second: object) => {
      const c = new ViewChain();
      for (let now = 0; now < 1000; now += 16) {
        c.note(world as never, eye as never, null, 1000, now, [2], first as never);
        c.note(car as never, driver as never, null, 50, now, [2], second as never);
      }
      return c;
    };
    const c = play(over, over);
    expect([c.apart, c.world?.scene, c.seen.length]).toEqual([true, world, 2]);
    expect(play({ ...over, wipes: true }, over).apart, 'only the first draw of a frame clears the screen').toBe(true);
    expect(play(over, { ...over, corner: true }).apart, 'a map in the corner').toBe(false);
    expect(play(over, { ...over, wipes: true }).apart, 'nothing is left of the world').toBe(false);
  });
  it('a page that stops to use buffers: what was known of them is over', () => {
    const c = new ViewChain(), race = new PerspectiveCamera(60, 2, 0.1, 100);
    frame(c, 0); frame(c, 16);
    expect(c.world?.camera).toBe(eye);
    for (let now = 32; now < 2000; now += 16) c.note(world as never, race as never, null, 1000, now, [2]);
    expect(c.world).toBeNull();
    expect(c.seen).toEqual([]);
  });
  it('one camera draws two worlds: the car, and how fast the hands in it move', () => {
    const c = new ViewChain(), hands = new Scene(), flow = target();
    for (let now = 0; now < 1000; now += 16) {
      c.note(hands as never, driver as never, flow as never, 100, now, [2]);
      frame(c, now, step(between, inside, flow));
      if (now > 300) expect(new Set(c.seen.map((s) => s.scene))).toEqual(new Set([world, car, hands]));
    }
  });
  it('a page that is busy for a second in the middle of its frame has lost nothing of its picture', () => {
    const c = new ViewChain(), mix = step(outside), last = step(between, inside);
    for (let now = 0; now < 60_000; now += 1000) {
      c.note(world as never, eye as never, outside as never, 1000, now, [2]);
      c.note(car as never, driver as never, inside as never, 2000, now + 900, [2]);
      c.note(mix as never, flat as never, between as never, 2, now + 900, [2]);
      c.note(last as never, flat as never, null, 2, now + 900, [2]);
      if (now) expect([c.world?.camera === eye, c.seen.length]).toEqual([true, 2]);
    }
  });
  it('a sky reaches further, but there is little in it', () => {
    const s = (far: number, triangles: number) => ({ scene: world, camera: new PerspectiveCamera(60, 2, 0.1, far), triangles, at: 0 }) as never;
    const land = s(100, 1000);
    expect(worldOf([s(9000, 12), land, s(5, 5000)])).toBe(land);
  });
});

it('lensFor: a camera that shows a part of the picture shows the same part of the eye\'s', () => {
  const page = new PerspectiveCamera(60, 1, 0.1, 10).projectionMatrix, eye = page.clone();
  eye.elements[0] = 0.9; eye.elements[5] = 0.8; eye.elements[8] = -0.24; eye.elements[9] = -0.19;
  // The lower quarter of the picture.
  const crop = new Matrix4().set(1, 0, 0, 0, 0, 4, 0, 3, 0, 0, 1, 0, 0, 0, 0, 1);
  const own = crop.clone().multiply(page), out = lensFor(new Matrix4(), own, [page], eye), right = crop.clone().multiply(eye);
  const p = new Vector3(0.3, -0.5, -2), a = p.clone().applyMatrix4(out), b = p.clone().applyMatrix4(right);
  expect(a.x).toBeCloseTo(b.x); expect(a.y).toBeCloseTo(b.y);
  // One with another angle of view sees as wide as the eye.
  const wide = lensFor(new Matrix4(), new PerspectiveCamera(30, 1, 0.1, 10).projectionMatrix, [page], eye);
  for (const i of [0, 5, 8, 9]) expect(wide.elements[i]).toBeCloseTo(eye.elements[i]!);
});

it('lensFor: a small part away from the middle is cut out of the lens that the page has found', () => {
  const page = new PerspectiveCamera(60, 1, 0.1, 10).projectionMatrix, eye = page.clone();
  eye.elements[0] = 0.9; eye.elements[5] = 0.8; eye.elements[8] = -0.24; eye.elements[9] = -0.19;
  // A wiper of a car that gets a picture of its own.
  const crop = new Matrix4().set(4, 0, 0, 1.6, 0, 2, 0, -0.4, 0, 0, 1, 0, 0, 0, 0, 1), right = crop.clone().multiply(eye);
  for (const found of [eye, page]) {
    const out = lensFor(new Matrix4(), crop.clone().multiply(found), [page, eye, page], eye, found);
    for (const i of [0, 5, 8, 9]) expect(out.elements[i]).toBeCloseTo(right.elements[i]!);
  }
  // Another angle of view: looking straight ahead, with a shake that smooths the edges, or with the middle that the eye has.
  const near = new PerspectiveCamera(30, 1, 0.1, 10).projectionMatrix, shaken = near.clone(), kept = near.clone();
  shaken.elements[8] = 0.002; kept.elements[8] = -0.24; kept.elements[9] = -0.19;
  for (const own of [near, shaken, kept]) {
    const wide = lensFor(new Matrix4(), own, [page, eye, page], eye, eye);
    for (const i of [0, 5, 8, 9]) expect(wide.elements[i]).toBeCloseTo(eye.elements[i]!);
  }
});

it('surrounds: a cockpit is around the player, a weapon is not', () => {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial()); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
  const camera = new PerspectiveCamera(), place = new Matrix4().makeTranslation(-0.3, 1.1, 0.2);
  expect(surrounds(new Scene().add(box(2, 0.1, 3, 0, 0.3, 0)) as never, camera as never, place as never)).toBe(true);
  expect(surrounds(new Scene().add(box(0.1, 0.1, 0.8, 0, 0.9, -0.5)) as never, camera as never, place as never)).toBe(false);
});

it('SideView: the page finds in its camera what the eye sees, and gets its own place back', () => {
  const camera = new PerspectiveCamera(), scene = new Scene(), eye = new Matrix4().makeTranslation(5, 0, 0);
  camera.position.set(1, 2, 3); camera.updateMatrixWorld();
  const { updateMatrixWorld } = camera, v = new SideView([scene] as never, camera as never), own = camera.matrixWorld.clone();
  v.see(() => ({ place: eye, projection: camera.projectionMatrix }) as never);
  expect(camera.matrixWorld.equals(eye)).toBe(true);
  camera.position.x = 2; camera.updateMatrixWorld();
  expect(camera.matrixWorld.equals(eye)).toBe(true);
  expect(v.page.elements[12]).toBe(2);
  v.rest();
  expect(camera.matrixWorld.elements[12]).toBe(2);
  v.dispose();
  expect(camera.updateMatrixWorld).toBe(updateMatrixWorld);
  expect(put(new Matrix4() as never, own as never).elements).toEqual(own.elements);
});

describe('the lens of the page', () => {
  const side = 256;
  /** `to`: where the page's steps bring what was that far from the middle. */
  const picture = (to: (far: number) => number, lit = true) => {
    const px = new Uint8Array(side * side * 4);
    if (lit) for (const [x, y] of SPOTS) {
      const far = Math.hypot(x, y), k = to(far) / far, [cx, cy] = [x, y].map((n) => ((n * k + 1) / 2) * side) as [number, number];
      for (let j = Math.round(cy - 4); j < Math.round(cy + 4); j++) for (let i = Math.round(cx - 4); i < Math.round(cx + 4); i++) px.fill(255, (j * side + i) * 4, (j * side + i) * 4 + 3);
    }
    return px;
  };
  const dark = picture((r) => r, false);
  it('finds where a spot has come to', () => { expect(comesTo(picture((r) => r), dark, side, 0.5625, 0, 0.2)!.x).toBeCloseTo(0.5625, 2); });
  it('a picture that is left as it is', () => { expect(strengthOf(picture((r) => r), dark)).toBe(0); });
  it('a barrel makes the middle larger', () => { expect(strengthOf(picture((r) => r * (1.15 - 0.3 * r * r)), dark)).toBeCloseTo(1 / 1.15, 1); });
  it('how far it is bent away from the middle', () => {
    // where a place of the picture was before: p * (0.83 + 0.17 * p²)
    const to = (r: number) => { let p = r; for (let i = 0; i < 40; i++) p -= (p * (0.83 + 0.17 * p * p) - r) / (0.83 + 0.51 * p * p); return p; };
    const { bend } = lensIn(picture(to), dark)!;
    expect(bend.a).toBeCloseTo(0.83, 1);
    expect(bend.x).toBeCloseTo(0.17, 1);
    expect(bend.y).toBeCloseTo(0.17, 1);
  });
  it('a net in the place of the page\'s rectangle: every corner has the page\'s own numbers, and stands where a straight picture has it', () => {
    const bend = { a: 0.83, x: 0.17, y: 0.1 }, k = 0.83, big = new BufferGeometry();
    big.setAttribute('position', new Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
    big.setAttribute('uv', new Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
    for (const flat of [new PlaneGeometry(2, 2), big]) {
      const { position, uv } = netOf(flat as never, bend, k, 8)!.attributes as never as Record<'position' | 'uv', BufferAttribute>;
      let edge = 0;
      for (let i = 0; i < position.count; i++) {
        const [x, y] = straight(bend, k, uv.getX(i) * 2 - 1, uv.getY(i) * 2 - 1);
        expect(position.getX(i)).toBeCloseTo(x, 5);
        expect(position.getY(i)).toBeCloseTo(y, 5);
        edge = Math.max(edge, uv.getX(i));
      }
      expect(edge).toBe(1);
      expect(stepOf(new Mesh(flat, new ShaderMaterial()) as never, flatCamera as never)).toBeTruthy();
    }
    expect(stepOf(new Mesh(new BoxGeometry(2, 2, 2), new ShaderMaterial()) as never, flatCamera as never)).toBeNull();
    expect(worthIt(bend, k)).toBe(true);
    expect(worthIt({ a: 1.1, x: -0.1, y: -0.1 }, 1.1), 'the edges would stay empty').toBe(false);
  });
  it('nothing to be seen', () => { expect(strengthOf(dark, dark)).toBeNull(); });
  it('roundEye: straight ahead is in the same place of the eye\'s picture', () => {
    const projectionMatrix = new Matrix4().fromArray([0.903, 0, 0, 0, 0, 0.8354, 0, 0, -0.2424, -0.193, -1, -1, 0, 0, -0.1, 0]);
    const e = roundEye({ projectionMatrix, matrixWorld: new Matrix4(), viewport: { x: 0, y: 0, z: 2688, w: 2880 } } as never, 1);
    const at = (p: number, n: number, x: number, w: number) => x + ((n * 0 - p + 1) / 2) * w, v = e.viewport!, q = e.projectionMatrix.elements;
    expect(at(q[8]!, 0, v.x, v.z)).toBeCloseTo(at(-0.2424, 0, 0, 2688), -0.5);
    expect(at(q[9]!, 0, v.y, v.w)).toBeCloseTo(at(-0.193, 0, 0, 2880), -0.5);
    expect((q[0]! * v.z) / 2688, 'as large').toBeCloseTo(0.903, 2);
  });
});

it('a buffer that stands for the screen gets its color space, also where three.js still has the old name for it next to the new one', () => {
  const texture = (colorSpace: string) => ({ colorSpace, get encoding() { return this.colorSpace === 'srgb' ? 3001 : 3000; }, set encoding(e: number) { this.colorSpace = e === 3001 ? 'srgb' : ''; } });
  for (const space of ['srgb', 'srgb-linear']) {
    const to = { texture: texture('') }, screen = { isXRRenderTarget: true, texture: texture(space) };
    asScreen(to as never, screen as never);
    expect(to).toMatchObject({ isXRRenderTarget: true, texture: { colorSpace: space } });
  }
  const old = { texture: { encoding: 3000 } };
  asScreen(old as never, { texture: { encoding: 3001 } } as never);
  expect(old.texture).toEqual({ encoding: 3001 });
});

it('aroundBoth: what either eye sees at its edges is in view, and nothing more', () => {
  const lens = (l: number, r: number, b: number, t: number) => new Matrix4().set(2 / (r - l), 0, (r + l) / (r - l), 0, 0, 2 / (t - b), (t + b) / (t - b), 0, 0, 0, -1, -0.2, 0, 0, -1, 0);
  const both = aroundBoth([lens(-1.4, 0.8, -1.2, 0.9), lens(-0.8, 1.4, -1.1, 1)]);
  both.elements.forEach((n, i) => expect(n).toBeCloseTo(lens(-1.4, 1.4, -1.2, 1).elements[i]!, 6));
});
