import { expect, it } from 'vitest';
import { add, CameraFinder, isRightHanded, lensOfEye, matricesOf, middleOf, raysOf, reaches, readCamera, scale, sidesOf, UpAxis, usualPlace, type PageCamera, type Vec } from '../../src/core/gpu-camera';
import { GpuRig, levelled } from '../../src/core/gpu-rig';
import { DEFAULT_SETTINGS } from '../../src/core/settings';

const unit = (v: Vec): Vec => scale(v, 1 / Math.hypot(...v));
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** y is up, right-handed. */
function camera(at: Vec, forward: Vec, more: Partial<PageCamera> = {}): PageCamera {
  const f = unit(forward), right = unit(cross(f, [0, 1, 0]));
  return { at, forward: f, right, up: cross(right, f), sx: 1, ox: 0, sy: 1.6, oy: 0, a: 1.001, b: -0.1, ...more };
}
const viewProjection = (c: PageCamera) => [...new Float32Array(matricesOf(c).viewProjection)];
const near = (v: readonly number[]) => v.map((n) => expect.closeTo(n, 3));

it('reads a camera back from its view-projection matrix', () => {
  const c = camera([12, 3, -40], [1, -0.2, 0.7], { ox: 0.1, oy: -0.05 });
  const r = readCamera(viewProjection(c))!;
  for (const k of ['at', 'right', 'up', 'forward'] as const) expect(r[k]).toEqual(near(c[k]));
  for (const k of ['sx', 'sy', 'ox', 'oy', 'a', 'b'] as const) expect(r[k]).toBeCloseTo(c[k], 3);
  expect(isRightHanded(r)).toBe(true);
});

it('other matrices are not cameras', () => {
  const identity = Array.from({ length: 16 }, (_, i) => (i % 5 ? 0 : 1));
  expect(readCamera(identity)).toBeNull();
  expect(readCamera(new Array(16).fill(0))).toBeNull();
  const light = viewProjection(camera([0, 0, 0], [0, -1, 0.1]));
  for (let c = 0; c < 4; c++) light[c * 4 + 3] = c === 3 ? 1 : 0; // no perspective
  expect(readCamera(light)).toBeNull();
});

const ASPECT = 1.6;
/** What a page writes: its matrix, the inverse, the eye. */
const buffer = (c: PageCamera, rest: number[] = []) => new Float32Array([...viewProjection(c), ...matricesOf(c).viewProjectionInverse, ...c.at, 1, ...rest]);
const look = (f: CameraFinder, data: Float32Array, before: PageCamera | null = null) => {
  const seen = f.camera(data, 0, data.length * 4, ASPECT)!;
  f.confirm(seen.key);
  return { camera: seen.camera, spots: f.spots(data, 0, data.length * 4, seen.camera, before) };
};

it('finds what the page has made out of its camera', () => {
  const { spots } = look(new CameraFinder(), buffer(camera([12, 3, -40], [1, -0.2, 0.7])));
  expect(spots).toEqual([
    { at: 0, kind: 'viewProjection', before: false }, { at: 16, kind: 'viewProjectionInverse', before: false }, { at: 32, kind: 'at', before: false },
  ]);
});

it('finds the size of the view beside its directions', () => {
  const c = camera([12, 3, -40], [1, -0.2, 0.7]), rays = [...c.right, 1 / c.sx, ...c.up, 1 / c.sy, ...c.forward, 0.1];
  expect(look(new CameraFinder(), buffer(c, rays)).spots.slice(3)).toEqual([
    { at: 36, kind: 'right', before: false, wide: true }, { at: 40, kind: 'up', before: false, wide: true }, { at: 44, kind: 'forward', before: false },
  ]);
  expect(look(new CameraFinder(), buffer(c, [...c.right, 7])).spots.at(-1)).toEqual({ at: 36, kind: 'right', before: false });
});

it('rays through the picture of an eye go where its matrix puts them', () => {
  const eye = camera([1, 2, 3], [1, 0.3, 0.5], { sx: 0.9, ox: 0.24, sy: 0.83, oy: 0.19 }), m = viewProjection(eye), [x, y] = [0.7, -0.4];
  const p = add(eye.at, scale(add(middleOf(eye), scale(eye.right, x / eye.sx), scale(eye.up, y / eye.sy)), 20));
  const clip = [0, 1, 3].map((r) => m[r]! * p[0] + m[4 + r]! * p[1] + m[8 + r]! * p[2] + m[12 + r]!) as unknown as Vec;
  expect([clip[0] / clip[2], clip[1] / clip[2]]).toEqual(near([x, y]));
});

