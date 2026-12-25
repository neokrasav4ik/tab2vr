import { describe, expect, it } from 'vitest';
import { FrameStats } from '../../src/core/diag';
import { Detail, Left, shared, unround, withAreaLimit, withoutLimits } from '../../src/core/detail';

const PERIOD = 1000 / 72;

/** A page that makes `size(scale, free)` of what it is told, on a card that needs `full` ms for a picture as sharp as the eye. */
function play(size: (scale: number, free: boolean) => number, full: number | ((frame: number) => number), frames = 4000, shape: (frame: number) => number = () => 1, clock = false, waits = 250) {
  const notes: string[] = [], d = new Detail((t) => notes.push(t)), sizes: number[] = [];
  let told = { ...d.told }, changes = 0, late = 0;
  let heard = told, at = 0; // the page waits for its window to come to rest
  for (let i = 0, t = 0; i < frames; i++) {
    if (t - at > waits) heard = told;
    const s = size(heard.scale, heard.free), ms = typeof full === 'number' ? full : full(i);
    sizes.push(s);
    const work = 1 + ms * s * s, takes = clock ? Math.max(work, Math.min(work * 3, PERIOD * 0.8)) : work; // `clock`: slows down until it is busy
    if (i % (d.eager ? 3 : 8) === 0) d.card(takes);
    t += PERIOD * Math.max(1, Math.ceil(takes / PERIOD)); // the headset waits for the next turn
    if (takes > PERIOD) late++;
    if (d.frame(s, shape(i), PERIOD, t)) { told = { ...d.told }; changes++; at = t; }
  }
  return { d, notes, sizes, changes, late, last: sizes.at(-1)! };
}
const usual = (k: number) => k;
const limited = (k: number, free: boolean) => (free ? k : Math.min(1920 / 2880, k)) * 0.8;

