import { expect, it, vi } from 'vitest';
import { Matrix4, PerspectiveCamera, Scene, Vector2, Vector3 } from 'three';
import { eyeLens, EyeNumbers, shiftOf } from '../../src/core/eye-numbers';
import { lend } from '../../src/core/frame-steps';
import { evenLens } from '../../src/core/eye-frames';
import { partOf } from '../../src/core/gpu-canvas';

const view = (x: number) => ({ world: new Matrix4().makeTranslation(x, 1, 0), projection: new Matrix4().makePerspective(-0.13 + x, 0.09 + x, 0.1, -0.12, 0.1, 100) });
const clip = (v: ReturnType<typeof view>) => new Matrix4().multiplyMatrices(v.projection, v.world.clone().invert());
const near = (m: Matrix4, to: Matrix4) => m.elements.forEach((n, i) => expect(n).toBeCloseTo(to.elements[i]!, 5));

/** A page that reprojects its last picture: `back` takes a place on the screen to where it was in the frame before. */
function page() {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), numbers = new EyeNumbers(camera);
  const now = new Matrix4(), was = new Matrix4(), inverse = new Matrix4(), back = new Matrix4(), at = new Vector3();
  const frame = (x: number) => {
    numbers.watch(true);
    camera.position.set(x, 1, 0);
    camera.updateMatrixWorld();
    was.copy(now);
    now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    back.multiplyMatrices(was, inverse.copy(now).invert());
    at.setFromMatrixPosition(camera.matrixWorld);
    numbers.pause();
  };
  return { camera, numbers, now, was, back, at, frame };
}
const look = (n: EyeNumbers, i: number, v: ReturnType<typeof view>) => n.look(i, v.world, v.projection);

it('what a page calculates from its camera is calculated again for each eye, with the last frame of that same eye', () => {
  const p = page(), scene = new Scene();
  for (const x of [0, 0.1, 0.2]) {
    p.frame(x);
    look(p.numbers, 0, view(x - 0.03));
    look(p.numbers, 1, view(x + 0.03));
  }
  const own = p.back.clone();
  for (const [i, side] of [[0, -0.03], [1, 0.03]] as const) {
    const restore = p.numbers.toEye(i, scene), is = clip(view(0.2 + side)), was = clip(view(0.1 + side));
    near(p.now, is);
    near(p.was, was);
    near(p.back, new Matrix4().multiplyMatrices(was, is.clone().invert()));
    expect(p.at.x).toBeCloseTo(0.2 + side);
    expect(p.numbers.madeOf(p.back)).toBeTruthy();
    restore();
    expect(p.back.elements, 'and the page finds its own again').toEqual(own.elements);
    expect(p.numbers.madeOf(p.back)).toBe(null);
  }
  p.numbers.dispose();
});

it('frames that the page skips are its last frame from another place, however many they are', () => {
  const p = page(), scene = new Scene();
  for (const x of [0, 0.1, 0.2]) { p.frame(x); look(p.numbers, 0, view(x)); }
  for (let k = 1; k <= 8; k++) {
    p.numbers.watch(true);
    if (k % 2) p.at.setFromMatrixPosition(p.camera.matrixWorld);
    p.numbers.pause();
    p.numbers.skipped();
    look(p.numbers, 0, view(0.2 + k));
    const restore = p.numbers.toEye(0, scene), is = clip(view(0.2 + k)), was = clip(view(0.2 + k - 1));
    near(p.now, is);
    near(p.was, was);
    near(p.back, new Matrix4().multiplyMatrices(was, is.clone().invert()));
    restore();
  }
  p.frame(0.3);
  look(p.numbers, 0, view(9));
  const restore = p.numbers.toEye(0, scene);
  near(p.now, clip(view(9)));
  near(p.was, clip(view(8.2)));
  restore();
  p.numbers.dispose();
});

