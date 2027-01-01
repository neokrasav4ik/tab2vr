import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { LensReaders, Sieve, siteIn } from '../../src/core/lens-readers';

describe('who reads the lens', () => {
  const stack = (...at: string[]) => ['Error', '    at siteNow (http://x/ours.js:1:1)', '    at forReader (http://x/ours.js:2:1)', ...at.map((a) => `    at ${a}`)].join('\n');
  it('is the page, not ourselves', () => {
    expect(siteIn(stack('get elements [as elements] (http://x/ours.js:3:1)', 'hud (http://x/game.js:9:9)', 'frame (http://x/game.js:1:2)'))).toContain('game.js:9:9');
    expect(siteIn(stack('get elements [as elements] (http://x/ours.js:3:1)', 'worldOf (http://x/ours.js:7:7)'))).toBeNull();
    expect(siteIn([])).toBeNull();
  });
  it.each([[['c']], [['a', 'h']], [['e']], [['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']]])('is found among others: %j', (needed) => {
    const sieve = new Sieve('abcdefghi');
    let n = 0;
    while (!sieve.done && n++ < 100) sieve.take(needed.every((s) => sieve.trial.has(s)));
    expect([...sieve.done!].sort()).toEqual(needed);
  });
  it('a look that misses a mark does not add anybody', () => {
    const sieve = new Sieve('abcdefghi');
    let n = 0;
    while (!sieve.done && n++ < 200) sieve.take(n % 4 !== 0 && sieve.trial.has('d'));
    expect([...sieve.done!]).toContain('d');
  });
  it('is nobody, and the lens is as it was', () => {
    const sieve = new Sieve('ab');
    for (let i = 0; i < 20; i++) sieve.take(false);
    expect(sieve.failed).toBe(true);
  });
  it('only the one who places marks gets the lens of the monitor', () => {
    const camera = new PerspectiveCamera(50, 1, 0.1, 100), readers = new LensReaders(camera, globalThis as never, () => {}), real = camera.projectionMatrix.elements[5]!;
    const marks = () => camera.projectionMatrix.elements[5]!, culls = () => camera.projectionMatrix.elements[5]!, frame = () => [marks(), culls()] as const;
    const page = (() => { const loop = () => frame(); return { frame: () => { const all = loop(); return all; } }; })();
    for (let i = 0; i < 60; i++) {
      readers.begin(3);
      const [mark] = page.frame();
      const { trial } = readers.lens;
      readers.end();
      if (trial) readers.judge(mark !== real);
      readers.ask(readers.wanted && i % 2 === 0);
    }
    readers.begin(3);
    const [mark, cull] = page.frame();
    expect(mark).toBeCloseTo(real * 3);
    expect(cull).toBeCloseTo(real);
    readers.dispose();
    expect(Object.getOwnPropertyDescriptor(camera.projectionMatrix, 'elements')!.get).toBeUndefined();
    expect(marks()).toBe(real);
  });
  it('who sets the lens is no reader, and the camera gets what he has set', () => {
    const camera = new PerspectiveCamera(50, 1, 0.1, 100), readers = new LensReaders(camera, globalThis as never, () => {}), real = camera.projectionMatrix.elements[5]!;
    const sets = () => { camera.updateProjectionMatrix(); }, marks = () => camera.projectionMatrix.elements[5]!, frame = () => { sets(); return marks(); };
    let mark = 0;
    const play = (n: number) => { for (let i = 0; i < n; i++) { readers.begin(3); mark = frame(); const { trial } = readers.lens; readers.end(); if (trial) readers.judge(mark !== camera.projectionMatrix.elements[5]); readers.ask(readers.wanted && i % 2 === 0); } };
    play(60);
    expect(mark).toBeCloseTo(real * 3);
    expect(camera.projectionMatrix.elements[5]).toBe(real);
    camera.zoom = 2;
    play(1);
    expect(mark).toBeCloseTo(real * 6);
    expect(camera.projectionMatrix.elements[5]).toBeCloseTo(real * 2);
  });
});