it('finds what looks up a place in the last picture, also while the page stands still', () => {
  const a = camera([1, 2, 3], [1, 0.2, 1]), b = camera([1.2, 2, 3], [1, 0.1, 1.1]);
  const rows = (c: PageCamera) => [...scale(c.right, c.sx), 7, ...scale(c.up, c.sy), 7, ...c.forward, 0.9];
  const seen = (f: CameraFinder, c: PageCamera, older: PageCamera, before?: PageCamera) => look(f, buffer(c, rows(older)), before).spots.filter((s) => s.at >= 36);
  const f = new CameraFinder(), first = look(f, buffer(a, rows(a)));
  expect(first.spots.at(-1)).toEqual({ at: 36, kind: 'rows', before: true });
  expect(seen(f, b, a, first.camera)).toEqual([{ at: 36, kind: 'rows', before: true }]);
  const square = camera([1, 2, 3], [1, 0.2, 1], { sx: 1, sy: 1 });
  expect(new CameraFinder().spots(new Float32Array(rows(square)), 0, 48, square, null).map((s) => s.kind), 'where it looks now').toEqual(['right', 'up', 'forward']);
});

it('finds what rays through the picture are built from, and makes them for an uneven eye', () => {
  const c = camera([1, 2, 3], [1, 0.2, 1]), rays = [...scale(c.right, 1 / c.sx), 7, ...scale(c.up, 1 / c.sy), 7, ...c.forward, 0.1];
  const same = camera([1, 2, 3], [1, 0.2, 1], { sx: 1.8 }), of = (s: PageCamera) => [...scale(s.right, 1 / s.sx), 7, ...scale(s.up, 1 / s.sy), 7, ...s.forward, 0.1];
  const spots = (s: PageCamera, data: number[]) => new CameraFinder().spots(new Float32Array(data), 0, 48, s, null);
  expect(spots(same, of(same))).toEqual([{ at: 0, kind: 'rays', before: false }]);
  expect(spots(same, rays).map((s) => s.kind)).not.toContain('rays');
  const eye = camera([0, 0, 0], [1, 0.3, 0.5], { sx: 0.9, ox: 0.24, sy: 0.83, oy: 0.19 }), m = viewProjection(eye), [r, u, f] = raysOf(eye) as [Vec, Vec, Vec];
  const p = add(f, scale(r, 0.7), scale(u, -0.4)), clip = [0, 1, 3].map((k) => m[k]! * p[0] + m[4 + k]! * p[1] + m[8 + k]! * p[2]);
  expect([clip[0]! / clip[2]!, clip[1]! / clip[2]!]).toEqual(near([0.7, -0.4]));
});

it('knows whether a box is in view', () => {
  const sides = sidesOf(camera([0, 0, 0], [0, 0, -1], { sx: 1, ox: 0.5, sy: 1 })); // sees from -1.5 to 0.5 at a distance of 1
  const at = (x: number, z: number, e = 0.1) => reaches(sides, x, 0, z, e, e, e);
  expect([at(-14, -10), at(-16, -10), at(4, -10), at(6, -10)]).toEqual([true, false, true, false]);
  expect([at(6, -10, 2), at(0, 10), at(0, 1, 3)]).toEqual([true, false, true]);
});

it('finds the camera of the last frame', () => {
  const f = new CameraFinder(), a = camera([1, 2, 3], [1, 0, 1]), b = camera([1.2, 2, 3], [1, 0, 1.1]);
  const first = look(f, buffer(a, viewProjection(a)));
  expect(look(f, buffer(b, viewProjection(a)), first.camera).spots).toContainEqual({ at: 36, kind: 'viewProjection', before: true });
});

it('what is equal to the camera by chance is left alone', () => {
  const f = new CameraFinder(), sun = unit([1, 0.4, 0.7]);
  // At the start the camera stands in the middle of the world and looks along an axis: zeros and ones are everywhere.
  expect(look(f, buffer(camera([0, 0, 0], [0, 0, -1]), [0, 0, 0, 0, 0, 0, -1, 0])).spots.map((s) => s.kind)).toEqual(['viewProjection', 'viewProjectionInverse']);
  // Then it happens to look right at the sun, stand on the spot where something else is, and goes on.
  expect(look(f, buffer(camera([5, 2, 5], sun), [...sun, 0, 5, 2, 5, 0])).spots.map((s) => s.at)).toEqual([0, 16, 32, 36, 40]);
  expect(look(f, buffer(camera([5, 2, 6], [1, 0, 0.3]), [...sun, 0, 5, 2, 5, 0])).spots.map((s) => s.at)).toEqual([0, 16, 32]);
  expect(look(f, buffer(camera([5, 2, 5], sun), [...sun, 0, 5, 2, 5, 0])).spots.map((s) => s.at), 'for good').toEqual([0, 16, 32]);
});

it('another view with the same shaders teaches nothing', () => {
  const f = new CameraFinder(), c = camera([5, 2, 5], [1, 0, 0.3]), data = buffer(c);
  const { camera: main } = look(f, data);
  expect(f.spots(buffer(camera([0, 30, 0], [0.1, -1, 0])), 0, data.length * 4, main, null)).toEqual([]);
  expect(look(f, data).spots).toHaveLength(3);
});