it('two numbers that a page has read from its lens are those of each eye, and other pairs stay', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), numbers = new EyeNumbers(camera), scene = new Scene();
  const middle = new Vector2(), jitter = new Vector2(0.001, -0.002), nothing = new Vector2();
  look(numbers, 0, view(0));
  const lens = view(0).projection.elements;
  for (const own of [0, 5]) {
    camera.setViewOffset(1000, 1000, own, 0, 1000, 1000);
    const e = camera.projectionMatrix.elements;
    middle.set(e[8]!, e[9]!);
    for (const v of [middle, jitter, nothing]) numbers.seen(v);
    const restore = numbers.toEye(0, scene);
    expect(middle.x).toBeCloseTo(lens[8]! + e[8]!, 6);
    expect(middle.y).toBeCloseTo(lens[9]! + e[9]!, 6);
    expect([...jitter, ...nothing]).toEqual([0.001, -0.002, 0, 0]);
    expect(numbers.valueFor(numbers.madeOf(middle)!, 0)[0]).toBeCloseTo(lens[8]! + e[8]!, 6);
    restore();
    expect([...middle]).toEqual([e[8], e[9]]);
  }
  numbers.dispose();
  expect(Object.hasOwn(camera, 'updateProjectionMatrix')).toBe(false);
});

it('things that hang on the camera, and matrices the page has gone on calculating with, stay as they are', () => {
  const p = page(), scene = new Scene(), cockpit = new Scene();
  scene.add(cockpit);
  for (const x of [0, 0.1, 0.2]) {
    p.frame(x);
    p.numbers.watch(false);
    cockpit.matrixWorld.copy(p.camera.matrixWorld);
    p.numbers.pause();
    look(p.numbers, 0, view(5));
  }
  p.now.elements[3] = 7;
  const cockpitWas = cockpit.matrixWorld.clone(), nowWas = p.now.clone(), restore = p.numbers.toEye(0, scene);
  expect(cockpit.matrixWorld.elements).toEqual(cockpitWas.elements);
  expect(p.now.elements).toEqual(nowWas.elements);
  restore();
  p.numbers.dispose();
});

it("the eye's lens keeps the page's depth and its shift by a part of a pixel", () => {
  const camera = new PerspectiveCamera(60, 1, 0.5, 40), eye = view(0).projection, p = camera.projectionMatrix;
  p.elements[8] = 0.001;
  p.elements[9] = -0.002;
  expect(shiftOf(p)).toEqual([0.001, -0.002]);
  const lens = eyeLens(new Matrix4(), eye, p, shiftOf(p)).elements;
  expect([lens[0], lens[5], lens[10], lens[14]]).toEqual([eye.elements[0], eye.elements[5], p.elements[10], p.elements[14]]);
  expect(lens[8]).toBeCloseTo(eye.elements[8]! + 0.001);
  p.elements[8] = 0.3; // not a shift: a lens that is uneven by itself
  expect(shiftOf(p)).toEqual([0, 0]);
});

it('a number of a shader is lent for one draw', () => {
  const place = new Vector3(1, 2, 3), node = { value: place as unknown }, back = lend(node, new Vector3(4, 5, 6));
  expect(node.value).toBe(place);
  expect(place.x).toBe(4);
  back();
  expect(place.x).toBe(1);
  const number = { value: 5 as unknown }, again = lend(number, 6);
  expect(number.value).toBe(6);
  again();
  expect(number.value).toBe(5);
});

it('a page that is run once for both eyes, with the camera at the first one: a step drawn again gets the last frame of the second', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), numbers = new EyeNumbers(camera, true);
  const now = new Matrix4(), was = new Matrix4(), back = new Matrix4(), at = new Vector3(), other = new Matrix4();
  for (const x of [0, 0.1, 0.2]) {
    const left = view(x - 0.03);
    camera.matrixWorld.copy(left.world);
    camera.matrixWorldInverse.copy(left.world).invert();
    camera.projectionMatrix.copy(left.projection);
    numbers.watch(true);
    was.copy(now);
    now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    back.multiplyMatrices(was, now.clone().invert());
    at.setFromMatrixPosition(camera.matrixWorld);
    numbers.pause();
    look(numbers, 0, left);
    look(numbers, 1, view(x + 0.03));
  }
  for (const [i, side] of [[0, -0.03], [1, 0.03]] as const) {
    near(numbers.liveOf(back)!(i) as Matrix4, clip(view(0.1 + side)).multiply(clip(view(0.2 + side)).invert()));
    expect((numbers.liveOf(at)!(i) as Vector3).x).toBeCloseTo(0.2 + side);
  }
  expect(numbers.liveOf(other)).toBe(null);
  numbers.dispose();
});

