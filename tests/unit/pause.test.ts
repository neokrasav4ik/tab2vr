import { expect, it } from 'vitest';
import { PauseKey, PauseWays, StartWatch } from '../../src/core/pause';

const seventeen = Array.from({ length: 17 }, (_, i) => i);
const looks = (read: (b: number[]) => void) => { const w = new StartWatch(); for (let i = 0; i < 3; i++) read(w.noting(seventeen)); return w.settle(); };

it('whether a page knows the button Start', () => {
  expect(looks((b) => b[0]! + b[7]!)).toBe('never');
  expect(looks((b) => b[0]! + b[9]!)).toBe('own');
  expect(looks((b) => b.map((v) => v))).toBe('all');
  expect(looks((b) => { b.map((v) => v); })).toBe('all');
  let n = 0;
  expect(looks((b) => (n++ ? b[9] : b.map((v) => v))), 'later it looks for that one').toBe('own');
});
it('it gets the buttons as they are', () => { expect([...new StartWatch().noting(seventeen)]).toEqual(seventeen); });

it('the key for a pause is pressed only where Start does nothing', () => {
  const play = { menu: false, texts: 4 }, key = new PauseKey();
  expect(key.ask(0, 'never', play), 'at once').toBe(true);
  expect(key.poll(5000, play)).toBe(false);
  expect(key.ask(0, 'own', play)).toBe(false);
  expect(key.poll(5000, play), 'the page knows what to do').toBe(false);
  expect(key.ask(0, 'all', play)).toBe(false);
  expect(key.poll(400, { menu: true, texts: 9 }), 'Start was enough').toBe(false);
  expect(key.poll(5000, play)).toBe(false);
  key.ask(0, 'all', play);
  expect(key.poll(400, play)).toBe(false);
  expect(key.poll(1000, { menu: false, texts: 5 })).toBe(true);
  expect(key.poll(1100, play), 'once').toBe(false);
  key.ask(0, 'all', { ...play, looks: 5 });
  expect(key.poll(1500, { ...play, looks: 6 }), 'a slow page: nobody has seen yet whether there is a menu').toBe(false);
  expect(key.poll(2200, { ...play, looks: 7 })).toBe(true);
  key.ask(0, 'all', { ...play, caught: true });
  expect(key.poll(1000, { ...play, caught: false }), 'it has let go of the mouse for its menu').toBe(false);
  expect(key.poll(5000, play)).toBe(false);
});

/** Y at 0, then what the page shows and where its camera is, every 50 ms. */
const after = (w: PauseWays, by: 'start' | 'escape' | 'key', shows: (t: number) => { menu: boolean; texts: number }, at: (t: number) => number, ways: Array<'start' | 'escape' | 'key'> = ['start', 'escape', 'key']) => {
  w.pressed(0, by, { menu: false, texts: 4 });
  let news = 0;
  for (let t = 50; t < 5000; t += 50) if (w.poll(t, shows(t), [at(t), 0, 0], () => ways)) news++;
  return [w.way, w.sure, news];
};
const same = () => ({ menu: false, texts: 4 });
it('no menu after Y, and the game goes on: the next Y tries another way', () => {
  const w = new PauseWays();
  expect(after(w, 'start', same, (t) => t / 100)).toEqual(['escape', false, 1]);
  expect(after(w, 'escape', same, (t) => t / 100)).toEqual(['key', false, 1]);
  expect(after(w, 'key', (t) => ({ menu: t > 300, texts: t > 300 ? 9 : 4 }), (t) => t / 100), 'that was it').toEqual(['key', true, 0]);
  expect(after(w, 'key', same, (t) => t / 100), 'it stays, whatever happens later').toEqual(['key', true, 0]);
});
it('a game that may have stopped without a menu keeps its way: the next Y starts it again', () => {
  expect(after(new PauseWays(), 'start', same, () => 7)).toEqual([null, false, 0]);
  expect(after(new PauseWays(), 'start', same, (t) => Math.min(t, 1200) / 100), 'it comes to rest').toEqual([null, false, 0]);
  expect(after(new PauseWays(), 'escape', same, (t) => t / 100, ['escape']), 'there is no other').toEqual([null, false, 0]);
  expect(after(new PauseWays(), 'start', () => ({ menu: false, texts: 12 }), (t) => t / 100), 'something has come up').toEqual([null, false, 0]);
});
it('Y in a menu closes it and says nothing of the way', () => {
  const w = new PauseWays();
  w.pressed(0, 'start', { menu: true, texts: 9 });
  expect([1000, 2000, 3000].some((t) => w.poll(t, same(), [t, 0, 0], () => ['start', 'escape']))).toBe(false);
});

