import { PerspectiveCamera, Raycaster, Vector2 } from 'three';
import { describe, expect, it } from 'vitest';
import { ControlChoice, layoutOf, OwnWay } from '../../src/core/controls';
import { HandPick } from '../../src/core/hand-pick';
import { movesIn } from '../../src/core/page-source';
import { hookMath } from '../../src/core/math-hooks';
import { Rig } from '../../src/core/rig';
import { Stroll } from '../../src/core/stroll';

const NONE = { x: 0, y: 0 }, SETTINGS = { levelHorizon: true, up: 0, chase: false, chaseUp: 0, chaseBack: 0, forward: 0, drawDistance: 0 };
/** Pushes the sticks for so long and says how far that is. */
function go(ms: number, left = NONE, right = NONE, yaw = 0, pitch = 0) {
  const s = new Stroll(), sum = [0, 0, 0, 0];
  for (let t = 0; t <= ms; t += 10) { const g = s.poll(left, right, yaw, pitch, t); if (g) { g.move.forEach((v, i) => { sum[i]! += v; }); sum[3]! += g.turn; } }
  return sum as [number, number, number, number];
}

describe('pages in which nothing can walk', () => {
  it('the left stick goes where the head looks, slowly at first', () => {
    const [x, y, z] = go(500, { x: 0, y: -1 });
    expect([x, y]).toEqual([0, 0].map((v) => expect.closeTo(v, 5)));
    expect(z).toBeCloseTo(-1, 1);
    expect(go(500, { x: 0, y: -1 }, NONE, Math.PI / 2)[0], 'to the left').toBeCloseTo(-1, 1);
    expect(go(500, { x: 1, y: 0 })[0], 'a step to the right').toBeCloseTo(1, 1);
    expect(-go(5000, { x: 0, y: -1 })[2], 'far away things are reached, too').toBeGreaterThan(30);
  });
  it('down to a board he looks at, but not into the ground on a walk', () => {
    expect(go(1000, { x: 0, y: -1 }, NONE, 0, -1)[1]).toBeLessThan(-1);
    expect(go(1000, { x: 0, y: -1 }, NONE, 0, -0.2)[1]).toBeCloseTo(0, 5);
  });
  it('the right stick turns or lifts, not both', () => {
    const turn = go(1000, NONE, { x: 1, y: 0.3 });
    expect(turn[3]).toBeCloseTo(-1.8, 1);
    expect(turn[1]).toBe(0);
    expect(go(500, NONE, { x: 0.2, y: -1 })[1]).toBeGreaterThan(0.3);
    expect(go(1000, { x: 0.1, y: 0.1 }, { x: 0.1, y: 0 })).toEqual([0, 0, 0, 0]);
  });
  it('to a board that lies below him he goes straight, and round it while he looks at it', () => {
    const board: [number, number, number] = [0, -20, -35], s = new Stroll(), at = [0, 0, 0];
    let t = 0;
    for (; t < 1500; t += 10) s.poll({ x: 0, y: -1 }, NONE, 0.2, -0.1, t, board)?.move.forEach((v, i) => { at[i]! += v; });
    expect(at[0]).toBeCloseTo(0, 5);
    expect(at[1]! / at[2]!).toBeCloseTo((-20 + 1.5) / -35, 3);
    expect(s.poll(NONE, { x: 1, y: 0 }, 0, 0, t += 10, board)).toMatchObject({ round: true });
    expect(s.poll(NONE, { x: 1, y: 0 }, 2, 0, t += 10, board), 'until he lets go').toMatchObject({ round: true });
    s.poll(NONE, NONE, 2, 0, t += 10, board);
    expect(s.poll(NONE, { x: 1, y: 0 }, 2, 0, t += 10, board)!.round, 'it is behind him').toBeUndefined();
    const near = new Stroll(); near.poll(NONE, NONE, 0, 0, 0);
    const step = near.poll({ x: 0, y: -1 }, { x: 1, y: 0 }, 0, 0, 100, [0, -2, -2])!;
    expect(step.round).toBeUndefined(); expect(step.move[1]).toBeCloseTo(0, 5);
  });
  it('he comes to it in a few seconds and does not run over it', () => {
    const s = new Stroll(), at = [0, 20, 35]; let t = 0, fastest = 0;
    const step = () => { const m = s.poll({ x: 0, y: -1 }, NONE, 0, 0, t += 10, [-at[0]!, -at[1]!, -at[2]!])?.move ?? [0, 0, 0]; m.forEach((v, i) => { at[i]! += v; }); return Math.hypot(...m) * 100; };
    while (at[2]! > 3.2 && t < 20000) step();
    expect(t).toBeLessThan(9000); expect(at[1]!).toBeLessThan(4);
    for (const end = t + 600; t < end;) fastest = Math.max(fastest, step());
    expect(fastest).toBeLessThan(3);
  });
  it('round something he stays as far from it as he was, and it stays before him', () => {
    const cam = new PerspectiveCamera(), rig = new Rig(cam as never);
    cam.position.set(3, 20, 30); cam.updateMatrixWorld();
    rig.scaleEyes({ matrix: new PerspectiveCamera().matrix, cameras: [] } as never, [{ transform: { position: { x: 0.8, y: 1.6, z: -0.5 } } }] as never);
    const see = () => { rig.follow(cam as never, SETTINGS as never); const p = cam.position.clone(), q = cam.quaternion.clone(); rig.headInWorld(p, q); const to = Math.atan2(-(3 - p.x), -(0 - p.z)), yaw = Math.atan2(2 * (q.w * q.y), 1 - 2 * q.y * q.y); return { far: Math.hypot(p.x - 3, p.z), off: Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)), x: p.x }; };
    const was = see();
    for (let i = 0; i < 10; i++) { rig.go([0, 0, 0], -0.1, [3, 0, 0]); see(); }
    const is = see();
    expect(is.far).toBeCloseTo(was.far, 4); expect(is.off).toBeCloseTo(was.off, 4); expect(is.x).toBeLessThan(was.x - 20);
  });
  it('he turns where he stands, also away from the middle of his room, and recentering takes him back', () => {
    const cam = new PerspectiveCamera(), rig = new Rig(cam as never), at = () => { const p = cam.position.clone(), q = cam.quaternion.clone(); rig.headInWorld(p, q); return { p: p.toArray(), yaw: Math.atan2(2 * (q.w * q.y), 1 - 2 * q.y * q.y) }; };
    cam.position.set(3, 5, 7);
    const eye = new PerspectiveCamera();
    rig.scaleEyes({ matrix: eye.matrix, cameras: [] } as never, [{ transform: { position: { x: 0.8, y: 1.6, z: -0.5 } } }] as never);
    const draw = () => rig.follow(cam as never, SETTINGS as never);
    draw();
    const from = at();
    rig.go([1, 0, 2], 0); draw();
    expect(at().p).toEqual([from.p[0]! + 1, from.p[1]!, from.p[2]! + 2].map((v) => expect.closeTo(v, 5)));
    const here = at();
    for (let i = 0; i < 3; i++) { rig.go([0, 0, 0], 0.4); draw(); }
    expect(at().p).toEqual(here.p.map((v) => expect.closeTo(v, 5)));
    expect(at().yaw - here.yaw).toBeCloseTo(1.2, 5);
    rig.goBack(); draw();
    expect(at().p).toEqual(from.p.map((v) => expect.closeTo(v, 5)));
  });
  it('a click means what he sees where his hand points, wherever he has gone; the page has its camera back at once', () => {
    const cam = new PerspectiveCamera(), rig = new Rig(cam as never), pick = new HandPick(), ray = new Raycaster();
    cam.position.set(0, 30, 20); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    rig.scaleEyes({ matrix: new PerspectiveCamera().matrix, cameras: [] } as never, [{ transform: { position: { x: 0.2, y: 1.5, z: 0 } } }] as never);
    rig.follow(cam as never, SETTINGS as never);
    rig.go([5, -20, 0], 0); rig.follow(cam as never, SETTINGS as never);
    const home = cam.matrixWorld.toArray(), look = () => { cam.updateMatrixWorld(); ray.setFromCamera(new Vector2(0, 0), cam); };
    expect(pick.aim(rig.pointing({ dir: [0, -1, 0] }, cam.matrixWorld.clone() as never) as never)).toBe(true);
    pick.during(cam as never, true, look);
    expect(ray.ray.origin.toArray()).toEqual([5.2, 11.5, 20].map((v) => expect.closeTo(v, 4)));
    expect(ray.ray.direction.toArray()).toEqual([0, -1, 0].map((v) => expect.closeTo(v, 4)));
    expect(pick.known).toBe(true);
    expect(pick.aim(pick.world!.clone()), 'nothing new').toBe(false);
    look();
    expect(ray.ray.origin.y).toBeCloseTo(30, 4);
    expect(cam.matrixWorld.toArray()).toEqual(home);
    expect(Object.hasOwn(cam, 'updateMatrixWorld')).toBe(false);
  });
  it('a page that looks again in its own frames finds the same', () => {
    const cam = new PerspectiveCamera(), other = new PerspectiveCamera(), pick = new HandPick(), ray = new Raycaster(), hooks = hookMath(cam as never);
    cam.position.set(0, 30, 20); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    const from = (x: number, c = cam) => { ray.setFromCamera(new Vector2(x, 0), c); return [...ray.ray.origin.toArray(), ...ray.ray.direction.toArray()].map((v) => +v.toFixed(4) + 0); };
    const own = from(0), side = from(0.5), hand = cam.matrixWorld.clone().makeRotationX(-Math.PI / 2).setPosition(3, 5, 1);
    pick.aim(hand as never);
    pick.again(hooks, cam as never);
    expect(from(0), 'it is not known yet that the page looks through its camera').toEqual(own);
    pick.during(cam as never, true, () => from(0));
    expect(from(0)).toEqual([3, 5, 1, 0, -1, 0]);
    expect(from(0.5), 'not where the cursor is').toEqual(side);
    expect(from(0, other)).toEqual([0, 0, 0, 0, 0, -1]);
    pick.stop();
    expect(from(0)).toEqual(own);
  });
  it('a page that does not look through its camera then keeps the usual cursor', () => {
    const cam = new PerspectiveCamera(), pick = new HandPick();
    for (let i = 0; i < 40; i++) { const m = cam.matrixWorld.clone().makeRotationY(i / 10); if (pick.aim(m as never) && pick.works) pick.during(cam as never, true, () => {}); }
    expect(pick.works).toBe(false);
  });
  it('knows pages with keys for moving about from those without', () => {
    for (const s of ["if(e.code==='KeyW')go()", 'case"w":go();break;case"a":l();break;case"s":b();break;case"d":r()', 'keys={ArrowUp:1}', "e.key==='w'", 'e.keyCode===38', '"ArrowLeft"===e.key', 'switch(c){case 87:up()}', 'x=+!!held.ArrowRight-!!held.KeyA']) expect(movesIn(s), s).toBe(true);
    for (const s of ['this.keys={LEFT:`ArrowLeft`,UP:`ArrowUp`,RIGHT:`ArrowRight`,BOTTOM:`ArrowDown`},this.x=1', 'gh=[`x`,`y`,`z`,`w`]', 'n!==`w`&&n!==`b`', '["Shift","Control"].includes(e.key)']) expect(movesIn(s), s).toBe(false);
  });
  it('a page that answers to the stick after all walks itself; one that is on its way anyway says nothing', () => {
    const run = (speed: (t: number) => number) => { const w = new OwnWay(); let x = 0; for (let t = 0; t < 4000; t += 14) { x += speed(t) * 0.014; w.poll((t > 1000 && t < 1800) || (t > 2500 && t < 3300), [x, 0, 0], t); } return [w.walks, w.free]; };
    expect(run(() => 0), 'a board').toEqual([false, true]);
    expect(run((t) => ((t > 1100 && t < 1900) || (t > 2600 && t < 3400) ? 3 : 0)), 'a game').toEqual([true, false]);
    expect(run((t) => (t > 1100 && t < 1900 ? 3 : 0)), 'its camera went off just then').toEqual([false, true]);
    expect(run(() => 2), 'a flight over it').toEqual([false, false]);
    expect(run((t) => (t > 1200 && t < 1900) || t > 2700 ? 9 : 1), 'one that hurries up twice just then').toEqual([false, false]);
  });
  it('only then the keys that others have are left alone', () => {
    const c = new ControlChoice();
    c.channel = 'keys';
    expect(c.keys['left-stick-up']).toBe('KeyW');
    c.canStroll = true;
    expect(c.strolls, 'nobody has read the scripts yet').toBe(false);
    c.words.scripted = { moves: false };
    expect(c.strolls).toBe(true);
    expect(c.keys).toMatchObject({ 'right-trigger': 'Button0', 'y-tap': 'Pause', 'left-stick-up': 'KeyW+ArrowUp' });
    c.words.readList([{ keys: 'W A S D', does: 'Move' }]);
    expect(c.strolls).toBe(false);
    expect(layoutOf('keys')['left-stick-up']).toBe('KeyW');
  });

  it('does not go further from a board than the page has put him: there is only the dark', () => {
    const s = new Stroll(), at: [number, number, number] = [0, 20, 15], to = () => at.map((v) => -v) as [number, number, number], far = () => Math.hypot(...at);
    let t = 0;
    const push = (ms: number, x: number, y: number, yaw = 0) => { for (const end = t + ms; t < end; t += 14) s.poll({ x, y }, NONE, yaw, 0, t, to(), 25)?.move.forEach((v, i) => { at[i]! += v; }); };
    push(100, 0, 0);
    push(24000, 1, 0);
    expect(far(), 'to the side').toBeCloseTo(25, 1);
    push(100, 0, 0);
    push(24000, 0, 1);
    expect(far(), 'and back').toBeCloseTo(25, 1);
    push(100, 0, 0);
    push(1500, 0, -1, Math.atan2(at[0], at[2]));
    expect(far(), 'but to it').toBeLessThan(22);
  });

  it('does not sink or rise by itself at the end of its reach', () => {
    const s = new Stroll(), at: [number, number, number] = [0, 6, 8], start = [...at];
    let t = 0;
    const far = () => Math.hypot(...at);
    const push = (ms: number, left: { x: number; y: number }, right = NONE, yaw = 0, pitch = 0) => {
      for (const end = t + ms; t < end; t += 14) { s.poll(left, right, yaw, pitch, t, at.map((v) => -v) as [number, number, number], 10)?.move.forEach((v, i) => { at[i]! += v; }); expect(far()).toBeLessThan(10.01); }
      s.poll(NONE, NONE, yaw, pitch, t += 14, at.map((v) => -v) as [number, number, number], 10);
    };
    push(20000, { x: 1, y: 0 });
    expect(at[1], 'to the side').toBeCloseTo(start[1]!, 3);
    expect(at[0], 'and he has gone there').toBeGreaterThan(7);
    push(20000, { x: 0, y: 1 }, NONE, Math.atan2(at[0], at[2]), -0.6);
    expect(at[1], 'back, his eyes on the board').toBeCloseTo(start[1]!, 1);
    push(3000, NONE, { x: 0, y: -1 });
    expect(at[1], 'up when he asks').toBeGreaterThan(8);
    push(4000, NONE, { x: 0, y: 1 });
    expect(at[1], 'and down').toBeLessThan(6);
  });
  it('points at a small thing far away although the hand trembles, and is there when it has moved on', () => {
    const pick = new HandPick(), off: number[] = [], at = (yaw: number, t: number) => {
      const y = yaw + 0.5 * Math.sin(t * 0.05), p = -40 + 0.5 * Math.sin(t * 0.043), r = Math.PI / 180;
      const d = pick.steady([-Math.sin(y * r) * Math.cos(p * r), Math.sin(p * r), -Math.cos(y * r) * Math.cos(p * r)], 1, t);
      return Math.hypot((Math.atan2(-d[0], -d[2]) / r - yaw) * Math.cos(40 * r), Math.asin(d[1]) / r + 40);
    };
    for (let t = 0; t < 3000; t += 14) { const e = at(0, t); if (t > 1000) off.push(e); }
    expect(Math.max(...off)).toBeLessThan(0.25);
    for (let t = 3000; t < 3500; t += 14) at(20, t);
    expect(at(20, 3500)).toBeLessThan(0.6);
  });
});