it('a page that draws many times in a frame: calculated once for a view, and anew as soon as anything about it is another', () => {
  const p = page(), scene = new Scene(), made = vi.spyOn(p.numbers, 'valueFor');
  for (const x of [0, 0.1]) { p.frame(x); look(p.numbers, 0, view(x)); }
  const draw = (v: ReturnType<typeof view>): [Matrix4, number] => {
    made.mockClear();
    look(p.numbers, 0, v);
    const restore = p.numbers.toEye(0, scene), is = p.now.clone();
    restore();
    return [is, made.mock.calls.length];
  };
  expect(draw(view(0.1))[1]).toBeGreaterThan(0);
  expect(draw(view(0.1))[1]).toBe(0);
  near(draw(view(0.1))[0], clip(view(0.1)));
  const [moved, again] = draw(view(0.4));
  expect(again).toBeGreaterThan(0);
  near(moved, clip(view(0.4)));
  p.camera.near = 0.5;
  p.camera.updateProjectionMatrix();
  expect(draw(view(0.4))[1], 'the depth of the page is another').toBeGreaterThan(0);
  p.camera.near = 0.1;
  p.camera.updateProjectionMatrix();
  p.frame(0.4);
  look(p.numbers, 0, view(0.4));
  const restore = p.numbers.toEye(0, scene);
  near(p.was, clip(view(0.4)));
  restore();
});

it("what the page makes of its other cameras follows those, also when nothing but one of them has moved", () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), cabin = new PerspectiveCamera(50, 1, 0.01, 10), n = new EyeNumbers(camera, true), scene = new Scene();
  const clipOfCabin = new Matrix4(), turn = new Matrix4(), main = view(0.03);
  n.sides = [cabin];
  for (let k = 0; k < 3; k++) {
    n.watch(true);
    cabin.updateMatrixWorld();
    clipOfCabin.multiplyMatrices(cabin.projectionMatrix, cabin.matrixWorldInverse);
    turn.extractRotation(cabin.matrixWorld);
    n.pause();
  }
  const check = (side: ReturnType<typeof view>) => {
    n.look(0, main.world, main.projection, [side]);
    const back = n.toEye(0, scene);
    near(clipOfCabin, new Matrix4().multiplyMatrices(eyeLens(new Matrix4(), side.projection, cabin.projectionMatrix, [0, 0]), side.world.clone().invert()));
    near(turn, new Matrix4().extractRotation(side.world));
    back();
  };
  const turned = view(0.2);
  turned.world.makeRotationY(0.4).setPosition(0.2, 1, 0);
  check(view(0.1));
  check(turned);
  cabin.near = 0.5; // the eye sees the same, through a lens with another depth
  cabin.updateProjectionMatrix();
  const depth = cabin.projectionMatrix.clone();
  n.look(0, main.world, main.projection, [turned]);
  const back = n.toEye(0, scene);
  near(clipOfCabin, new Matrix4().multiplyMatrices(eyeLens(new Matrix4(), turned.projection, depth, [0, 0]), turned.world.clone().invert()));
  back();
  n.dispose();
});

it('what was made of one of its other cameras stays about that one when the picture has other parts', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), cabin = new PerspectiveCamera(50, 1, 0.01, 10), hood = new PerspectiveCamera(50, 1, 0.01, 10), n = new EyeNumbers(camera, true);
  const main = view(0.03), placeOf = (v: unknown) => (v as Vector3).x, inverse = new Matrix4();
  hood.position.set(1, 0, 0);
  cabin.position.set(2, 0, 0);
  hood.updateMatrixWorld();
  cabin.updateMatrixWorld();
  n.sides = [hood, cabin];
  n.watch(true);
  inverse.copy(cabin.matrixWorld).invert();
  n.pause();
  n.look(0, main.world, main.projection, [view(1.1), view(2.1)]);
  const place = n.liveOf(cabin.position.clone())!, back = n.liveOf(inverse)!;
  expect(placeOf(place(0))).toBeCloseTo(2.1);
  near(back(0) as Matrix4, view(2.1).world.invert());
  n.sides = [cabin]; // the hood is out of the picture
  n.look(0, main.world, main.projection, [view(2.2)]);
  expect(placeOf(place(0))).toBeCloseTo(2.2);
  near(back(0) as Matrix4, view(2.2).world.invert());
  n.sides = []; // after a pause of the page nothing is known of its picture for a moment
  n.look(0, main.world, main.projection, []);
  expect(placeOf(place(0))).toBeCloseTo(2);
  near(back(0) as Matrix4, new Matrix4().makeTranslation(-2, 0, 0));
  n.dispose();
});

