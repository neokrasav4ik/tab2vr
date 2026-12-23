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
