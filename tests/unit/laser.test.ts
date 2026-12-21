import { describe, expect, it } from 'vitest';
import { buildGamepad, DEFAULT_BUTTONS, InputGate, type Pads } from '../../src/core/input';
import { Repeater } from '../../src/core/laser';
import { sliderValue } from '../../src/core/page-pointer';
import { hitScreen } from '../../src/core/vr-screen';

const pad = (pressed: number[], axes = [0, 0, 0, 0]) => ({
  buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: pressed.includes(i), touched: false, value: +pressed.includes(i) })), axes,
}) as unknown as Gamepad;

describe('hitScreen', () => {
  const at = { pos: { x: 0, y: 1.6, z: 0 }, yaw: 0, k: 1, aspect: 0.5 };
  it('straight ahead is a little above the middle', () => {
    const h = hitScreen({ origin: [0, 1.6, 0], dir: [0, 0, -1] }, at)!;
    expect(h).toMatchObject({ inside: true, x: 0.5 });
    expect(h.y).toBeCloseTo(0.5 - 0.12 / 0.75);
  });
  it('turns and grows with the screen', () => {
    const h = hitScreen({ origin: [0, 1.6, 0], dir: [-1, 0, 0] }, { ...at, yaw: Math.PI / 2, k: 10 })!;
    expect(h.x).toBeCloseTo(0.5);
    expect(h.to[2]).toBeCloseTo(-1.6);
  });
  it('misses', () => {
    expect(hitScreen({ origin: [0, 1.6, 0], dir: [0, 0, 1] }, at)).toBeNull();
    expect(hitScreen({ origin: [0, 1.6, 0], dir: [1, 0, -1] }, at)!.inside).toBe(false);
  });
});

it('InputGate hides a press until it is released', () => {
  const g = new InputGate();
  const pressed = (p: Pads) => { g.update(p); return buildGamepad(p, DEFAULT_BUTTONS, 0, g).buttons.flatMap((b, i) => (b.pressed ? [i] : [])); };
  const b = { right: pad([5], [0, 0, 1, 0]) };
  g.all = true;
  expect(pressed(b)).toEqual([]);
  g.all = false;
  expect(pressed(b)).toEqual([]);
  expect(buildGamepad(b, DEFAULT_BUTTONS, 0, g).axes).toEqual([0, 0, 0, 0]);
  expect(pressed({ right: pad([]) })).toEqual([]);
  expect(pressed(b)).toEqual([1]);
  g.capture('right', 5);
  expect(pressed({ right: pad([0, 5]) })).toEqual([7]);
});

it('Repeater: a step, a pause, a series; waits for the centre at first', () => {
  const r = new Repeater();
  const run = (v: number, from: number, to: number) => { let n = 0; for (let t = from; t < to; t += 10) n += r.poll(v, t); return n; };
  expect(run(1, 0, 1000)).toBe(0);
  r.poll(0, 1000);
  expect(run(1, 1010, 1300)).toBe(1);
  expect(run(1, 1300, 2000)).toBeGreaterThan(5);
  expect(r.poll(-1, 2000)).toBe(-1);
});

it('sliderValue keeps to the steps', () => {
  expect(sliderValue(-5, 5, 0.05, 0.503)).toBe(0.05);
  expect(sliderValue(0, 100, 30, 2)).toBe(90);
  expect(sliderValue(50, 2500, 50, -1)).toBe(50);
});
