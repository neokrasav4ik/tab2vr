import { describe, expect, it } from 'vitest';
import { GameFrame } from '../../src/core/game-frame';

interface Rect { width: number; height: number }
/** A window with the given frames and canvases, all of them visible. */
function world({ frames = [] as (Rect & { vr?: boolean })[], canvases = [] as Rect[], inside = false, allowed = true, size = 720 } = {}) {
  let now = 0, listener: (e: object) => void = () => {};
  const element = (r: Rect) => ({ getBoundingClientRect: () => r, checkVisibility: () => true });
  const policy = (vr = true) => ({ allowsFeature: () => vr });
  const iframes = frames.map((f) => ({ ...element(f), src: 'https://game.test/', contentWindow: {}, featurePolicy: policy(f.vr) }));
  const document = { featurePolicy: policy(allowed), querySelectorAll: (q: string) => (q === 'iframe' ? iframes : canvases.map(element)) };
  const told: unknown[] = [];
  const win = {
    document, innerWidth: size, innerHeight: size, performance: { now: () => now },
    addEventListener: (_: string, l: typeof listener) => { listener = l; },
    parent: null as unknown,
  };
  win.parent = inside ? { postMessage: (m: { tab2vr: string }) => told.push(m.tab2vr) } : win;
  Object.assign(globalThis, { document });
  return {
    win: win as unknown as Window & typeof globalThis, told,
    wait: (ms: number) => { now += ms; },
    answer: (tab2vr: unknown, i = 0) => listener({ source: iframes[i]!.contentWindow, data: { tab2vr } }),
  };
}
const BIG = { width: 960, height: 600 }, AD = { width: 300, height: 600 };

describe('GameFrame', () => {
  it('has nothing to say on a usual page', () => {
    const w = world({ frames: [AD], canvases: [BIG] });
    for (const view of [false, true]) {
      const g = new GameFrame(w.win, () => view);
      g.update();
      expect([g.advice, g.quiet, g.blocked]).toEqual([null, false, false]);
    }
  });

  it('points to the icon when tab2vr has not got into the frame, but not at once', () => {
    const w = world({ frames: [AD, BIG] }), g = new GameFrame(w.win, () => false);
    g.update();
    expect(g.advice).toBe(null);
    w.wait(3500);
    g.update();
    expect(g.advice).toContain('VR in the frame');
  });

  it('leaves the panel to the frame with the game', () => {
    const w = world({ frames: [BIG] }), g = new GameFrame(w.win, () => false);
    w.answer('waiting');
    g.update();
    expect([g.quiet, g.advice]).toEqual([false, expect.stringContaining('start the game first')]);
    w.answer('game');
    g.update();
    expect([g.quiet, g.advice]).toEqual([true, null]);
  });

  it('knows of a game in the frame that is not made with three.js', () => {
    const w = world({ frames: [BIG] }), g = new GameFrame(w.win, () => false);
    w.answer('foreign');
    g.update();
    expect([g.quiet, g.advice]).toEqual([false, expect.stringContaining('not made with three.js')]);
    const inner = world({ inside: true }), f = new GameFrame(inner.win, () => false, () => true);
    f.update();
    expect(inner.told).toEqual(['waiting', 'foreign']);
  });

  it('ignores what other scripts of the page say', () => {
    const w = world({ frames: [BIG] }), g = new GameFrame(w.win, () => false);
    w.wait(1);
    for (const odd of ['toString', 5, null, { a: 1 }]) w.answer(odd);
    g.update();
    w.wait(3500);
    g.update();
    expect(g.advice).toContain('from another site');
  });

  it('in a frame: shows itself only with a game, and tells the page once', () => {
    let view = false;
    const w = world({ inside: true }), g = new GameFrame(w.win, () => view);
    g.update();
    expect(g.quiet).toBe(true);
    view = true;
    g.update();
    g.update();
    expect(g.quiet).toBe(false);
    view = false; // the next level is loading
    g.update();
    expect(g.quiet).toBe(false);
    expect(w.told).toEqual(['waiting', 'game']);
  });

  it('stays out of small frames', () => {
    const g = new GameFrame(world({ inside: true, size: 280 }).win, () => true);
    g.update();
    expect(g.quiet).toBe(true);
  });

  it('says when VR is not allowed', () => {
    const inner = world({ inside: true, allowed: false }), g = new GameFrame(inner.win, () => true);
    g.update();
    expect([g.blocked, g.advice, inner.told]).toEqual([true, expect.stringContaining('its own tab'), ['waiting', 'blocked']]);
    const top = new GameFrame(world({ allowed: false }).win, () => true);
    top.update();
    expect(top.advice).toBe('This site does not allow VR');
  });
});