it('new matrices in every frame are the eye\'s, and the scene is not walked through for them every time', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), n = new EyeNumbers(camera), scene = new Scene(), walk = vi.spyOn(scene, 'traverse');
  for (let k = 0; k < 40; k++) {
    n.watch(true);
    camera.updateMatrixWorld();
    const made = camera.matrixWorld.clone().invert();
    n.pause();
    const eye = view(k / 100);
    look(n, 0, eye);
    const back = n.toEye(0, scene);
    near(made, eye.world.clone().invert());
    back();
  }
  expect(walk.mock.calls.length).toBeLessThan(12);
  n.dispose();
});

it('the same frame once more, however often, is compared with what its own last frame was; the next one with what was drawn last', () => {
  const p = page(), scene = new Scene();
  const was = (x: number) => { const restore = p.numbers.toEye(0, scene); near(p.was, clip(view(x))); restore(); };
  for (const x of [0, 0.1, 0.2]) { p.frame(x); look(p.numbers, 0, view(x)); }
  for (let k = 1; k <= 3; k++) {
    p.numbers.watch(true);
    p.numbers.pause();
    look(p.numbers, 0, view(9)); // the page has moved on, but not drawn
    p.numbers.skipped();
    p.numbers.same();
    look(p.numbers, 0, view(0.2 + k));
    was(0.1);
  }
  p.frame(0.3);
  look(p.numbers, 0, view(0.3));
  was(3.2);
  p.numbers.dispose();
});

it('what is calculated aside, in the middle of the page\'s frame, is not taken for the page\'s; what the page does after that is', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), numbers = new EyeNumbers(camera), ours = new Matrix4(), theirs = new Matrix4();
  camera.position.x = 1;
  camera.updateMatrixWorld();
  numbers.watch(true);
  numbers.aside(() => ours.copy(camera.matrixWorld));
  theirs.copy(camera.matrixWorld);
  expect(numbers.recipeOf(ours)).toBeNull();
  expect(numbers.recipeOf(theirs)).not.toBeNull();
  numbers.pause();
  numbers.aside(() => {});
  theirs.copy(camera.matrixWorldInverse);
  expect(numbers.recipeOf(theirs)).toBeNull();
  numbers.dispose();
});

it('a page that works out by hand where a point of its picture looks to: the axes, the reach and the shift are those of each eye', () => {
  const camera = new PerspectiveCamera(50, 1.5, 0.1, 100), n = new EyeNumbers(camera), scene = new Scene(), shift = new Matrix4();
  const right = new Vector3(), up = new Vector3(), forward = new Vector3(), slope = new Vector2(), jitter = new Vector2(), car = new Vector3(1, 0, 0), lamp = new Vector2(0.7, 0.5), all = [right, up, forward, slope, jitter, car, lamp];
  const frame = (dx: number) => { // the camera stands level and looks straight ahead, as the car does
    n.watch(true);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const e = camera.matrixWorld.elements, t = Math.tan((camera.fov * Math.PI) / 360);
    right.set(e[0], e[1], e[2]); up.set(e[4], e[5], e[6]); forward.set(-e[8], -e[9], -e[10]);
    slope.set(t * camera.aspect, t);
    jitter.set(dx, -0.0004);
    camera.projectionMatrix.premultiply(shift.makeTranslation(dx, -0.0004, 0));
    n.pause();
  };
  const turned = (x: number) => ({ world: new Matrix4().makeRotationY(0.5).setPosition(x, 1, 0), projection: view(x).projection });
  for (const dx of [0.0007, -0.0002]) {
    frame(dx);
    n.watch(false); // the page draws
    const [l, r] = [turned(-0.03), turned(0.03)], own = all.map((v) => v.toArray());
    n.look(0, l.world, l.projection);
    n.look(1, r.world, r.projection);
    n.toEye(0, scene)();
    for (const v of all) n.seen(v);
    n.pause();
    for (const [i, eye] of [l, r].entries()) {
      const back = n.toEye(i, scene), at = new Vector3(0.3, -0.2, 0.5).applyMatrix4(eye.projection.clone().invert()).applyMatrix4(eye.world).sub(new Vector3().setFromMatrixPosition(eye.world)).normalize();
      // as the shader of the page does it: the middle of a pixel, without the shift, times the reach
      const ray = forward.clone().addScaledVector(right, (0.3 + dx - jitter.x) * slope.x).addScaledVector(up, (-0.2 - 0.0004 - jitter.y) * slope.y).normalize();
      expect(ray.distanceTo(at)).toBeLessThan(1e-6);
      expect(car.toArray(), 'the car looks the same way and is not the camera').toEqual([1, 0, 0]);
      expect(lamp.toArray()).toEqual([0.7, 0.5]);
      back();
      expect(all.map((v) => v.toArray())).toEqual(own);
    }
  }
  n.dispose();
  expect(Object.hasOwn(camera, 'updateMatrixWorld')).toBe(false);
});

