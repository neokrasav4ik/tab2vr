import { expect, it } from 'vitest';
import { isSeen } from '../../src/core/menu-pictures';
import { layersOf } from '../../src/core/page-art';

interface Fake { up?: Fake; solid?: boolean; contains(o: Fake): boolean }
const el = (up?: Fake, solid = false): Fake => ({ up, solid, contains(o) { for (let e: Fake | undefined = o; e; e = e.up) if (e === this) return true; return false; } });
const seen = (e: Fake, stack: Fake[]) => isSeen(e as never, stack as never, (x) => !!(x as unknown as Fake).solid);

it('a picture of a menu that something solid lies on is not shown', () => {
  const body = el(), menu = el(body), picture = el(menu), title = el(picture, true), game = el(body, true);
  expect(seen(picture, [title, picture, menu, body])).toBe(true);
  expect(seen(picture, [menu, game, body]), 'the mouse goes through it').toBe(true);
  expect(seen(picture, [game, picture, menu, body]), 'the game is over it').toBe(false);
  expect(seen(picture, [el(body), picture])).toBe(true);
});
it('the layers of a background', () => {
  expect(layersOf('linear-gradient(rgba(0, 0, 0, 0.5), rgb(1, 2, 3)), url("a.png")')).toEqual(['linear-gradient(rgba(0, 0, 0, 0.5), rgb(1, 2, 3))', 'url("a.png")']);
});
it('the picture that a page has behind its game does not cover the world in the menu', () => {
  const body = el(), frame = el(body), game = el(frame, true), bar = el(frame);
  const at = (stack: Fake[], solid: (e: Fake) => boolean) => isSeen(frame as never, stack as never, (x) => !!(x as unknown as Fake).solid, solid as never);
  expect(at([game, frame, body], (e) => e === game)).toBe(false);
  expect(at([bar, game, frame, body], (e) => e === game), 'a bar over the game').toBe(false);
  expect(at([game, frame, body], () => false), 'it shows through a canvas with alpha').toBe(true);
  expect(at([bar, frame, body], (e) => e === game), 'beside the game').toBe(true);
});
