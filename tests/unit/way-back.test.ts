import { describe, expect, it } from 'vitest';
import { READY } from '../../src/core/start-advice';
import { BACK, justLeft, WayBack } from '../../src/core/way-back';

const page = (left: string | null) => {
  const kept = new Map<string, string>(left ? [['tab2vr.back', left]] : []), heard: Array<(e: object) => void> = [], clock = { now: 0 };
  const win = {
    sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) },
    performance: { now: () => clock.now }, addEventListener: (_: string, f: (e: object) => void) => heard.push(f), removeEventListener: (_: string, f: (e: object) => void) => { heard.splice(heard.indexOf(f), 1); },
  };
  const state = { ready: true, entered: 0 };
  const back = new WayBack(win as never, () => state.ready, () => { state.entered++; }, 'our-panel');
  return { back, kept, state, clock, heard, press: (o = {}) => { for (const f of [...heard]) f({ isTrusted: true, button: 0, target: { localName: 'canvas' }, ...o }); } };
};

describe('the way back into VR', () => {
  it('knows a page that was left just now', () => {
    expect([justLeft('1000', 5000), justLeft('1000', 90_000), justLeft('9000', 5000), justLeft(null, 5), justLeft('x', 5)]).toEqual([true, false, false, false, false]);
  });
  it('is one press on the next page, once', () => {
    const p = page(String(Date.now()));
    expect([p.back.advice(READY), p.back.advice('No 3D scene'), p.kept.size]).toEqual([BACK, 'No 3D scene', 0]);
    p.press(); p.press();
    expect([p.state.entered, p.back.advice(READY), p.heard.length]).toEqual([1, READY, 0]);
  });
  it('waits for the game, and for a press of the player', () => {
    const p = page(String(Date.now()));
    p.state.ready = false; p.press();
    p.state.ready = true; p.press({ isTrusted: false }); p.press({ button: 2 });
    expect(p.state.entered).toBe(0);
    p.press();
    expect(p.state.entered).toBe(1);
  });
  it('leaves our own buttons alone, and does not wait forever', () => {
    const p = page(String(Date.now()));
    p.press({ target: { localName: 'our-panel' } }); p.press();
    expect(p.state.entered).toBe(0);
    const q = page(String(Date.now()));
    q.clock.now = 200_000; q.press();
    expect([q.state.entered, q.back.advice(READY)]).toEqual([0, READY]);
  });
  it('is only for a player who was in VR', () => {
    const p = page(null);
    p.press();
    expect([p.state.entered, p.heard.length]).toEqual([0, 0]);
    p.back.leaves(false);
    expect(p.kept.size).toBe(0);
    p.back.leaves(true);
    expect(p.kept.size).toBe(1);
  });
  it('lives through a page that only leads to the next one, and ends with the press', () => {
    const p = page(String(Date.now()));
    p.back.leaves(false);
    expect(p.kept.size).toBe(1);
    const q = page(String(Date.now()));
    q.press(); q.back.leaves(false);
    expect(q.kept.size).toBe(0);
  });
});
