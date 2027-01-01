import { BoxGeometry, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { groundOf, SlantWorlds, standOf, reshaped } from '../../src/core/slant-world';
import { WorldUp } from '../../src/core/world-up';

const slanted = (from: [number, number, number], at: [number, number, number], high = 10, shape = 16 / 9) => {
  const c = new OrthographicCamera((-high * shape) / 2, (high * shape) / 2, high / 2, -high / 2, 0.1, 500);
  c.position.set(...from); c.lookAt(...at); c.updateMatrixWorld();
  return c;
};

describe('standOf', () => {
  it('looks at the ground in the middle of the picture, where it is just as large', () => {
    const c = slanted([40, 30, 45], [10, 0, 15]), s = standOf(c, [16 / 9])!;
    s.middle.forEach((n, k) => expect(n).toBeCloseTo([10, 0, 15][k]!, 4));
    const p = new PerspectiveCamera(50, 16 / 9, 0.1, 1000), back = new Vector3(0, 0, 1).transformDirection(c.matrixWorld);
    p.quaternion.copy(c.quaternion); p.position.set(...s.middle).addScaledVector(back, s.away); p.updateMatrixWorld();
    for (const [x, y] of [[0, 0], [3, 2], [-7, -4]] as const) { // in the plane through that middle
      const v = new Vector3(...s.middle).addScaledVector(new Vector3(1, 0, 0).transformDirection(c.matrixWorld), x).addScaledVector(new Vector3(0, 1, 0).transformDirection(c.matrixWorld), y);
      const flat = v.clone().project(c), deep = v.clone().project(p);
      expect(deep.x).toBeCloseTo(flat.x, 4);
      expect(deep.y).toBeCloseTo(flat.y, 4);
    }
  });
  it('follows the zoom of the page', () => {
    const c = slanted([40, 30, 45], [10, 0, 15]), before = standOf(c, [16 / 9])!.away;
    c.zoom = 2; c.updateProjectionMatrix();
    expect(standOf(c, [16 / 9])!.away).toBeCloseTo(before / 2, 5);
  });
  it('is the same world with z up, from every side', () => {
    for (const [x, z] of [[40, 45], [0, 40], [0, -40], [40, 0], [-30, 5]] as const) {
      const y = slanted([x, 30, z], [0, 0, 0]), other = slanted([x, 30, z], [0, 0, 0]);
      other.up.set(0, 0, 1); other.position.set(x, -z, 30); other.lookAt(0, 0, 0); other.updateMatrixWorld();
      const a = standOf(y, [16 / 9], { level: 4, top: 7 })!, b = standOf(other, [16 / 9], { level: 4, top: 7 })!;
      [a.middle[0], -a.middle[2], a.middle[1], a.away].forEach((n, k) => expect([...b.middle, b.away][k]).toBeCloseTo(n, 4));
    }
  });
  it('a map from above, whose camera is told that its up is z as it looks along y, is no world with z up', () => {
    const c = slanted([0, 50, 0], [0, 0, 0]);
    for (const [z, at] of [[1, 0], [-1, 0], [1, 3], [-1, 3]] as const) { c.up.set(0, 0, z); c.position.set(0, 50, 0); c.lookAt(0, 0, at); c.updateMatrixWorld(); expect(standOf(c, [16 / 9])).toBeNull(); }
  });
  it('is still that world when the page gives its camera the shape of an eye, and no other shape', () => {
    const wide = slanted([40, 30, 45], [10, 0, 15]), eye = slanted([40, 30, 45], [10, 0, 15], 10, 0.9), shapes = [16 / 9, 0.9];
    expect(standOf(eye, [16 / 9])).toBeNull();
    for (const c of [wide, eye]) expect(standOf(c, shapes)!.away).toBeCloseTo(standOf(wide, [16 / 9])!.away, 5);
    expect(standOf(slanted([40, 30, 45], [10, 0, 15], 10, 1.2), shapes)).toBeNull();
  });
  it('is no further away when the page shows more above and below in a narrow picture, and the zoom still counts', () => {
    const known: Parameters<typeof reshaped>[0] = { saw: null, wide: null, closer: 1 }, see = (high: number, shape: number) => { reshaped(known, slanted([0, 10, 10], [0, 0, 0], high, shape)); return known.closer * high; };
    expect(see(10, 16 / 9)).toBeCloseTo(10);
    expect(see(8, 16 / 9)).toBeCloseTo(8);
    expect(see(12, 0.93)).toBeCloseTo(8);
    expect(see(6, 0.93)).toBeCloseTo(4);
    expect(see(4, 16 / 9)).toBeCloseTo(4);
    expect(see(4, 0.93)).toBeCloseTo(4); // one that only gets narrower
    const camera = slanted([0, 10, 10], [0, 0, 0], 12, 0.93);
    expect(standOf(camera, [0.93], undefined, 2 / 3)!.away).toBeCloseTo(standOf(slanted([0, 10, 10], [0, 0, 0], 8, 0.93), [0.93])!.away);
  });
  it('is not for gauges, a map from above, a lamp, or a camera with perspective', () => {
    expect(standOf(slanted([0, 5, 20], [0, 5, 0]), [16 / 9])).toBeNull();
    expect(standOf(slanted([0, 50, 0.001], [0, 0, 0]), [16 / 9])).toBeNull();
    expect(standOf(slanted([40, 30, 45], [10, 0, 15], 10, 1), [16 / 9])).toBeNull();
    const p = new PerspectiveCamera(50, 16 / 9); p.position.set(4, 4, 4); p.lookAt(0, 0, 0); p.updateMatrixWorld();
    expect(standOf(p, [16 / 9])).toBeNull();
  });
});

describe('how high the things lie', () => {
  const block = (x: number, y: number, z: number, wide: number, high: number) => { const m = new Mesh(new BoxGeometry(wide, high, wide), new MeshBasicMaterial()); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
  /** The player's camera after so many frames of the page. */
  const world = (scene: Scene) => {
    let now = 0;
    const slants = new SlantWorlds({ xr: { getCamera: () => new (class extends PerspectiveCamera {})() } } as never, () => now);
    return (camera: OrthographicCamera, frames = 1) => { let own; for (let i = 0; i < frames; i++) { now += 16; own = slants.of(scene, camera, [16 / 9]); } return own!; };
  };
  const scene = (...all: Mesh[]) => { const s = new Scene(); s.add(...all, new Mesh(), new Mesh(), new Mesh()); return s; };

  it('stands over a floor that lies anywhere, also behind the camera of the page', () => {
    for (const level of [60, 0, -25]) {
      const c = slanted([10, 10, 10], [0, 0, 0]); c.near = -500; c.updateProjectionMatrix();
      const own = world(scene(block(0, level - 1, 0, 300, 2)))(c, 10);
      expect(own.position.y).toBeCloseTo(level + (5 / Math.tan((25 * Math.PI) / 180)) / Math.sqrt(3), 1);
    }
  });
  it('is further away than what stands up high', () => {
    const own = world(scene(block(0, -1, 0, 300, 2), block(12, 6, 12, 6, 12)))(slanted([40, 40, 40], [0, 0, 0]), 10);
    expect(own.position.y).toBeGreaterThan(15);
  });
  it('stays as high while the page looks round, and goes along to another place', () => {
    const all = scene(block(0, -1, 0, 300, 2), block(40, 1, 0, 14, 2)), see = world(all), c = slanted([40, 40, 40], [0, 0, 0]);
    const { y } = see(c, 10).position;
    c.position.x += 40; expect(see(c, 400).position.y).toBeCloseTo(y, 4);
    all.children[0]!.position.y = 30; all.children[0]!.updateMatrixWorld();
    expect(see(c, 400).position.y).toBeCloseTo(y, 4); // these may be roofs
    for (let i = 0; i < 9; i++) { c.position.x += 5; see(c, 70); }
    expect(see(c).position.y).toBeCloseTo(y + 31, 0);
  });
  it('is not taken in by a roof for a long time either, when the page stands still', () => {
    const floor = block(0, -1, 0, 900, 2), see = world(scene(floor)), c = slanted([40, 40, 40], [0, 0, 0]), { y } = see(c, 10).position;
    floor.position.y += 30; floor.updateMatrixWorld();
    expect(see(c, 1500).position.y).toBeCloseTo(y, 4);
    expect(see(c, 1000).position.y).toBeCloseTo(y + 30, 4);
  });
  it('goes along at once when the page goes up with its ground, and when there is nothing up here any more', () => {
    const floor = block(0, -1, 0, 900, 2), see = world(scene(floor)), c = slanted([40, 40, 40], [0, 0, 0]), { y } = see(c, 10).position, lift = (h: number) => { floor.position.y += h; floor.updateMatrixWorld(); };
    lift(30); c.position.y += 30;
    expect(see(c, 200).position.y).toBeCloseTo(y + 30, 4);
    lift(-30);
    expect(see(c, 200).position.y).toBeCloseTo(y, 4);
  });
  it('points at a place where the page finds the same one, and sees it there', () => {
    let now = 0;
    const slants = new SlantWorlds({ xr: { getCamera: () => new (class extends PerspectiveCamera {})() } } as never, () => now), c = slanted([40, 30, 45], [10, 0, 15]), all = scene(block(0, -1, 0, 300, 2));
    let own!: PerspectiveCamera;
    for (let i = 0; i < 9; i++) { now += 16; own = slants.of(all, c, [16 / 9])!; }
    const place = new Vector3(13, 0, 11), hand = new Vector3(14, 6, 20), dir = place.clone().sub(hand).normalize(), page = place.clone().project(c);
    const way = slants.wayTo(own, hand.toArray(), dir.toArray())!, cursor = own.position.clone().add(new Vector3(...way)).project(own);
    expect(cursor.x).toBeCloseTo(page.x, 4); expect(cursor.y).toBeCloseTo(page.y, 4);
    const at = slants.seenAt(own, page.x, page.y)!, seen = place.clone().project(own);
    expect(at.x).toBeCloseTo(seen.x, 4); expect(at.y).toBeCloseTo(seen.y, 4);
    expect(at.far).toBeCloseTo(-place.clone().applyMatrix4(own.matrixWorldInverse).z, 4);
    expect(slants.wayTo(c, [0, 1, 0], [0, -1, 0])).toBeNull();
  });
  it('stays where it is in a town, whatever roofs come between', () => {
    // The page follows somebody down a street. Now most of its picture shows roofs, now all of it, now the street again.
    const roofs = Array.from({ length: 7 }, () => block(0, 0, 0, 5, 1)), see = world(scene(block(0, -1, 0, 2000, 2), ...roofs)), c = slanted([40, 40, 40], [0, 0, 0], 60), ys: number[] = [];
    const spots = [[0, 0], [-0.5, 0], [0.5, 0], [0, 0.5], [0, -0.5], [-0.4, 0.4], [0.4, -0.4]], ground = new Vector3(), look = new Vector3(0, 0, -1).transformDirection(c.matrixWorld);
    for (const [under, high] of [[0, 0], [5, 45], [7, 60], [2, 45], [6, 30], [7, 45], [0, 0], [7, 60], [6, 60]] as const) {
      c.position.x += 25; c.updateMatrixWorld();
      roofs.forEach((roof, i) => { // the first is in the middle, so that is the last one to be covered
        ground.set(...(spots[i] as [number, number]), 0).unproject(c);
        roof.position.copy(ground).addScaledVector(look, (ground.y - (i >= 7 - under ? high : -50)) / -look.y); roof.updateMatrixWorld();
      });
      for (let i = 0; i < 4; i++) ys.push(see(c, 63).position.y);
    }
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.01);
  });
  it('takes the low things for the ground, but not a hole, and keeps to it as long as it is seen', () => {
    const of = (...heights: number[]) => heights.map((height, i) => ({ height, middle: !i }));
    expect(groundOf(of(0, 0, 0, 9, 0))).toEqual({ level: 0, top: 0 });
    expect(groundOf(of(9, 0, 0, 9, 0))).toEqual({ level: 0, top: 9 });
    expect(groundOf(of(0, 0, 30, 40, 50, 60, 70))).toEqual({ level: 0, top: 0 });
    expect(groundOf(of(0, 0, 0, 0, 0, 0, -20))!.level).toBe(0);
    expect(groundOf(of(30, 40, 50, 60, 70, 0.2), 0, 1)!.level).toBe(0);
    expect(groundOf(of(30, 30, 31, 30), 0, 1)!.level).toBe(30);
    expect(groundOf(of(44, 0, 0, 44, 0, 44, 44), 44, 1)!.level).toBe(0);
    expect(groundOf([])).toBeNull();
  });
  it('with z up: stands over the floor, points at the same place, and tells the body which way is up', () => {
    let now = 0;
    const slants = new SlantWorlds({ xr: { getCamera: () => new (class extends PerspectiveCamera {})() } } as never, () => now), c = slanted([0, 0, 0], [1, 1, 1]);
    c.up.set(0, 0, 1); c.position.set(0, -40, 50); c.lookAt(0, 0, 20); c.updateMatrixWorld();
    const floor = new Mesh(new BoxGeometry(300, 300, 2), new MeshBasicMaterial()); floor.position.z = 19; floor.updateMatrixWorld();
    let own!: PerspectiveCamera;
    const all = scene(floor);
    for (let i = 0; i < 9; i++) { now += 16; own = slants.of(all, c, [16 / 9])!; }
    expect(own.up.toArray()).toEqual([0, 0, 1]);
    expect(new WorldUp().see(own as never, own as never)).toBe(true);
    expect(own.position.z).toBeCloseTo(20 + (5 / Math.tan((25 * Math.PI) / 180)) * 0.6, 1);
    const place = new Vector3(3, -4, 20), hand = new Vector3(2, -12, 27), dir = place.clone().sub(hand).normalize(), page = place.clone().project(c);
    const cursor = own.position.clone().add(new Vector3(...slants.wayTo(own, hand.toArray(), dir.toArray())!)).project(own), at = slants.seenAt(own, page.x, page.y)!, seen = place.clone().project(own);
    for (const [a, b] of [[cursor, page], [at, seen]] as const) { expect(a.x).toBeCloseTo(b.x, 4); expect(a.y).toBeCloseTo(b.y, 4); }
  });
});
