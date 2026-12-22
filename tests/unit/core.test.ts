import { describe, expect, it, vi } from 'vitest';
import { profiles } from '../../profiles';
import { FrameStats, hints, takeGlError } from '../../src/core/diag';
import { buildGamepad, DEFAULT_BUTTONS, HoldButton, type ButtonMap } from '../../src/core/input';
import { Log } from '../../src/core/log';
import { FrameQueue } from '../../src/core/loop';
import { findProfile, matchesUrl } from '../../src/core/profile';
import { DEFAULT_SETTINGS, loadSettings } from '../../src/core/settings';
import { sitePattern } from '../../src/extension/sites';

const memory = (init: Record<string, string> = {}): Storage => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as Storage;
};
const pad = (pressed: number[], axes = [0, 0, 0, 0]) => ({
  buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: pressed.includes(i), touched: false, value: +pressed.includes(i) })), axes,
}) as unknown as Gamepad;

describe('FrameQueue', () => {
  const setup = () => {
    const native: FrameRequestCallback[] = [];
    const win = { requestAnimationFrame: (cb: FrameRequestCallback) => native.push(cb), cancelAnimationFrame: vi.fn() } as unknown as Window;
    const onError = vi.fn();
    return { native, win, onError, q: new FrameQueue(win, onError) };
  };
  it('leaves the page alone outside VR', () => {
    const { win, native, q } = setup();
    win.requestAnimationFrame(() => {});
    expect(native).toHaveLength(1);
    expect(q.flush(0)).toBe(0);
  });
  it('runs a self-requesting loop once per headset frame, survives errors, honours cancel', () => {
    const { win, q, onError } = setup();
    q.redirect = true;
    let n = 0;
    const loop = () => { n++; win.requestAnimationFrame(loop); };
    win.requestAnimationFrame(loop);
    let id = 0;
    win.requestAnimationFrame(() => { win.cancelAnimationFrame(id); throw new Error('x'); });
    const cancelled = vi.fn();
    id = win.requestAnimationFrame(cancelled);
    q.flush(1); q.flush(2);
    expect(n).toBe(2);
    expect(cancelled).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledOnce();
  });
  it('hands the loop back to the browser after VR', () => {
    const { win, q, native } = setup();
    q.redirect = true;
    const cb = vi.fn();
    win.requestAnimationFrame(cb);
    q.release();
    native[0]!(5);
    expect(cb).toHaveBeenCalledWith(5);
  });
});

describe('input', () => {
  it('maps controllers to a standard gamepad', () => {
    const g = buildGamepad({ left: pad([0], [0, 0, -1, 0.5]), right: pad([4]) }, DEFAULT_BUTTONS, 0);
    expect(g.buttons.flatMap((b, i) => (b.pressed ? [i] : []))).toEqual([0, 6]);
    expect(g.axes).toEqual([-1, 0.5, 0, 0]);
    expect(g.buttons).toHaveLength(17);
  });
  it('has a standard layout by default; Ridgeline pauses with Y', () => {
    const y = (map: ButtonMap) => buildGamepad({ left: pad([5]) }, map, 0).buttons.flatMap((b, i) => (b.pressed ? [i] : []));
    expect(y(DEFAULT_BUTTONS)).toEqual([3]);
    expect(y({ ...DEFAULT_BUTTONS, ...findProfile(profiles, 'https://ridgeline-mtb.vercel.app/')!.buttons })).toEqual([9]);
  });
  it('HoldButton fires once per long press', () => {
    const act = vi.fn();
    const h = new HoldButton('left', 3, 800, act);
    h.poll({ left: pad([3]) }, 0); h.poll({ left: pad([]) }, 500); h.poll({ left: pad([3]) }, 600);
    expect(act).not.toHaveBeenCalled();
    h.poll({ left: pad([3]) }, 1500); h.poll({ left: pad([3]) }, 3000);
    expect(act).toHaveBeenCalledOnce();
  });
});

describe('profiles and settings', () => {
  it('matches URLs literally except for *', () => {
    expect(matchesUrl('https://a.com/*', 'https://a.com/x?y')).toBe(true);
    expect(matchesUrl('https://a.com/*', 'https://axcom/x')).toBe(false);
    expect(findProfile(profiles, 'https://ridgeline-mtb.vercel.app/play')?.id).toBe('ridgeline-mtb');
    expect(findProfile(profiles, 'https://example.com/')).toBeNull();
  });
  it('defaults ← profile ← saved, ignoring junk', () => {
    const s = loadSettings({ up: 1, forward: 2 }, memory({ 'tab2vr.settings': '{"up":3,"antialias":"yes","other":1}' }));
    expect(s).toEqual({ ...DEFAULT_SETTINGS, up: 3, forward: 2 });
    expect(loadSettings({}, memory({ 'tab2vr.settings': '{broken' }))).toEqual(DEFAULT_SETTINGS);
  });
  it('sitePattern', () => {
    expect(sitePattern('https://a.com:8080/x')).toBe('https://a.com:8080/*');
    expect(sitePattern('chrome://extensions')).toBeNull();
    expect(sitePattern(undefined)).toBeNull();
  });
});

describe('diagnostics', () => {
  it('keeps the log of the previous page load', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const storage = memory();
    new Log('k', storage).info('hello', { a: 1 });
    const next = new Log('k', storage);
    expect(next.previous[0]).toContain('hello {"a":1}');
    expect(next.lines).toEqual([]);
  });
  it('tells the speed of the whole session, play and menus apart', () => {
    const f = new FrameStats();
    let t = 1000;
    const run = (n: number, ms: (i: number) => number, js: number) => { for (let i = 0; i < n; i++) { f.begin(t); f.end(t + js); t += ms(i); } };
    run(200, (i) => (i % 4 ? 11.1 : 22.2), 10);
    f.begin(t); f.menu = true; f.end(t + 5); t += 11.1;
    run(300, () => 11.1, 5);
    t += 5000; // the headset was taken off
    run(1, () => 11.1, 5);
    const { play, menu } = f.summary(null) as Record<'play' | 'menu', { fps: number; latePercent: number; frames: number; worstMs: number; jsMs: number }>;
    expect(play).toMatchObject({ frames: 200, fps: 72.1, latePercent: 25, worstMs: 22, jsMs: 10 });
    expect(menu).toMatchObject({ latePercent: 0, worstMs: 11, jsMs: 5 });
    expect(Math.round(menu.fps)).toBe(90);
    expect(new FrameStats().summary(90)).toEqual({ play: null, menu: null });
  });
  it('takes all the errors of WebGL, and tells the oldest', () => {
    const errors = [1282, 1281];
    expect(takeGlError({ getError: () => errors.shift() ?? 0 } as never)).toBe(1282);
    expect(errors).toEqual([]);
    expect(takeGlError({ getError: () => 37442 } as never)).toBe(37442);
  });
  it('recognises the coarse Windows timer', () => {
    expect(hints({ frames: 1000, interval: 15.5, js: 4 }, 120)).toHaveLength(1);
    expect(hints({ frames: 1000, interval: 15.5, js: 14 }, 120)).toEqual([]);
    expect(hints({ frames: 1000, interval: 8.3, js: 4 }, 120)).toEqual([]);
  });
});
