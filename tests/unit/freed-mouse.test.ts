import { expect, test } from 'vitest';
import { FreedMouse, Walk } from '../../src/core/freed-mouse';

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

test('he walks after the menu, and other things are to be seen than before it: the game goes on, and the next menu is one', () => {
  const f = played(), compass = {}, list = {};
  f.menu({ over: [null, menu], texts: 9 }, true, 0);
  const on = { over: [null, compass, list], texts: 9 };
  expect(f.menu(on, true, 5000), 'it still looks like one').toBe(true);
  expect(f.walked(on)).toBe(true);
  expect(f.menu(on, true, 5200)).toBe(false);
  expect(f.menu(on, true, 9000)).toBe(false);
  expect(f.menu({ over: [null, menu, list], texts: 9 }, true, 9200), 'the next pause').toBe(true);
});

test('nothing has come since the mouse was let go, and he walks: no menu, until he asks for one', () => {
  const f = played(), sight = { over: [hud], texts: 1 };
  expect(f.menu(sight, false, 0)).toBe(true);
  f.walked(sight);
  expect(f.menu(sight, false, 200)).toBe(false);
  f.asked();
  expect(f.menu(sight, false, 400)).toBe(true);
});

test('what lies over the middle is a menu, also if the world behind it goes', () => {
  const f = played(), shop = { over: [menu], texts: 9 };
  f.menu(shop, true, 0);
  expect(f.walked(shop)).toBe(false);
  expect(f.menu(shop, true, 200)).toBe(true);
});

const steps = (push: number, by: (i: number) => [number, number], rest: (i: number) => [number, number] = () => [0, 0]) => {
  const w = new Walk(), dir = { x: 0, z: -1 };
  let at = 0, [x, z] = [0, 0], goes = false;
  for (let i = 0; i < 40; i++) { [x, z] = rest(i); w.goes({ x, z }, dir, 0, at += 14); }
  const [x0, z0] = [x, z];
  for (let i = 1; i <= 60; i++) { const [dx, dz] = by(i); goes = w.goes({ x: x0 + dx, z: z0 + dz }, dir, push, at += 14) || goes; }
  return goes;
};

test('a player walks: the camera goes where the stick is pushed', () => {
  expect(steps(1, (i) => [0, -i * 0.05])).toBe(true);
  expect(steps(-1, (i) => [0, i * 0.05]), 'back').toBe(true);
  expect(steps(1, () => [0, 0]), 'it stands').toBe(false);
  expect(steps(1, (i) => [i * 0.05, 0]), 'along a row of heroes').toBe(false);
  expect(steps(1, (i) => [0, -i * 0.05], (i) => [0, -i * 0.05]), 'the picture behind a menu goes on by itself').toBe(false);
});

test('a talk that waits for one button below needs the mouse, also after a menu of the same talk', () => {
  const f = new FreedMouse(), exit = {}, choose = {};
  f.plays({ over: [null], texts: 1, button: exit });
  expect(f.menu({ over: [null], texts: 1, button: exit }, false, 0, true), 'it was there during the game').toBe(false);
  expect(f.menu({ over: [menu, menu, menu, menu], texts: 9 }, true, 100, true), 'the weapons').toBe(true);
  expect(f.menu({ over: [null], texts: 1, button: choose }, false, 200, true), 'and what comes after them').toBe(true);
  expect(f.menu({ over: [null], texts: 1, button: choose }, false, 5000, true), 'for as long as it stands there').toBe(true);
  f.menu({ over: [null], texts: 1 }, false, 5100, true);
  expect(f.menu({ over: [null], texts: 1 }, false, 5600, true), 'it has been pressed').toBe(false);
});

test('a button that comes as the player walks without the mouse is no menu', () => {
  const f = played();
  f.menu({ over: [hud], texts: 1 }, false, 0);
  expect(f.walked({ over: [hud], texts: 1 })).toBe(true);
  expect(f.menu({ over: [hud], texts: 1, button: {} }, false, 1000)).toBe(false);
});