describe('sharpness', () => {
  it('goes past the limit of a page while the card has time', () => {
    const { last, changes, sizes } = play(limited, 4);
    expect(sizes[0]).toBeCloseTo(0.533, 2);
    expect(last).toBeGreaterThan(1.1);
    expect(changes).toBeLessThan(6);
  });

  it('leaves time for the frame: no change makes it late', () => {
    const { sizes, last } = play(limited, 9);
    expect(Math.max(...sizes.map((s) => 1 + 9 * s * s))).toBeLessThan(PERIOD * 0.88);
    expect(last).toBeGreaterThan(0.8);
  });

  it('gets smaller on a slow card and then stays', () => {
    const { sizes, last, changes } = play(usual, 20);
    expect(last).toBeLessThan(0.8);
    expect(last).toBeGreaterThanOrEqual(0.6);
    expect(changes, 'smaller, and two tries').toBeLessThan(5);
    expect(new Set(sizes.slice(1000)).size, 'one try to do better').toBeLessThanOrEqual(2);
  });

  it('a page that makes its picture larger by itself, while no frame is late, is not told to draw less for it', () => {
    const d = new Detail(() => {}), sizes: number[] = [];
    for (let i = 0, t = 0; i < 1500; i++) {
      const { scale, free } = d.told, s = (free ? scale : Math.min(0.52, scale)) * (i < 50 ? 0.75 : 1); // a limit in pixels, and a share of that
      sizes.push(s);
      if (i % 8 === 0) d.card(13);
      d.frame(s, 1, PERIOD, t += PERIOD);
    }
    expect(sizes[49]).toBeCloseTo(0.39, 5);
    expect(Math.min(...sizes.slice(50))).toBe(0.52);
  });

  it('a page that leaves out every sixth frame, to draw 60 a second, is not late', () => {
    const d = new Detail(() => {}), sizes: number[] = [];
    for (let i = 0, t = 0; i < 4000; i++) {
      const s = 0.39 * d.told.scale;
      t += PERIOD;
      if (i % 6 !== 5) { sizes.push(s); if (i % 8 === 0) d.card(i < 800 ? 6 : 13.4); } // a card with little to do slows down, and seems busy
      d.frame(i % 6 === 5 ? 0 : s, 1, PERIOD, t);
    }
    expect(sizes[600]).toBeGreaterThan(0.6);
    expect(Math.min(...sizes.slice(700))).toBeGreaterThanOrEqual(sizes[600]!);
  });

  /** The card says `ms(size, i)`; the script makes every third frame late from the 1000th on. */
  const lateScript = (ms: (size: number, i: number) => number) => {
    const d = new Detail(() => {}), sizes: number[] = [];
    for (let i = 0, t = 0; i < 4000; i++) {
      const s = d.told.scale;
      if (i % 8 === 0) d.card(ms(s, i));
      t += PERIOD * (i > 1000 && i % 3 === 0 ? 2 : 1);
      d.frame(s, 1, PERIOD, t);
      sizes.push(s);
    }
    return sizes;
  };
  /**
   * Into a place that needs `ms` for a picture as sharp as the eye, from an easy one. The browser starts frames in time until the card has half a second of
   * them in line, and then none until they are done, as Chrome does. `line`: the card really is behind. After how many ms did the picture get smaller?
   */
  const enter = (ms: number, line = true) => {
    const d = new Detail(() => {});
    let t = 0, free = 0, asked: { ms: number; from: number; done: number } | null = null;
    const step = (full: number) => {
      const size = d.told.scale, takes = full * size * size;
      free = Math.max(free, t) + (line ? takes : 1);
      if (asked && t >= asked.done) { d.card(asked.ms, t - asked.from); asked = null; }
      else if (!asked) asked = { ms: takes, from: t, done: free + PERIOD };
      d.script = 5;
      t = free - t > 500 ? free : t + PERIOD;
      return d.frame(size, 1, PERIOD, t);
    };
    for (let i = 0; i < 72 * 6; i++) step(11);
    const start = t, before = d.told.scale;
    while (t - start < 2500) if (step(ms)) return { after: t - start, size: d.told.scale / before };
    return { after: Infinity, size: 1 };
  };

  it('gets smaller at once where frames begin to wait in line for the card, before the headset misses many', () => {
    const { after, size } = enter(18);
    expect(after).toBeLessThan(500);
    expect(size).toBeGreaterThan(0.75);
    expect(size).toBeLessThan(0.86);
  });

  it('does not when the ms are as many and nothing waits', () => { expect(enter(18, false).after).toBe(Infinity); });

  it('keeps its size when the script is late and the card takes no longer than when frames were in time', () => {
    expect(Math.min(...lateScript((s, i) => 13 + 4 * s * s + (i > 1000 ? 1 : 0)))).toBe(1);
  });
  it('gets smaller when frames are late and the card takes longer than when they were in time', () => {
    expect(lateScript((s, i) => (i > 1000 ? 30 : 17) * s * s).at(-1)).toBeLessThan(0.8);
    expect(lateScript((s, i) => (i > 1000 ? 13.5 : 12.5) * s * s).at(-1), 'a card at its limit').toBeLessThan(1);
  });

  it('is not fooled by a strong card that slows its clock down while it has little to do', () => {
    const { last, late } = play(limited, 4, 4000, () => 1, true);
    expect(last).toBeGreaterThan(0.95);
    expect(late).toBe(0);
  });

  /** seconds until the picture is as sharp as the eye */
  const until = (full: number, waits: number) => { const { sizes } = play((k, free) => (free ? k : Math.min(0.45, k)), full, 1500, () => 1, true, waits), i = sizes.findIndex((s) => s > 0.94); return i < 0 ? Infinity : (i * PERIOD) / 1000; };
  it('is as sharp as the eye within moments on a strong card, also when that idles along', () => {
    for (const full of [1.5, 3, 5]) for (const waits of [0, 250]) expect(until(full, waits), `${full} ms, ${waits}`).toBeLessThan(waits ? 4 : 3);
  });
  it('does not blow up everything else for a world that the page makes smaller than the rest', () => {
    const { d, last } = play((k) => k * 0.75, 2);
    expect(last).toBeCloseTo(1, 1);
    expect(d.told.scale).toBeLessThan(1.4);
  });
  it('takes small steps again when a large one was too much', () => {
    // The clock goes up until the picture has 80 % of the pixels along a side, and no further.
    const { last, late } = play((k, free) => (free ? k : Math.min(0.45, k)), 13, 72 * 60, () => 1, true);
    expect(last).toBeGreaterThan(0.75);
    expect(late).toBeLessThan(120);
  });

  it('tries more only once in a while on a card that really is at its limit', () => {
    const { late, changes, last } = play(usual, 11.5, 72 * 120);
    expect(late).toBeLessThan(200);
    expect(changes).toBeLessThan(8);
    expect(last).toBeGreaterThan(0.9);
    const half = play((k) => k * 0.6, 32, 72 * 120); // 60 % of the eye needs 12.5 of 13.9 ms
    expect(half.late).toBeLessThan(200);
    expect(half.last).toBeCloseTo(0.6, 1);
  });

  it('gets sharp again soon after another program has kept the card busy, also when that happens often', () => {
    const busy = (i: number) => i > 1500 && i % 3000 < 700; // about ten seconds, again and again
    const { sizes } = play(usual, (i) => (busy(i) ? 20 : 5), 72 * 300, () => 1, true);
    for (const n of [1, 2, 3, 4, 5]) expect(sizes[n * 3000 - 1], `before the ${n}. time`).toBeGreaterThan(0.95);
  });

  /** Half as sharp by itself. Frames come late for a second right after its first step up, for a reason of the page's own; `asked`: every so many frames the card tells its ms. */
  const hitch = (asked: number, seconds: number) => {
    const d = new Detail(() => {}), sizes: number[] = [];
    for (let i = 0, t = 0, end = 0, was = 0; t < seconds * 1000; i++) {
      const s = d.told.free ? d.told.scale : 0.47;
      if (!end && s > 0.48) end = t + 1000;
      if (i % asked === 0 && (asked < 20 || s < 0.48)) d.card(5.5);
      t += t < end ? PERIOD * 2 : PERIOD;
      d.frame(s, 1, PERIOD, t);
      if (s !== was) sizes.push(was = s);
    }
    return { d, sizes };
  };
  it('does not blame a larger picture for late frames when the card is done with it in time', () => {
    const { sizes } = hitch(4, 10);
    expect(sizes.length).toBeGreaterThan(1);
    expect(sizes, 'never back').toEqual([...sizes].sort((a, b) => a - b));
    expect(sizes.at(-1)!).toBeGreaterThan(0.95);
  });
  it('tries again soon when the ms had promised room, and nothing else is known about the late frames', () => {
    const { sizes, d } = hitch(20, 25);
    expect(sizes[2], 'back first').toBeCloseTo(0.47, 2);
    expect(d.now).toBeGreaterThan(0.48);
  });

  it('waits no longer for having come down in two steps instead of one', () => {
    const { sizes } = play(usual, (i) => (i < 80 ? 21 : i < 200 ? 60 : 3), 72 * 40), low = sizes.findIndex((s) => s < 0.62);
    expect(sizes.filter((s, i) => i < low && s < 0.95).length, 'two steps').toBeGreaterThan(0);
    expect((sizes.findIndex((s, i) => i > low && s > 0.95) - low) / 72, 's').toBeLessThan(18);
  });

  it('gets smaller below the limit of a page too, and sharp again later', () => {
    for (const share of [1, 0.95]) {
      const page = (k: number, free: boolean) => (free ? k : Math.min(0.69, k)) * share, busy = (i: number) => i < 300;
      const { d, sizes, last } = play(page, (i) => (busy(i) ? 60 : 5), 72 * 60);
      expect(Math.min(...sizes.slice(0, 300))).toBeLessThan(0.69 * share - 0.02);
      expect(d.fixed).toBe(false);
      expect(last).toBeGreaterThan(0.95);
    }
  });

  it('does not get smaller because the headset tells a wrong rate, or none', () => {
    for (const said of [null, 90, 72]) for (const [full, sharp] of [[5, true], [60, false]] as const) {
      const f = new FrameStats(), d = new Detail(() => {}), least: number[] = [];
      let size = 1;
      for (let i = 0, t = 1000; i < 72 * 40; i++) {
        const ms = 1 + full * size * size;
        f.begin(t);
        f.end(t + 4);
        if (i % 8 === 0) d.card(ms);
        if (d.frame(size, 1, f.period(said) ?? 0, t)) size = d.told.scale;
        least.push(size);
        t += PERIOD * Math.max(1, Math.ceil(ms / PERIOD)) + [0, 3.5, -1.5, -2][i % 4]!; // 72 Hz, never quite even
      }
      if (sharp) expect(Math.min(...least), `says ${said}`).toBeGreaterThanOrEqual(1);
      else expect(size, `slow, says ${said}`).toBeLessThan(0.75);
    }
  });

  it('does not wait long on a card that is much too slow', () => {
    expect(play(usual, 60, 60).last).toBeLessThan(0.9);
    expect(play(usual, 11, 60).changes).toBe(0);
  });

  it('never gets smaller than the least size, nor than what the page draws by itself', () => {
    expect(play(usual, 200).last).toBeCloseTo(0.6, 2);
    expect(play((k) => k * 0.4, 200).last).toBeCloseTo(0.4, 2);
  });

  it('does not go up and down all the time in a heavy place that comes again and again', () => {
    expect(play(usual, (i) => (i % 2000 < 600 ? 14 : 4), 72 * 600).changes, 'in ten minutes').toBeLessThan(40);
  });

  it('goes past the limits of a page that has made its picture smaller by itself in the middle of the game', () => {
    let calls = 0; // level 1 for about ten seconds, then level 0: a share of the window, and at most so many pixels
    const { last } = play((k, free) => { const low = calls++ > 700, most = Math.sqrt((low ? 0.62e6 : 0.8e6) / (2688 * 2880)); return (free ? k : Math.min(most, k)) * (low ? 0.55 : 0.75); }, 5);
    expect(last).toBeGreaterThan(0.94);
  });

  it('gets sharp again after a page that was late for a while has lowered its limit, and its share, by itself', () => {
    let calls = 0; // shaders are being made: late from the 200th to the 330th frame, and at the 300th the page takes a lower level
    const page = (k: number, free: boolean) => { const low = calls++ > 300, most = low ? 1760 / 2688 : 2200 / 2688; return free ? k * (low ? 0.8 : 1) : Math.min(most, k); };
    const { sizes, changes } = play(page, (i) => (i > 200 && i < 330 ? 25 : 5), 72 * 40);
    expect(sizes[72 * 25]).toBeGreaterThan(0.95);
    expect(changes).toBeLessThan(9);
  });

  it('does not ask again and again for what a page does not do', () => {
    let calls = 0;
    expect(play(() => (calls++ < 700 ? 0.24 : 0.16), 5, 4000).changes).toBeLessThan(10);
  });

  /** 5.2 million pixels at most for all of it, and of these the largest share for the world that has 2.7 million at most. Three steps of ours in a row end up near where it began. */
  const shares = (k: number, free: boolean) => {
    const [w, h] = [2688, 2880].map((n) => Math.floor(n * k)) as [number, number], all = free ? 1 : Math.min(1, Math.sqrt(5.2e6 / (w * h)));
    const [x, y] = [Math.floor(w * all), Math.floor(h * all)], share = [1, 0.86, 0.78, 0.7, 0.62, 0.54].find((s) => x * y * s * s <= 2.7e6) ?? 0.54;
    return (y * share) / 2880;
  };
  it('gets past a page that picks a share of its window by its pixels', () => {
    const { d, sizes, last } = play(shares, 11, 4000, undefined, true);
    expect(sizes[0]).toBeCloseTo(0.574, 2);
    expect(d.fixed).toBe(false);
    expect(last).toBeGreaterThan(0.95);
  });

  it('lets a page alone that always draws the same size', () => {
    const { d, changes, last } = play(() => 0.31, 2);
    expect(d.fixed).toBe(true);
    expect(last).toBe(0.31);
    expect(d.told).toEqual({ scale: 1, free: false });
    expect(changes).toBeLessThanOrEqual(3);
  });
});