it.each([1, 0.48])('a phone that the page draws once more over its picture, pixel by pixel, is where each eye sees it (zoom %s)', (zoom) => {
  const camera = new PerspectiveCamera(64, 1.6, 0.1, 100), n = new EyeNumbers(camera), scene = new Scene(), size = [1600, 1000] as const;
  const phone = new Matrix4().makeRotationY(0.4).multiply(new Matrix4().makeRotationX(-0.6)).setPosition(0.12, 1.1, -0.6), m = new Matrix4(), other = new Matrix4().makeRotationX(0.3);
  n.pictures = () => [[800, 500], size];
  camera.position.set(0.02, 1.5, 0.1);
  camera.rotation.set(-0.3, 0.1, 0.05);
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  const things = [new Matrix4().makeTranslation(1845, 0, -1087), new Matrix4().makeRotationY(1).setPosition(2, 0, -3), new Matrix4().makeScale(2, 1, 3), camera.projectionMatrix.clone()], stood = things.map((t) => t.toArray());
  const [w, h] = [0.151, 0.071];
  // as pages do it by hand: the sides of the phone and the way from its corner, against the ray through a pixel
  const work = () => {
    n.watch(true);
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements, k = phone.elements, ty = Math.tan((camera.fov * Math.PI) / 360) / zoom, tx = ty * camera.aspect;
    const axis = (c: number) => new Vector3(e[c * 4], e[c * 4 + 1], e[c * 4 + 2]);
    const right = new Vector3(k[0], k[1], k[2]).multiplyScalar(w), down = new Vector3(k[4], k[5], k[6]).multiplyScalar(-h);
    const from = new Vector3().setFromMatrixPosition(camera.matrixWorld).sub(new Vector3(-w / 2, h / 2, 0).applyMatrix4(phone));
    const dx = axis(0).multiplyScalar((2 * tx) / size[0]), dy = axis(1).multiplyScalar((-2 * ty) / size[1]), first = axis(0).multiplyScalar(-tx).add(axis(1).multiplyScalar(ty)).sub(axis(2));
    [from.clone().cross(down), right.clone().cross(from), right.clone().cross(down)].forEach((v, i) => m.elements.splice(i * 4, 4, dx.dot(v), dy.dot(v), first.dot(v), i + 0.5));
    n.pause();
  };
  work();
  n.watch(false);
  const eyes = [-0.03, 0.03].map((x) => ({ world: camera.matrixWorld.clone().multiply(new Matrix4().makeTranslation(x, 0, 0)), projection: new Matrix4().makePerspective(-0.09 + x / 2, 0.09 + x / 2, 0.08, -0.1, 0.1, 100) }));
  const first = m.toArray();
  eyes.forEach((eye, i) => n.look(i, eye.world, eye.projection));
  n.toEye(0, scene)();
  n.seen(m);
  const world = n.toEye(1, scene);
  expect(m.toArray(), 'a draw of the world has other matrices').toEqual(first);
  world();
  for (const t of [m, other, ...things]) n.seen(t, true);
  n.pause();
  const own = m.toArray(), turned = other.toArray();
  for (const [i, eye] of eyes.entries()) {
    const back = n.toEye(i, scene);
    for (const [u, v] of [[0.2, 0.3], [0.9, 0.6]] as const) {
      const at = new Vector3((u - 0.5) * w, (0.5 - v) * h, 0).applyMatrix4(phone).applyMatrix4(eye.world.clone().invert()).applyMatrix4(eye.projection);
      const pixel = new Vector3((at.x * 0.5 + 0.5) * size[0], (0.5 - at.y * 0.5) * size[1], 1), [a, b, c] = [0, 4, 8].map((k) => pixel.dot(new Vector3(m.elements[k], m.elements[k + 1], m.elements[k + 2])));
      expect(a! / c!).toBeCloseTo(u, 6);
      expect(b! / c!).toBeCloseTo(v, 6);
    }
    expect([m.elements[3], m.elements[7], m.elements[11]]).toEqual([0.5, 1.5, 2.5]);
    expect(other.toArray()).toEqual(turned);
    expect(things.map((t) => t.toArray()), 'things stay where they stand').toEqual(stood);
    back();
    expect(m.toArray()).toEqual(own);
  }
  n.dispose();
});

