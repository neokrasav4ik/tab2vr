import { expect, it } from 'vitest';
import { MenuButton, rank } from '../../src/core/menu-button';

it('a button for the menu by its name, and none that leaves the game', () => {
  for (const name of ['Pause', '⏸', '⏸️', 'Pause game', 'Пауза']) expect(rank(name), name).toBe(2);
  for (const name of ['Menu', '☰', 'Open menu', 'Settings', ' Options ', 'Меню', '⚙']) expect(rank(name), name).toBe(1);
  for (const name of ['Main menu', 'Quit', 'Back to menu', 'Menu music', 'Taunt', 'Resume', '']) expect(rank(name), name).toBe(0);
});

const game = () => {
  class Event { constructor(readonly type: string) {} }
  const heard: string[] = [], win = { PointerEvent: Event, MouseEvent: Event } as never;
  const el = { isConnected: true, expanded: 'false', getBoundingClientRect: () => ({ x: 0, y: 0, width: 9, height: 9 }), dispatchEvent: (e: Event) => { heard.push(e.type); }, getAttribute: (n: string) => (n === 'aria-expanded' ? el.expanded : null) };
  const clicks = () => heard.filter((t) => t === 'click').length;
  return { el, clicks, button: new MenuButton(win, () => el as never, () => true) };
};
const play = { menu: false, texts: 4 };
/** What it says from one time to another, every 50 ms. */
const run = (b: MenuButton, from: number, to: number, shows: (t: number) => typeof play = () => play, at: (t: number) => number = () => 0) => { const said: string[] = []; for (let t = from; t < to; t += 50) { const s = b.poll(t, shows(t), [at(t), 0, 0]); if (s) said.push(s); } return said; };

it('nothing comes of the key: the button is pressed, and by the next Y right away', () => {
  const { button, clicks } = game();
  run(button, 0, 1000);
  expect(button.press(), 'the key goes first').toBe(false);
  button.sent(1000, play);
  expect(button.press(), 'the same press of Y, as its key is sent').toBe(false);
  expect(run(button, 1000, 1850), 'the page gets its time').toEqual([]);
  expect(run(button, 1850, 2000)).toEqual(['pressed']);
  expect(run(button, 2000, 3000, () => ({ menu: true, texts: 12 }))).toEqual(['known']);
  expect(button.press()).toBe(true);
  expect(clicks()).toBe(2);
});
it('a menu that says it is open counts, however small it is', () => {
  const { button, el } = game();
  run(button, 0, 1000);
  button.sent(1000, play);
  run(button, 1000, 2000);
  el.expanded = 'true';
  expect(run(button, 2000, 2100)).toEqual(['known']);
});
it('it is left alone where the key has brought a menu, let go of the mouse, or stopped the game without a word', () => {
  for (const shown of [{ menu: true, texts: 4 }, { menu: false, texts: 9 }]) { const { button, clicks } = game(); run(button, 0, 1000); button.sent(1000, play); run(button, 1000, 5000, () => shown); expect(clicks()).toBe(0); }
  const caught = game();
  run(caught.button, 0, 1000);
  caught.button.sent(1000, { ...play, caught: true } as never);
  run(caught.button, 1000, 5000, () => ({ ...play, caught: false }));
  expect(caught.clicks()).toBe(0);
  const still = game(), goes = (t: number) => Math.min(t, 1050);
  run(still.button, 0, 1000, undefined, goes);
  still.button.sent(1000, play);
  run(still.button, 1000, 5000, undefined, goes);
  expect(still.clicks(), 'it went on until Y').toBe(0);
});
it('a button that brings nothing is pressed once and no more', () => {
  const { button, clicks } = game();
  run(button, 0, 1000);
  button.sent(1000, play); run(button, 1000, 6000);
  button.sent(6000, play); run(button, 6000, 11000);
  expect(clicks()).toBe(1);
  expect(button.known).toBe(null);
});