describe('a page that takes the size of the window by itself', () => {
  it('is told again', () => { expect(play(usual, 6, 400, (i) => (i === 100 ? 2 : 1)).changes).toBeGreaterThanOrEqual(1); });
  it('at once, and later again if it insists', () => {
    const d = new Detail(() => {}), run = (from: number, to: number, slips: number[]) => {
      let shape = 1, wrong = 0;
      for (let i = from; i < to; i++) {
        if (slips.includes(i)) shape = 2;
        if (shape !== 1) wrong++;
        if (d.frame(1, shape, PERIOD, i * PERIOD)) shape = 1;
      }
      return wrong;
    };
    expect(run(0, 1000, [200, 600, 900]), 'one frame each').toBe(3);
    const wrong = run(1000, 4000, [1200, 1260, 1320, 1380]);
    expect(wrong, 'the fourth within moments has to wait').toBeGreaterThan(300);
    expect(wrong, 'but not for ever').toBeLessThan(900);
  });
  it('but not for ever', () => { expect(play(() => 1, 11, 4000, () => 2).changes, 'nor for its size, which is right').toBe(3); });
  it('and gets as sharp as any other if it keeps a shape of its own', () => {
    expect(play((k) => 0.84 * k, 2, 4000, () => 1.43).last).toBeGreaterThan(1.1);
    expect(play(() => 0.7, 2, 4000, () => 1.9).d.fixed, 'or is left alone').toBe(true);
  });
});

