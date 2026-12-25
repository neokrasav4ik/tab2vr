import { describe, expect, it } from 'vitest';
import { Detail } from '../../src/core/detail';

const PERIOD = 1000 / 72;

/**
 * A browser hands frames to the card in time until it is `most` ms behind, and then waits until it has caught up. `full(t)`: ms for a picture
 * as sharp as the eye. `script`: ms of the page.
 */
function queue(full: (t: number) => number, sec: number, { most = 400, script = 4, size = 1.2 } = {}) {
  const d = new Detail(() => {}), rows: { t: number; size: number; took: number }[] = [];
  let told = { ...d.told }, owes = 0;
  for (let i = 0, t = 0; t < sec * 1000; i++) {
    const s = told.scale * size, ms = full(t) * s * s;
    if (i % (d.eager ? 3 : 8) === 0) { (d as { script?: number }).script = script; d.card(ms); }
    owes += ms;
    let took = Math.max(1, Math.ceil(script / PERIOD)) * PERIOD;
    if (owes > most) took = Math.ceil(owes / PERIOD) * PERIOD;
    owes = Math.max(0, owes - took);
    t += took;
    rows.push({ t, size: s, took });
    if (d.frame(s, 1, PERIOD, t)) told = { ...d.told };
  }
  const fps = (from: number, to: number) => { const l = rows.filter((r) => r.t > from * 1000 && r.t <= to * 1000); return (1000 * l.length) / l.reduce((a, r) => a + r.took, 0); };
  const at = (sec2: number) => rows.find((r) => r.t >= sec2 * 1000)!.size, changes = (from: number) => rows.filter((r, i) => i && r.t > from * 1000 && r.size !== rows[i - 1]!.size).length;
  return { fps, at, changes };
}

describe('a card that is behind while most frames begin in time', () => {
  it('gets a smaller picture within seconds, also right after an easy place', () => {
    const { fps, at } = queue((t) => (t < 20_000 ? 5 : 19), 60);
    expect(fps(27, 32)).toBeGreaterThan(71);
    expect(fps(27, 60)).toBeGreaterThan(68);
    expect(at(59)).toBeGreaterThan(0.75);
  });
  it('gets one when it is only a little behind', () => {
    const { fps, at } = queue(() => 14.6, 60, { size: 1, most: 60 });
    expect(fps(10, 60)).toBeGreaterThan(71);
    expect(at(59)).toBeGreaterThan(0.85);
  });
  it('is not asked again and again for the size that was too much', () => {
    expect(queue(() => 17, 240, { size: 1 }).changes(20), "two more tries in four minutes").toBeLessThanOrEqual(5);
  });
  it('gets no larger picture than the ms allow once they have been right', () => {
    const { fps, at } = queue(() => 17.5, 60, { size: 1 });
    expect(fps(8, 60)).toBeGreaterThan(71.5);
    expect(at(59)).toBeGreaterThan(0.8);
  });
  it('gets a sharp picture again where a pixel takes less', () => {
    expect(queue((t) => (t < 30_000 ? 19 : 8), 120).at(119)).toBeGreaterThanOrEqual(1);
  });
  it('keeps its picture when most frames take the card less than a frame, and some are missing for another reason', () => {
    const d = new Detail(() => {}), sizes: number[] = [], ms = [11, 12, 15, 12, 11.5, 12.5, 15, 12];
    let told = { ...d.told }, k = 0;
    for (let i = 0, t = 0; t < 30_000; i++) {
      if (i % (d.eager ? 3 : 8) === 0) { (d as { script?: number }).script = 8; d.card(ms[k++ % ms.length]! * told.scale ** 2); }
      t += i % 14 === 0 ? 2 * PERIOD : PERIOD;
      if (d.frame(told.scale, 1, PERIOD, t)) { told = { ...d.told }; sizes.push(told.scale); }
    }
    expect(sizes.filter((s) => s < 1)).toEqual([]);
  });
  it('gets smaller once, not twice, when frames are late for another reason', () => {
    const d = new Detail(() => {}), sizes: number[] = [];
    let told = { ...d.told };
    for (let i = 0, t = 0; t < 40_000; i++) {
      const s = told.scale, rough = t > 15_000 && t < 24_000, took = rough && i % 5 === 0 ? 2 * PERIOD : PERIOD;
      if (i % (d.eager ? 3 : 8) === 0) { (d as { script?: number }).script = 8; d.card(rough ? 13.4 : 13.4 * s * s); }
      t += took;
      if (d.frame(s, 1, PERIOD, t)) { told = { ...d.told }; sizes.push(told.scale); }
    }
    expect(sizes.filter((s, i) => s < (sizes[i - 1] ?? 1)).length).toBe(1);
  });
  it('keeps its picture when the script is what takes so long', () => {
    expect(queue(() => 12, 60, { size: 1, script: 20 }).at(59)).toBe(1);
  });
});
