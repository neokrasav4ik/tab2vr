import { expect, test } from 'vitest';
import { ReadingPace } from '../../src/core/reading-pace';
import { MenuPresses } from '../../src/core/input';

/** Timers come once in a frame of `frame` ms: how long do `work` ms take? */
function reading(work: number, frame: number, hurry: boolean): number {
  const pace = new ReadingPace();
  let now = 1000, done = 0;
  if (hurry) pace.hurry(now);
  pace.ends(now);
  for (;;) { now += frame; const ms = pace.piece(now); done += ms; now += ms; if (done >= work) return now - 1000; pace.ends(now); }
}

test('during play a piece is short, however long it has waited', () => {
  const pace = new ReadingPace();
  pace.ends(0);
  expect(pace.piece(5)).toBe(1);
  expect(pace.piece(500)).toBe(1);
});

test('after a press the page is read much sooner on a busy page', () => {
  expect(reading(40, 25, false)).toBeGreaterThan(1000);
  expect(reading(40, 25, true)).toBeLessThan(260);
});

test('a hurry never takes more than 5 ms at a time, nothing more where timers come at once, and is over by itself', () => {
  const pace = new ReadingPace();
  pace.hurry(0);
  pace.ends(0);
  expect(pace.piece(4)).toBe(1);
  expect(pace.piece(2000)).toBe(5);
  pace.ends(2000);
  expect(pace.piece(2600)).toBe(1);
});

test('only Y may open a menu, any button may close one, and each press counts once', () => {
  const pads = (left: number[], right: number[]) => Object.fromEntries(Object.entries({ left, right }).map(([h, on]) => [h, { buttons: [0, 1, 2, 3, 4, 5].map((i) => ({ pressed: on.includes(i) })) }])) as never;
  const presses = new MenuPresses();
  expect(presses.poll(pads([], [0]), false)).toBe(false);
  expect(presses.poll(pads([5], [0]), false)).toBe(true);
  expect(presses.poll(pads([5], [0]), false)).toBe(false);
  expect(presses.poll(pads([], []), true)).toBe(false);
  expect(presses.poll(pads([], [4]), true)).toBe(true);
  expect(presses.poll(pads([], [4]), true)).toBe(false);
});
