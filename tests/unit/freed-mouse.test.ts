import { expect, test } from 'vitest';
import { FreedMouse } from '../../src/core/freed-mouse';

const hud = {}, menu = {}, settings = {};
const played = () => { const f = new FreedMouse(); f.plays({ over: [hud], texts: 1 }); return f; };

test('a menu that is closed is over, also if the page never asks for the mouse again', () => {
  const f = played();
  expect(f.menu({ over: [hud, menu], texts: 4 }, true, 0)).toBe(true);
  expect(f.menu({ over: [hud], texts: 1 }, false, 1000), 'it may only be fading').toBe(true);
  expect(f.menu({ over: [hud], texts: 1 }, false, 1500)).toBe(false);
  expect(f.menu({ over: [menu], texts: 1 }, false, 3000), 'the next pause').toBe(true);
  expect(f.menu({ over: [], texts: 1 }, false, 3200)).toBe(true);
  expect(f.menu({ over: [], texts: 1 }, false, 3700)).toBe(false);
});

test('from one menu to another it stays a menu', () => {
  const f = played();
  f.menu({ over: [menu], texts: 1 }, true, 0);
  expect(f.menu({ over: [], texts: 0 }, false, 200)).toBe(true);
  expect(f.menu({ over: [settings], texts: 1 }, false, 400), 'nothing in it looks like a menu').toBe(true);
  expect(f.menu({ over: [settings], texts: 1 }, false, 5000)).toBe(true);
});

test('nothing has come: the menu may be a part of the picture of the game', () => {
  const f = played();
  for (const at of [0, 1000, 9000]) expect(f.menu({ over: [hud], texts: 2 }, false, at)).toBe(true);
});

test('played on without the mouse: a message at the side is no menu', () => {
  const f = played(), toast = {};
  f.menu({ over: [menu], texts: 4 }, true, 0);
  for (const at of [100, 600]) f.menu({ over: [hud], texts: 1 }, false, at);
  expect(f.menu({ over: [hud, null, toast], texts: 5 }, false, 800)).toBe(false);
  expect(f.menu({ over: [settings], texts: 1 }, false, 1000)).toBe(true);
});

test('the menu was there a moment before the mouse was let go', () => {
  const f = played();
  f.plays({ over: [menu], texts: 4 });
  expect(f.menu({ over: [menu], texts: 4 }, false, 0)).toBe(true);
  expect(f.menu({ over: [menu], texts: 4 }, false, 9000)).toBe(true);
  for (const at of [9200, 9700]) f.menu({ over: [hud], texts: 1 }, false, at);
  expect(f.menu({ over: [hud], texts: 1 }, false, 9800)).toBe(false);
});

test('the player got into a car: nothing has come, and it goes on at once', () => {
  const f = played(), shop = {};
  expect(f.menu({ over: [hud], texts: 1 }, false, 0, true)).toBe(false);
  expect(f.menu({ over: [hud, {}], texts: 5 }, false, 500, true), 'a message: how to drive').toBe(false);
  expect(f.menu({ over: [shop], texts: 4 }, false, 900, true), 'it was a shop').toBe(true);
  expect(f.menu({ over: [shop], texts: 4 }, false, 9000, true)).toBe(true);
});

test('in the car the old hints and the new ones are there together for a moment: no menu, but what stays is one', () => {
  const f = played(), look = (at: number, looks: boolean) => f.menu({ over: [hud], texts: 9 }, looks, at, true);
  expect([look(0, false), look(200, true), look(500, true), look(700, false)]).toEqual([false, false, false, false]);
  expect([look(2000, true), look(2700, true), look(2800, true)]).toEqual([false, true, true]);
});