it('a page without a pause: every way was tried, and the game went on each time', () => {
  const go = (t: number) => t / 100, w = new PauseWays();
  after(w, 'start', same, go); after(w, 'escape', same, go);
  expect(w.none, 'one is left').toBe(false);
  expect(after(w, 'key', same, go)).toEqual(['start', false, 1]);
  expect(w.none).toBe(true);
  expect(after(w, 'start', () => ({ menu: true, texts: 9 }), go), 'it has one after all, or its game has just ended').toEqual(['start', false, 1]);
  expect(w.none).toBe(false);
  const ended: PauseWays = Object.assign(new PauseWays(), w, { tried: new Set(Reflect.get(w, 'tried') as Set<string>) } as object);
  after(ended, 'start', same, go);
  expect(ended.none, 'that was the end, and one press tells').toBe(true);
  expect(after(w, 'start', () => ({ menu: true, texts: 9 }), go)).toEqual(['start', true, 0]);
});
it('one press is not enough for that, also where there is only one way', () => {
  const go = (t: number) => t / 100, w = new PauseWays();
  after(w, 'escape', same, go, ['escape']);
  expect(w.none, 'it may have been a bad moment').toBe(false);
  expect(after(w, 'escape', same, go, ['escape']), 'something new').toEqual([null, false, 1]);
  expect(w.none).toBe(true);
  expect(after(w, 'escape', same, go, ['escape']), 'nothing new').toEqual([null, false, 0]);
});
it('what may be a pause does not count as none: it stands still, or Y came twice', () => {
  const w = new PauseWays(), go = (t: number) => t / 100;
  for (let i = 0; i < 4; i++) after(w, 'escape', same, () => 7, ['escape']);
  expect(w.none).toBe(false);
  for (let i = 0; i < 4; i++) { w.pressed(-300, 'escape', { menu: false, texts: 4 }); after(w, 'escape', same, go, ['escape']); }
  expect(w.none).toBe(false);
});
it('Start, and the key right after it as nothing came of it: both were tried', () => {
  const w = new PauseWays(), go = (t: number) => t / 100;
  for (let i = 0; i < 2; i++) { w.pressed(-900, 'start', { menu: false, texts: 4 }); after(w, 'escape', same, go, ['start', 'escape']); }
  expect(w.none).toBe(true);
});
it('Start, and the page lets go of the mouse: its menu may come later, and none is no reason for another way', () => {
  const go = (menuAt: number) => { const w = new PauseWays(); let news = 0; w.pressed(0, 'start', { menu: false, texts: 4, caught: true }); for (let t = 50; t < 5000; t += 50) if (w.poll(t, { menu: t > menuAt, texts: 4, caught: false }, [t, 0, 0], () => ['start', 'escape'])) news++; return [w.way, w.sure, w.none, news]; };
  expect(go(700)).toEqual(['start', true, false, 1]);
  expect(go(Infinity)).toEqual([null, false, false, 0]);
});
it('what a game says for a moment is no answer to Y', () => {
  const w = new PauseWays(), says = (t: number) => ({ menu: false, texts: t < 1500 ? 9 : 1 });
  for (let i = 0; i < 2; i++) after(w, 'escape', says, (t) => t / 100, ['escape']);
  expect(w.none).toBe(true);
});

/** Y at `from`, watched for `ms`; `at`: where the camera is. */
const press = (w: PauseWays, by: 'escape' | 'key', from: number, at: (t: number) => number, ms = 5000) => { w.pressed(from, by, { menu: false, texts: 4 }); for (let t = from; t < from + ms; t += 50) w.poll(t, same(), [at(t), 0, 0], () => ['key', 'escape']); };
it('a pause without a menu whose camera glides to its rest: every Y stops the game or starts it again', () => {
  const w = new PauseWays(), glides = (from: number) => (t: number) => 1 - Math.exp((from - t) / 300), flies = (t: number) => t / 100;
  for (let i = 0; i < 4; i++) {
    press(w, 'key', i * 10_000, glides(i * 10_000));
    expect(w.way, `pause ${i}`).toBeNull();
    press(w, 'key', i * 10_000 + 5000, flies);
    expect(w.way, `and on ${i}`).toBeNull();
  }
  expect(w.none).toBe(false);
});
it('a pause whose camera the player still moves is left for another way, and found again when that does nothing', () => {
  const w = new PauseWays();
  press(w, 'key', 0, (t) => Math.min(t, 4000) / 100);
  expect(w.way).toBe('escape');
  press(w, 'escape', 5000, () => 40);
  expect(w.way, 'it stood still before and after').toBe('key');
  press(w, 'key', 10_000, (t) => t / 100);
  expect(w.way, 'that has started the game again').toBe('key');
});
