import { describe, expect, it, vi } from 'vitest';
import { profiles } from '../../profiles';
import { FrameStats, hints, takeGlError } from '../../src/core/diag';
import { buildGamepad, DEFAULT_BUTTONS, HoldButton, VirtualGamepad, type ButtonMap } from '../../src/core/input';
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
  it('what the page puts off while it is told a size comes first, inside the wrapper, and can still be cancelled', () => {
    const { win, q } = setup(), seen: string[] = [];
    let inside = false;
    q.redirect = true;
    const note = (name: string) => () => { seen.push(`${name}${inside ? ' told' : ''}`); };
    const old = win.requestAnimationFrame(note('old'));
    win.requestAnimationFrame(note('page'));
    let dropped = 0;
    q.ahead(() => { win.cancelAnimationFrame(old); win.requestAnimationFrame(note('size')); dropped = win.requestAnimationFrame(note('dropped')); }, (cb) => { inside = true; cb(); inside = false; });
    win.cancelAnimationFrame(dropped);
    expect(q.flush(1)).toBe(2);
    expect(seen).toEqual(['size told', 'page']);
  });
  it('gives a callback another go when the page is not to blame, but not a second loop', () => {
    const { win, q, onError } = setup();
    q.redirect = true;
    onError.mockReturnValue(true);
    let late = 0, early = 0;
    win.requestAnimationFrame(function loop() { if (++late === 1) throw new Error('size'); win.requestAnimationFrame(loop); });
    win.requestAnimationFrame(function loop() { win.requestAnimationFrame(loop); if (++early === 1) throw new Error('size'); });
    for (let i = 0; i < 4; i++) q.flush(i);
    expect([late, early]).toEqual([4, 4]);
  });
  it('a frame never takes the page back in time: not the first one after a long load, and not on the way into VR and out of it', () => {
    const native: FrameRequestCallback[] = [], seen: number[] = [];
    let now = 20_000;
    const win = { performance: { now: () => now }, requestAnimationFrame: (cb: FrameRequestCallback) => native.push(cb), cancelAnimationFrame: vi.fn() } as unknown as Window;
    const q = new FrameQueue(win, vi.fn());
    const at = (time: number, run: (t: number) => void) => { now = Math.max(now, time) + 5; run(time); };
    win.requestAnimationFrame(function loop(t) { seen.push(t); win.requestAnimationFrame(loop); });
    at(5_000, (t) => { native.shift()!(t); }); // it was due while the page was loading
    at(20_016, (t) => { native.shift()!(t); });
    q.redirect = true;
    at(20_032, (t) => { native.shift()!(t); });
    at(20_020, (t) => { q.flush(t); });
    at(20_045, (t) => { q.flush(t); });
    expect(seen).toEqual([20_000, 20_016, 20_032, 20_032, 20_045]);
  });
  it('a frame that began just before the page asked for it keeps its time, and one from the future does not stop the clock', () => {
    const native: FrameRequestCallback[] = [], seen: number[] = [];
    let now = 1000;
    const win = { performance: { now: () => now }, requestAnimationFrame: (cb: FrameRequestCallback) => native.push(cb), cancelAnimationFrame: vi.fn() } as unknown as Window;
    new FrameQueue(win, vi.fn());
    const loop = (t: number) => { seen.push(t); };
    win.requestAnimationFrame(loop);
    native.shift()!(990);
    win.requestAnimationFrame(loop);
    native.shift()!(900_000);
    now = 1032;
    win.requestAnimationFrame(loop);
    native.shift()!(1030);
    expect(seen).toEqual([990, 900_000, 1032]);
  });
  it('a frame that fails while the headset takes over gets another go there, once, and its error is still the page\'s', () => {
    const { win, q, native } = setup();
    let ran = 0;
    const loop = () => { if (++ran < 3) throw new Error('size'); win.requestAnimationFrame(loop); };
    win.requestAnimationFrame(loop);
    q.connecting = true;
    expect(() => { native.shift()!(1); }).toThrow('size');
    expect(native).toHaveLength(1);
    q.connecting = false;
    q.redirect = true;
    expect(() => { native.shift()!(2); }).toThrow('size');
    expect(native).toHaveLength(0);
    expect([q.flush(3), q.flush(4), ran]).toEqual([1, 1, 4]);
  });
  it('a frame that fails outside VR, or after asking for the next one, is not repeated', () => {
    const { win, q, native } = setup();
    win.requestAnimationFrame(() => { throw new Error('own'); });
    expect(() => { native.shift()!(1); }).toThrow('own');
    expect(native).toHaveLength(0);
    q.connecting = true;
    win.requestAnimationFrame(function loop() { win.requestAnimationFrame(loop); throw new Error('own'); });
    expect(() => { native.shift()!(2); }).toThrow('own');
    expect(native).toHaveLength(1);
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
    const hold = (on: boolean, from: number, to: number) => { for (let t = from; t < to; t += 14) h.poll({ left: pad(on ? [3] : []) }, t); };
    hold(true, 0, 500); hold(false, 500, 600); hold(true, 600, 1380);
    expect(act).not.toHaveBeenCalled();
    hold(true, 1380, 3000);
    expect(act).toHaveBeenCalledTimes(1);
  });
  it('a short press while the page hangs is no long one', () => {
    const act = vi.fn(), h = new HoldButton('right', 3, 800, act);
    for (const t of [0, 14, 1500, 1514]) h.poll({ right: pad([3]) }, t);
    h.poll({ right: pad([]) }, 1528);
    expect(act).not.toHaveBeenCalled();
  });

});