describe('limits of a page', () => {
  const [W, H] = [2688, 2880].map(unround) as [number, number];
  const shares = (f: () => number) => { let n = 0; withoutLimits(Math, [W, H], () => { n = f(); }); return n; };
  it('do not limit its share of the window either', () => {
    expect(shares(() => Math.min(1, 2200 / W))).toBe(1);
    expect(shares(() => Math.min(1, 2, Math.sqrt(2e6 / (W * H))))).toBe(1);
    expect(shares(() => Math.min(2, 1920 / H))).toBe(1);
    expect(shares(() => Math.min(1.5, 0.7))).toBe(0.7);
    for (const shape of [16 / 9, 4 / 3, 1.6, 2]) for (const n of [W / H / shape, H / W / shape, (H / W) * shape, (W / H) * shape]) expect(shares(() => Math.min(1, n))).toBe(Math.min(1, n));
  });
  const inside = (f: () => number) => { let n = 0; withoutLimits(Math, [2688, 2880], () => { n = f(); }); return n; };
  it('are not found in a share that the page keeps at every size, also where that looks like one by chance', () => {
    const own = Math.sqrt(1.17 / 2.1), known = new Map<number, number>(), at = (w: number, h: number) => {
      let n = 0;
      withoutLimits(Math, [w, h], () => { n = Math.min(1, own); }, 1, known);
      return n;
    };
    let alone = 0;
    withoutLimits(Math, [4957, 5099], () => { alone = Math.min(1, own); });
    expect(alone, 'by chance').toBe(1);
    expect(at(3989, 4273)).toBe(own);
    expect(at(4957, 5099)).toBe(own);
    withoutLimits(Math, [4957, 5099], () => { alone = Math.min(1, 1920 / 4957); }, 1, known);
    expect(alone, 'a limit').toBe(1);
  });

  it('do not limit the size it has been told', () => {
    expect(inside(() => Math.min(1920, 2880))).toBe(2880);
    expect(inside(() => Math.min(2688, 1600))).toBe(2688);
  });
  it('still limit everything else', () => {
    expect(inside(() => Math.min(2688, 2880))).toBe(2688);
    expect(inside(() => Math.min(1, 2))).toBe(1);
    expect(inside(() => Math.min(2880, 300))).toBe(300);
    expect(inside(() => Math.min(1920, 5000))).toBe(1920);
    expect(inside(() => Math.min(2880, 1920, 300))).toBe(300);
  });
  const W2 = unround(2688), H2 = unround(2880), root = () => Math.min(1, Math.max(0.5, Math.sqrt(11e5 / (W2 * H2))));
  it('do not hide in a least share either', () => {
    let n = 0;
    withoutLimits(Math, [W2, H2], () => { n = root(); });
    expect(n).toBe(1);
    withoutLimits(Math, [W2, H2], () => { n = root(); }, 0.7);
    expect(n).toBe(0.7);
  });
  it('are noticed without being lifted, and other roots are left alone', () => {
    let n = 0;
    expect(withAreaLimit(Math, W2 * H2, null, () => { n = root(); })).toBe(true);
    expect(n).toBe(0.5);
    for (const x of [0.25, 0.5, 2, 1 / 3, 0.123]) expect(withAreaLimit(Math, W2 * H2, 1, () => { n = Math.sqrt(x); })).toBe(false);
    expect(n).toBe(Math.sqrt(0.123));
  });
  it('of the world only: the rest of the picture stays as large as the eye while that is enough', () => {
    expect(shared(1.2, 0.5)).toEqual({ size: 1.2, share: 1 });
    expect(shared(0.7, 0.5)).toEqual({ size: 1, share: 0.7003 });
    expect(shared(0.4, 0.5)).toEqual({ size: 0.8, share: 0.5 });
  });
  it('are known by leaving the same number of pixels at two sizes, however odd it is', () => {
    const shares = new Map<number, number>(), left = new Left(), most = 7134217.31; // measured by the page: what this card can do
    let scale = 1;
    const page = (w: number, h: number) => () => { scale = Math.min(scale, Math.min(1, Math.sqrt(most / (w * h)))); };
    withAreaLimit(Math, 2688 * 2880, null, page(2688, 2880), left);
    expect(scale).toBeCloseTo(0.96, 3);
    withoutLimits(Math, [2849, 3053], page(2849, 3053), 1, shares, left);
    expect(scale).toBe(1);
    // The same share at two sizes is no limit in pixels.
    const own = () => { scale = Math.min(1, Math.sqrt(0.7123)); };
    withoutLimits(Math, [2849, 3053], own, 1, shares, left);
    withoutLimits(Math, [2689, 2881], own, 1, shares, left);
    expect(scale).toBeCloseTo(0.844, 3);
  });

  it('are lifted for a page that never goes back above what a limit once left it', () => {
    const shares = new Map<number, number>(), left = new Left();
    let scale = 1;
    const page = (w: number, h: number) => () => { scale = Math.min(scale, Math.min(1, Math.sqrt(3.7e6 / (w * h)))); };
    const tell = (w: number, h: number, share: number) => { withoutLimits(Math, [w, h], page(w, h), share, shares, left); return scale; };
    withAreaLimit(Math, 2688 * 2880, null, page(2688, 2880), left);
    const own = scale;
    expect(own).toBeCloseTo(0.691, 3);
    for (const to of [0.8, 0.9, 0.75, 1.1]) { const { share } = shared(to, own); expect(tell(W2, H2, share)).toBe(share); }
    scale = 0.8; // what the page has chosen itself stays
    expect(tell(W2, H2, 0.9003)).toBe(0.8);
    scale = 0.6512;
    expect(tell(W2, H2, 0.9003)).toBe(0.6512);
  });
  it('are back afterwards, also after an error', () => {
    const { min } = Math;
    expect(() => withoutLimits(Math, [2688, 2880], () => { throw new Error('page'); })).toThrow('page');
    expect(Math.min).toBe(min);
  });
});

