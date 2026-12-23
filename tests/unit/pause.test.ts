import { expect, it } from 'vitest';
import { PauseKey, StartWatch } from '../../src/core/pause';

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