describe('profiles and settings', () => {
  it('matches URLs literally except for *', () => {
    expect(matchesUrl('https://a.com/*', 'https://a.com/x?y')).toBe(true);
    expect(matchesUrl('https://a.com/*', 'https://axcom/x')).toBe(false);
    expect(findProfile(profiles, 'https://ridgeline-mtb.vercel.app/play')?.id).toBe('ridgeline-mtb');
    expect(findProfile(profiles, 'https://example.com/')).toBeNull();
  });
  it('a profile that leaves the picture to be found out says nothing about how to draw', () => {
    const drawing = ['eyeFrames', 'eyePipeline', 'frameSteps', 'headCamera', 'depthPrepass', 'shaders', 'film', 'exposureUniform'] as const;
    for (const p of profiles.filter((x) => x.autoPicture)) {
      for (const k of drawing) expect(p[k], `${p.id}: ${k}`).toBeUndefined();
      expect(p.settings?.filmColors, p.id).toBeUndefined();
    }
  });
  it('defaults ← profile ← saved, ignoring junk', () => {
    const s = loadSettings({ up: 1, forward: 2 }, memory({ 'tab2vr.settings': '{"up":3,"antialias":"yes","other":1}' }));
    expect(s).toEqual({ ...DEFAULT_SETTINGS, up: 3, forward: 2 });
    expect(loadSettings({}, memory({ 'tab2vr.settings': '{broken' }))).toEqual(DEFAULT_SETTINGS);
    // The timer and the speed of a game are seen in VR, too, with a profile that says nothing about them.
    expect(loadSettings({ levelHorizon: true }, memory({})).hud).toBe(true);
    expect(loadSettings({}, memory({ 'tab2vr.settings': '{"hud":false}' })).hud, 'as the player has set it').toBe(false);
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
  it('tells how many pictures the page itself has drawn', () => {
    const f = new FrameStats();
    for (let i = 0; i < 721; i++) { f.begin(1000 + (i * 1000) / 72); if (i % 6) f.fresh(); f.end(1000 + (i * 1000) / 72 + 3); }
    expect(f.summary(72).play).toMatchObject({ fps: 72, newFps: 60 });
  });
  it('knows how often the headset asks for a frame, whatever the headset says', () => {
    const period = (hz: number | null, ms: (i: number) => number) => {
      const f = new FrameStats();
      let t = 1000, got: number | null = null;
      for (let i = 0; i < 400; i++) { f.begin(t); f.end(t + 4); t += ms(i); got = f.period(hz); }
      return 1000 / got!;
    };
    const jitter = (ms: number) => (i: number) => ms + [0, 3, -1, -2][i % 4]!;
    for (const said of [null, undefined, 0, 72, 90]) {
      expect(period(said as null, () => 13.88), `72 Hz, says ${said}`).toBeCloseTo(72, 0);
      expect(period(said as null, jitter(13.88)), `72 Hz, uneven, says ${said}`).toBeCloseTo(72, 0);
    }
    expect(period(null, () => 11.11)).toBeCloseTo(90, 0);
    expect(period(null, () => 27.8), 'always late').toBeCloseTo(72, 0);
    expect(period(null, () => 100), 'much too slow').toBeCloseTo(72, 0);
    expect(period(90, () => 22.2), 'every second frame').toBeCloseTo(90, 0);
    expect(period(120, () => 25), 'every third frame').toBeCloseTo(120, 0);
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

describe('a gamepad for pages without a profile', () => {
  const play = (careful: boolean) => {
    let left = pad([]);
    const nav = {} as Navigator, win = { navigator: nav, performance: { now: () => 0 } } as unknown as Window;
    const g = new VirtualGamepad(win, () => ({ inputSources: [{ handedness: 'left', get gamepad() { return left; } }] }) as unknown as XRSession);
    g.careful = careful;
    let t = 0;
    /** What the page sees, frame by frame. */
    const seen = (buttons: number[], ms: number) => {
      const all = new Set<number>();
      left = pad(buttons);
      for (const end = t + ms; t < end; t += 14) { g.gate.update({ left }); g.poll({ left }, t); nav.getGamepads()[0]!.buttons.forEach((b, i) => { if (b.pressed) all.add(i); }); }
      return [...all];
    };
    return { seen, g, wait: (ms: number) => { t += ms; } };
  };
  it('Y is a pause when it is let go, and nothing else', () => {
    const { seen } = play(true);
    expect(seen([5], 200)).toEqual([]);
    expect(seen([], 60)).toEqual([9]);
    seen([], 200);
    expect(seen([], 200), 'once').toEqual([]);
  });
  it('the page stands still while Y is down: a pause all the same', () => {
    const { seen, wait } = play(true);
    seen([5], 100);
    wait(1700);
    seen([5], 14);
    expect(seen([], 60)).toEqual([9]);
  });
  it('held to leave VR, it is nothing at all', () => {
    const { seen } = play(true);
    expect([...seen([5], 1600), ...seen([], 300)]).toEqual([]);
  });
  it('with the left grip it is Y', () => {
    const { seen } = play(true);
    seen([1], 100);
    expect(seen([1, 5], 200)).toEqual([3, 4]);
    expect(seen([1], 300)).toEqual([4]);
  });
  it('not when it was meant for the screen in VR', () => {
    const { seen, g } = play(true);
    g.gate.all = true;
    seen([5], 100);
    g.gate.all = false;
    expect([...seen([5], 100), ...seen([], 300)]).toEqual([]);
  });
  it('pages with a profile get Y as it is', () => expect(play(false).seen([5], 100)).toEqual([3]));
});