describe('smooth edges', () => {
  const run = (full: number, smoothCost: number, frames = 4000, fixed = false) => {
    const d = new Detail(() => {});
    d.canSmooth = true;
    let changes = 0, was = false, size = fixed ? 0.7 : 1;
    for (let i = 0, t = 0; i < frames; i++) {
      const ms = full * size * size * (d.smooth ? smoothCost : 1);
      if (i % 8 === 0) d.card(ms);
      if (d.frame(size, 1, PERIOD, t += PERIOD * Math.ceil(ms / PERIOD)) && !fixed) size = d.told.scale;
      if (d.smooth !== was) { was = d.smooth; changes++; }
    }
    return { d, changes, size };
  };
  it('come once there is time for them, before the picture gets larger than the eye', () => { const { d, size } = run(3, 1.3); expect(d.smooth).toBe(true); expect(size).toBeGreaterThan(1.1); });
  it('are tried once although the ms promise nothing: a card that idles along can do more than it seems', () => { expect(run(9, 1.3).d.smooth).toBe(true); });
  it('are tried only once on a card that has nothing to spare', () => { const { d, changes } = run(12, 1.3, 72 * 200); expect(d.smooth).toBe(false); expect(changes).toBe(2); });
  it('go again first if they cost too much, and do not come back at once', () => { const { d, changes, size } = run(6, 2.5, 72 * 25); expect(d.smooth).toBe(false); expect(changes).toBe(2); expect(size).toBeGreaterThanOrEqual(1); });
  /** A heavy place from the 3000th frame to the 6000th: everything takes the card `more` times as long there. */
  const heavy = (more: number) => {
    const d = Object.assign(new Detail(() => {}), { canSmooth: true }), seen: { size: number; smooth: boolean }[] = [];
    for (let i = 0, t = 0; i < 9000; i++) {
      const size = d.told.scale, ms = 3 * size * size * (d.smooth ? 1.3 : 1) * (i > 3000 && i < 6000 ? more : 1);
      if (i % (d.eager ? 3 : 8) === 0) d.card(ms);
      t += PERIOD * Math.max(1, Math.ceil(ms / PERIOD));
      d.frame(size, 1, PERIOD, t);
      seen.push({ size, smooth: d.smooth });
    }
    return seen;
  };
  it('stay in a heavy place, where the picture gets smaller instead', () => {
    const seen = heavy(4);
    expect(seen[2900]).toMatchObject({ smooth: true });
    expect(seen.slice(2900).every((s) => s.smooth)).toBe(true);
    expect(seen[5900]!.size).toBeLessThan(seen[2900]!.size * 0.9);
    expect(seen.at(-1)!.size).toBeGreaterThan(1);
  });
  it('go where even the smallest picture is too much', () => { expect(heavy(20)[5900]).toMatchObject({ smooth: false }); });
  it('come to a page that always draws the same size', () => { expect(run(3, 1.3, 4000, true).d).toMatchObject({ smooth: true, fixed: true }); });
});