it('a page may know the reach of its lens from edge to edge, and not that a lens can look to the side: its picture is drawn for an even one, and each eye shows a part of that', () => {
  const camera = new PerspectiveCamera(56, 1.78, 0.06, 45), n = new EyeNumbers(camera), scene = new Scene(), wide = new Vector2(), other = new Vector2(1.2, 0.9);
  camera.updateMatrixWorld();
  n.watch(true);
  const t = Math.tan((camera.fov * Math.PI) / 360) * 2;
  wide.set(t * camera.aspect, t);
  n.pause();
  n.watch(false);
  const eye = view(0.03), even = evenLens(eye.projection.clone(), eye.projection), own = wide.toArray();
  n.look(0, eye.world, even);
  n.toEye(0, scene)();
  expect(n.evenOnly).toBe(false);
  for (const v of [wide, other]) n.seen(v);
  expect(n.evenOnly).toBe(true);
  n.pause();
  const back = n.toEye(0, scene), [left, top, w, h] = partOf(eye.projection);
  for (const [x, y] of [[-1, -1], [0, 0], [0.3, -0.7], [1, 1]] as const) {
    const u = left + ((x + 1) / 2) * w, v = top + ((1 - y) / 2) * h; // where this point of the eye is in the page's picture
    const ray = new Vector3((u - 0.5) * wide.x, (0.5 - v) * wide.y, -1).normalize(), real = new Vector3(x, y, 0.5).applyMatrix4(eye.projection.clone().invert()).normalize();
    expect(ray.distanceTo(real)).toBeLessThan(1e-6);
  }
  expect(other.toArray()).toEqual([1.2, 0.9]);
  back();
  expect(wide.toArray()).toEqual(own);
  n.dispose();
});

it('a page that only blurs what moves is not told that the head has turned, just where the body has gone', () => {
  const head = (yaw: number, x: number) => ({ ...view(0), world: new Matrix4().makeRotationY(yaw).setPosition(x + 0.03, 1.6, 0) });
  const seen = (blurs: boolean, body: number) => {
    const p = page(), scene = new Scene(), { numbers } = p;
    numbers.blursOnly = () => blurs;
    let back = () => {};
    for (const [at, yaw] of [[0, 0], [0, 0], [body, 0.2]] as const) {
      back();
      p.frame(at);
      numbers.body = new Matrix4().makeTranslation(at, 0, 0);
      look(numbers, 0, head(yaw, at));
      back = numbers.toEye(0, scene);
    }
    return p.was.clone();
  };
  near(seen(true, 0), clip(head(0.2, 0))); // only the head has moved: nothing to blur
  near(seen(true, 0.5), clip(head(0.2, 0))); // the body has gone: from where it was, looking as now
  near(seen(false, 0.5), clip(head(0, 0))); // what smooths its picture with the last one needs what the eye has really seen
});
