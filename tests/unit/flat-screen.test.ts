import { expect, it } from 'vitest';
import { FlatScreen, UPLOADS, type Tile } from '../../src/core/flat-screen';
import { premultiply } from '../../src/core/gpu-screen';

class Screen extends FlatScreen {
  protected readonly pos = { x: 0, y: 0, z: 0 };
  constructor(n: number) { super(); for (let i = 0; i < n; i++) this.tiles.push({ ctx: { setTransform() {}, clearRect() {} } as never, part: { x: i, y: 0, w: 1, h: 1 }, key: null, waiting: false }); }
  protected resized(): void {}
  protected clear(t: Tile): void { t.waiting = true; }
  handOver(): number[] { return this.next().map((t) => t.part.x); }
}

it('parts that change all the time do not keep the others waiting', () => {
  const screen = new Screen(8), seen = new Set<number>();
  for (let i = 0; i < Math.ceil(8 / UPLOADS); i++) {
    screen.show(() => null, () => {});
    for (const n of screen.handOver()) seen.add(n);
  }
  expect(seen.size).toBe(8);
  while (screen.handOver().length);
  screen.show((p) => (p.x === 1 ? 'new' : 'same'), () => {});
  while (screen.handOver().length);
  screen.show((p) => (p.x === 1 ? 'newer' : 'same'), () => {});
  expect(screen.handOver()).toEqual([1]);
  expect(screen.handOver()).toEqual([]);
});

it('colors as the card blends them', () => {
  const data = new Uint8ClampedArray([200, 100, 50, 255, 200, 100, 50, 51, 9, 9, 9, 0]);
  premultiply(data);
  expect([...data]).toEqual([200, 100, 50, 255, 40, 20, 10, 51, 0, 0, 0, 0]);
});
