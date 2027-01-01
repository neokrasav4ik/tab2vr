import { describe, expect, it } from 'vitest';
import { HeldPage, OnlineWatch } from '../../src/core/pause';

describe('a page without a pause is held', () => {
  it('only after it had the time to see its own key, and then until it is let go', () => {
    const h = new HeldPage();
    h.hold(0);
    expect([h.on, h.poll(100, [0, 0, 0], false), h.poll(310, [1, 0, 0], false), h.on]).toEqual([false, null, 'holds', true]);
    for (let t = 320; t < 5000; t += 100) expect(h.poll(t, [1.5, 0, 0], false)).toBe(null);
    h.go();
    expect([h.on, h.poll(6000, [9, 0, 0], false)]).toEqual([false, null]);
  });
  it('a menu that its own key brings lets it run', () => {
    const h = new HeldPage();
    h.hold(0);
    expect([h.poll(100, [0, 0, 0], true), h.on, h.poll(400, [0, 0, 0], false)]).toEqual([null, false, null]);
    h.hold(1000, true);
    expect([h.on, h.poll(1010, [0, 0, 0], true), h.on, h.failed]).toEqual([true, 'goes', false, false]);
  });
  it('one that moves on without frames is not held again', () => {
    const h = new HeldPage();
    h.hold(0, true);
    expect([h.poll(100, [1, 0, 0], false), h.poll(600, [2, 0, 0], false), h.poll(700, [3, 0, 0], false)]).toEqual([null, null, 'goes']);
    expect([h.on, h.failed]).toEqual([false, true]);
  });
});

it('a page that hears from others all the time plays over the net, one that is told something now and then does not', () => {
  let now = 0;
  class Socket extends EventTarget { constructor(readonly url: string) { super(); } }
  const win = { WebSocket: Socket, performance: { now: () => now } } as unknown as Window & typeof globalThis, watch = new OnlineWatch(win);
  const s = new win.WebSocket('wss://x') as unknown as Socket;
  expect([s instanceof Socket, s instanceof win.WebSocket, s.url]).toEqual([true, true, 'wss://x']);
  for (let i = 0; i < 9; i++) { now += 2000; s.dispatchEvent(new Event('message')); }
  expect(watch.with).toBe(false);
  for (let i = 0; i < 9; i++) { now += 50; s.dispatchEvent(new Event('message')); }
  expect(watch.with).toBe(true);
  now += 5000;
  expect(watch.with).toBe(false);
});