it('a picture of another shape is not the player\'s', () => {
  expect(new CameraFinder().camera(buffer(camera([5, 2, 5], [1, 0, 0.3])), 0, 144, 1)).toBeNull();
});

it('a profile can name the places', () => {
  const c = camera([5, 2, 5], [1, 0, 0.3]), data = buffer(c, [...c.at, 0]);
  const f = new CameraFinder({ size: 160, matrix: 0, eye: [36] });
  expect(look(f, data).spots.map((s) => s.at)).toEqual([0, 16, 36]);
  expect(f.camera(data, 0, 320, ASPECT)).toBeNull();
});

it('finds out which way is up', () => {
  const up = new UpAxis();
  for (let i = 0; i < 10; i++) up.add(camera([0, 0, 0], [Math.sin(i), -0.3, Math.cos(i)]));
  expect(up.axis).toEqual([0, 1, 0]);
  const z = new UpAxis();
  const turned = ([x, y, zz]: Vec): Vec => [x, -zz, y];
  for (let i = 0; i < 10; i++) { const c = camera([0, 0, 0], [Math.sin(i), -0.3, Math.cos(i)]); z.add({ ...c, right: turned(c.right), up: turned(c.up) }); }
  expect(z.axis).toEqual([0, 0, 1]);
});

const still = { position: { x: 0, y: 0, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } };

it('the head stands at the page\'s camera with a level horizon', () => {
  const rig = new GpuRig([0, 1, 0]), page = camera([5, 2, 5], [0, -0.5, -1]);
  rig.follow(page, DEFAULT_SETTINGS);
  const p = rig.place({ ...still, position: { x: 0.1, y: 0.2, z: -0.3 } });
  expect(p.forward).toEqual(near([0, 0, -1]));
  expect(p.at).toEqual(near([5.1, 2.2, 4.7]));
  rig.meter = 2;
  expect(rig.place({ ...still, position: { x: 0.1, y: 0, z: 0 } }).at).toEqual(near([5.2, 2, 5]));
  rig.follow(page, { ...DEFAULT_SETTINGS, levelHorizon: false });
  expect(rig.place(still).forward).toEqual(near(page.forward));
});

it('recenter: where the head looks now is ahead', () => {
  const rig = new GpuRig([0, 1, 0]);
  rig.follow(camera([0, 0, 0], [1, 0, 0]), DEFAULT_SETTINGS);
  const turned = { position: { x: 1, y: 1.6, z: 1 }, orientation: { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 } };
  rig.recenter(turned);
  expect(rig.place(turned)).toEqual({ at: near([0, 0, 0]), forward: near([1, 0, 0]), up: near([0, 1, 0]), right: near([0, 0, 1]) });
});

it('straight down: the top of the picture is ahead', () => {
  const down: PageCamera = { ...camera([0, 9, 0], [1, 0, 0]), forward: [0, -1, 0], up: [1, 0, 0], right: [0, 0, 1] };
  expect(levelled(down, [0, 1, 0]).forward).toEqual(near([1, 0, 0]));
});

it("an eye keeps the page's near and far", () => {
  const p = [1.1, 0, 0, 0, 0, 1, 0, 0, 0.2, -0.1, -1, -1, 0, 0, -0.1, 0];
  const lens = lensOfEye(p, camera([0, 0, 0], [0, 0, -1]));
  expect(lens).toEqual({ sx: 1.1, sy: 1, ox: -0.2, oy: 0.1, a: 1.001, b: -0.1 });
  const { projection } = matricesOf({ ...camera([0, 0, 0], [0, 0, -1]), ...lens });
  expect([0, 5, 8, 9, 11].map((i) => projection[i])).toEqual([1.1, 1, 0.2, -0.1, -1]);
  expect(add([1, 2, 3], [1, 1, 1])).toEqual([2, 3, 4]);
});

it('tells where a camera stands and looks as three.js would, whichever way is up', () => {
  const c = camera([1, 2, 3], [1, 0.5, -2]), z = ([x, y, zz]: Vec): Vec => [x, -zz, y]; // the same world with z up
  const usual = usualPlace(c, [0, 1, 0]);
  expect(usual.pos).toEqual(near([1, 2, 3]));
  expect(usual.dir).toEqual(near(c.forward));
  expect(usual.roll).toBeCloseTo(0, 5);
  const turned = { ...c, at: z(c.at), forward: z(c.forward), right: z(c.right), up: z(c.up) };
  const same = usualPlace(turned, [0, 0, 1]);
  expect(same.pos).toEqual(near([1, 2, 3]));
  expect(same.dir).toEqual(near(c.forward));
  expect(same.roll).toBeCloseTo(0, 5);
});
