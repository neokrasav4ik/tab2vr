import { describe, expect, it } from 'vitest';
import { PadNames, rowsOf, type State } from '../../src/core/button-labels';
import type { Vec } from '../../src/core/controls';
import { FirstSteps, OwnFlight } from '../../src/core/first-steps';
import { KeyWords } from '../../src/core/key-words';

describe('pages where the sticks take the player himself about', () => {
  it('the pictures stay until both sticks have been tried, a touch is not enough', () => {
    const s = new FirstSteps(); let t = 0;
    const run = (ms: number, left: boolean, right: boolean) => { let on = false; for (const end = t + ms; t < end; t += 14) on = s.poll(left, right, t); return on; };
    expect(run(9000, false, false)).toBe(true);
    expect(run(300, true, false)).toBe(true);
    expect(s.untried('left')).toBe(true);
    run(800, true, false);
    expect([s.untried('left'), s.untried('right')]).toEqual([false, true]);
    expect(run(900, false, true)).toBe(false);
  });
  it('who tries nothing is left alone after a while, also when he comes back', () => {
    const s = new FirstSteps();
    for (let t = 0; t < 13000; t += 14) s.poll(false, false, t);
    expect(s.poll(false, false, 90000)).toBe(false);
  });
  it('a camera on a way of its own is waited for, a trembling one is not, and one that never rests is no flight', () => {
    const run = (at: (t: number) => [Vec, Vec], until: number, held = false) => { const f = new OwnFlight(), on: boolean[] = []; for (let t = 0; t < until; t += 14) { const [p, d] = at(t); on.push(f.poll(p, d, held, t)); } return on; };
    const fly = (t: number): [Vec, Vec] => [[0, 23, Math.max(15, 40 - t / 200)], [0, 0, -1]];
    const seen = run(fly, 9000);
    expect(seen[Math.round(2000 / 14)]).toBe(true);
    expect(seen.at(-1), 'it has arrived').toBe(false);
    expect(run(fly, 4000, true), 'the player drags the picture').not.toContain(true);
    expect(run((t) => [[Math.sin(t / 50) * 0.005, 0, 0], [0, 0, -1]], 4000)).not.toContain(true);
    const round = run((t) => [[Math.sin(t / 5000) * 9, 3, Math.cos(t / 5000) * 9], [-Math.sin(t / 5000), 0, -Math.cos(t / 5000)]], 40000);
    expect(round[1000]).toBe(true);
    expect(round.at(-1)).toBe(false);
  });
  it('a film that flies its camera from cut to cut tells him to wait once, and not all the time', () => {
    const f = new OwnFlight(); let told = 0, flew = 0;
    for (let t = 0; t < 72000; t += 14) { const s = t % 6000 < 4500 ? t : t - (t % 6000) + 4500; f.poll([s / 500, 2, 0], [0, 0, -1], false, t); if (f.on) flew += 14; if (f.tells(t)) told += 14; }
    expect(flew, 'the test is about something').toBeGreaterThan(30000);
    expect(told).toBeGreaterThan(3000);
    expect(told).toBeLessThan(6000);
  });
  it('the sticks are lit until then, and the trigger says to wait', () => {
    const state = (more: Partial<State>): State => ({ channel: 'keys', keys: {}, words: new KeyWords(), pad: new PadNames(), aims: false, looks: false, aloft: false, drives: false, flies: false, strolls: true, ...more });
    const lit = (s: State) => rowsOf(s).filter((r) => r.now).map((r) => r.text), all = (s: State) => rowsOf(s).map((r) => r.text);
    expect(lit(state({ untried: { left: true, right: true } }))).toEqual(['Move', 'Turn']);
    expect(lit(state({ untried: { left: false, right: true }, waits: true }))).toEqual(['Turn', 'Wait a moment']);
    expect(all(state({}))).toContain('Pick');
    expect(lit(state({}))).toEqual([]);
  });
});
