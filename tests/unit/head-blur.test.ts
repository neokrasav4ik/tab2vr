import { describe, expect, it } from 'vitest';
import { FloatType, HalfFloatType, Matrix4, PerspectiveCamera, RedFormat, RGFormat, Texture, UnsignedByteType, Vector3 } from 'three';
import { EyeNumbers } from '../../src/core/eye-numbers';
import { another, HeadBlur, scaleOf, wayAt, type Way } from '../../src/core/head-blur';

const W = 24, H = 16;
/** An eye that has turned, and a body that has turned by `body` meanwhile. */
function turned(head: [number, number], body: number) {
  const page = new PerspectiveCamera(70, 1, 0.1, 100), numbers = new EyeNumbers(page, true), projection = new Matrix4().makePerspective(-0.12, 0.08, 0.09, -0.1, 0.1, 100);
  const see = (yaw: number, pitch: number, b: number) => {
    const stands = new Matrix4().makeRotationY(b), world = stands.clone().multiply(new Matrix4().makeRotationY(yaw)).multiply(new Matrix4().makeRotationX(pitch));
    numbers.watch(true); numbers.body = stands; numbers.look(0, world, projection);
    return world;
  };
  const before = see(0.1, 0.05, 0), now = see(0.1 + head[0], 0.05 + head[1], body);
  return { ways: numbers.waysOf(0)!, before, now, projection };
}
/** The numbers of a page that counts ways like this, with some people who walk on their own. */
const page = (seen: Way, x: number, y: number, at = 0, people = 0): Float32Array => {
  const out = new Float32Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { const [a, b] = wayAt(seen, ((i % W) + 0.5) / W * 2 - 1, (Math.floor(i / W) + 0.5) / H * 2 - 1); out[i * 4 + at] = a * x + (i % 10 < people ? 0.05 : 0); out[i * 4 + at + 1] = b * y; }
  return out;
};

describe('where far things were in the picture', () => {
  it('is what the matrices say', () => {
    const { ways, before, now, projection } = turned([0.03, 0.01], 0.02);
    for (const [x, y] of [[0, 0], [0.7, -0.4], [-0.8, 0.9]] as const) {
      const far = new Vector3(x, y, 0.5).applyMatrix4(projection.clone().invert()).multiplyScalar(1e5).applyMatrix4(now), was = far.applyMatrix4(before.clone().invert()).applyMatrix4(projection);
      const [a, b] = wayAt(ways.seen, x, y);
      expect(a).toBeCloseTo(was.x - x, 4);
      expect(b).toBeCloseTo(was.y - y, 4);
    }
  });
  it('a head that turns alone has not moved the body', () => {
    const { ways } = turned([0.03, 0.01], 0);
    expect(Math.hypot(...wayAt(ways.body, 0.6, 0.5))).toBeLessThan(1e-9);
  });
  it('a body that turns alone is all of it', () => {
    const { ways } = turned([0, 0], 0.03), a = wayAt(ways.body, 0.6, 0.5), b = wayAt(ways.seen, 0.6, 0.5);
    expect(a[0]).toBeCloseTo(b[0], 6);
    expect(a[1]).toBeCloseTo(b[1], 6);
  });
});

describe('what the numbers of a page mean', () => {
  const { seen } = turned([0.03, 0.004], 0).ways;
  it.each([[0.5, 0.5, 0, 0], [-1, 1, 0, 2], [-0.5, -0.5, 2, 3]] as const)('x%s, x%s from the number %s on, %s of ten walk', (x, y, at, people) => {
    const found = scaleOf(page(seen, x, y, at, people), W, H, seen)!;
    expect(found.at).toBe(at);
    expect(found.x).toBeCloseTo(x, 1);
    expect(found.y).toBeCloseTo(y, 1);
  });
  it('seen through the slit of a helmet, where every second one fights', () => {
    const pixels = page(seen, -0.5, -0.5);
    for (let i = 0; i < W * H; i++) {
      const row = Math.floor(i / W);
      if (row < 6 || row > 10) pixels.fill(0, i * 4, i * 4 + 4);
      else if ((i * 7) % 11 < 6) { pixels[i * 4]! += 0.02 * Math.sin(i); pixels[i * 4 + 1]! += 0.02 * Math.cos(i * 3); }
    }
    const found = scaleOf(pixels, W, H, seen)!;
    expect(found.x).toBeCloseTo(-0.5, 1);
    expect(found.y).toBeCloseTo(-0.5, 1);
  });
  it('is only believed when the head turns otherwise', () => {
    expect(another(seen, seen)).toBe(false);
    expect(another(seen, turned([0.02, 0.004], 0).ways.seen)).toBe(true);
    expect(another(seen, turned([-0.03, 0.004], 0).ways.seen)).toBe(true);
  });
  it('colors are no ways', () => {
    expect(scaleOf(Float32Array.from({ length: W * H * 4 }, (_, i) => Math.abs(Math.sin(i * 12.9898) * 0.8)), W, H, seen)).toBeNull();
    expect(scaleOf(new Float32Array(W * H * 4).fill(0.3), W, H, seen)).toBeNull();
    expect(scaleOf(new Float32Array(W * H * 4), W, H, seen)).toBeNull();
  });
  it('a head that rests tells nothing', () => {
    const { seen: rests } = turned([0.0005, 0], 0).ways;
    expect(scaleOf(page(rests, 0.5, 0.5), W, H, rests)).toBeNull();
  });
});

describe('what is known about a picture', () => {
  const picture = (type: number = HalfFloatType, format?: number) => Object.assign(new Texture(), { type, ...(format ? { format } : {}) });
  const blur = () => new HeadBlur({ getContext: () => ({}) } as never), known = (b: HeadBlur) => (b as unknown as { known: WeakMap<Texture, object> }).known;
  it('one a step has made may be ways until it has been looked at, if it can be at all', () => {
    const b = blur(), t = picture(FloatType, RGFormat);
    expect(b.tells(t)).toBe(true);
    expect(b.tells(picture(UnsignedByteType))).toBe(false);
    expect(b.tells(picture(HalfFloatType, RedFormat))).toBe(false);
    known(b).set(t, { tries: 12, guess: null, seen: null, scale: null });
    expect(b.tells(t)).toBe(false);
  });
  it('the page makes its pictures anew: what is read in the same place is the same, but not a second one that is there too', () => {
    const b = blur(), [old, anew, other] = [picture(), picture(), picture()] as const, slot = {};
    known(b).set(old, { tries: 12, guess: null, seen: null, scale: null });
    b.meetAll([old, other]);
    b.meet(old, slot); b.meet(other, slot);
    expect(b.tells(other), 'one shader copies both').toBe(true);
    b.meet(old, slot);
    b.meetAll([anew]);
    b.meet(anew, slot);
    expect(b.tells(anew)).toBe(false);
  });
});
