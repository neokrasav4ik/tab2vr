import { describe, expect, it } from 'vitest';
import { QuietSession } from '../../src/core/quiet-session';

/** A page that draws only while three.js says that there is no headset. */
function world(stops: boolean) {
  const xr = { isPresenting: true }, told: string[] = [], seen: boolean[] = [], q = new QuietSession(xr, () => told.push('found'));
  let draws = 0;
  const frame = () => {
    let drawn = false;
    q.page(() => { if (!stops || !xr.isPresenting) q.draw(() => { drawn = true; draws++; seen.push(xr.isPresenting); }); });
    expect(xr.isPresenting).toBe(true);
    q.frame(1, draws);
    return drawn;
  };
  return { xr, told, seen, q, frame };
}

describe('QuietSession', () => {
  it('leaves a page alone that draws', () => {
    const w = world(false);
    for (let i = 0; i < 200; i++) expect(w.frame()).toBe(true);
    expect(w.told).toEqual([]);
  });

  it('hides the headset from a page that stops for it, but not from three.js', () => {
    const w = world(true);
    for (let i = 0; i < 40; i++) w.frame();
    expect(w.frame()).toBe(true);
    expect([w.told, w.seen.every(Boolean)]).toEqual([['found'], true]);
  });

  it('gives up when that was not the reason', () => {
    const xr = { isPresenting: true }, q = new QuietSession(xr, () => {});
    let hidden = 0;
    for (let i = 0; i < 300; i++) { q.page(() => { if (!xr.isPresenting) hidden++; }); q.frame(1, 0); }
    expect(hidden).toBe(90);
  });

  it('does not count frames in which the page has not run', () => {
    const xr = { isPresenting: true }, q = new QuietSession(xr, () => {});
    for (let i = 0; i < 100; i++) q.frame(0, 0);
    q.page(() => expect(xr.isPresenting).toBe(true));
  });
});
