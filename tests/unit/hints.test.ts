import { describe, expect, it } from 'vitest';
import { CAREFUL_NAMES } from '../../src/core/input';
import { Hints, isLikelyKey, makeRoom } from '../../src/core/hints';
import { renameKeyCaps } from '../../src/core/key-caps';
import { applyEdits, joinSticks, type TextItem } from '../../src/core/page-ui';
import { matchesUrl } from '../../src/core/profile';
import { profiles } from '../../profiles';

const of = (id: string) => new Hints(profiles.find((p) => p.id === id));
const says = (h: Hints, text: string) => applyEdits(text, h.edits(text));

describe('hints of keyboard games name the buttons of the controllers', () => {
  const night = of('survive-the-night'), headway = of('dead-headway'), red = of('red-sands'), squadron = of('squadron-x');

  it.each([
    ['E', 'A'], ['LMB', 'Right trigger'], ['RMB', 'Left trigger'], ['Space', 'Right stick ↑'], ['Left Ctrl', 'Right stick ↓'], ['Left Shift', 'Left grip'],
    ['F', 'X'], ['M', 'Hold X'], ['H', 'Hold B'], ['Esc', 'Press left stick'], ['Mouse wheel', 'B'], ['WASD', 'Left stick'],
    ['B', 'B key'], ['G', null], ['1', null], ['Tab', null], ['Medkit', null], ['', null],
  ])('a key: %s → %s', (key, name) => { expect(night.cap(key)).toBe(name); });

  it.each([
    ['Hold [E] at the bus.', 'Hold [A] at the bus.'], ['Survivors vault it [Space]; zombies must break it.', 'Survivors vault it [Right stick ↑]; zombies must break it.'],
    ['[W][A][S][D] to move, [Left Shift] to run', '[Left stick] to move, [Left grip] to run'],
    ['Press E to search', 'Press A to search'], ['Press H to heal', 'Hold B to heal'], ['Press Esc', 'Press left stick'], ['+2 more [5]', '+2 more [5]'],
    ['Hold on, press the attack. A to B, plan C: 40%', 'Hold on, press the attack. A to B, plan C: 40%'], ['Hold the line, space is limited', 'Hold the line, space is limited'],
  ])('%s', (a, b) => { expect(says(night, a)).toBe(b); });

  it('sentences', () => {
    expect(says(headway, 'Space to climb back onto the platform.')).toBe('Right stick ↑ to climb back onto the platform.');
    expect(says(headway, 'F for the flashlight.')).toBe('X for the flashlight.');
    expect(says(headway, 'Computer: WASD or arrow keys to move, mouse to aim, click to shoot, Q or right click to zoom in, R to reload, G for a grenade, 1 and 2 or the wheel to switch'))
      .toBe('Computer: left stick to move, right controller to aim, right trigger to shoot, left trigger to zoom in, right grip to reload, press left stick for a grenade, 1 and 2 or B to switch');
    expect(says(squadron, 'WSAD/QE — fly · Mouse — aim · Shift — boost')).toBe('Left stick/right stick — fly · Mouse — aim · left trigger — boost');
    expect(says(squadron, 'Space — fire · F — torpedo · T — cycle target · R — nearest · X — match speed')).toBe('Right trigger — fire · right grip — torpedo · A — cycle target · R — nearest · X key — match speed');
  });

  it('keys drawn apart', () => {
    expect(['W A S D', 'A D', 'SHIFT', 'CTRL', 'W', 'S E'].map((k) => red.cap(k))).toEqual(['Left stick', 'Left stick', 'Left grip', 'B', 'Left stick ↑', null]);
  });
});

it('four keys in a row are one stick; two of the wrong ones are not', () => {
  const key = (k: string, x: number) => ({ text: 'Left stick ↑', key: k, x, y: 0, w: 60, h: 20, grown: 40 }) as TextItem;
  const hints = of('dead-headway');
  expect(joinSticks(['W', 'A', 'S', 'D'].map((k, i) => key(k, i * 25)), hints)).toMatchObject([{ text: 'Left stick', x: 0, w: 50, grown: -45 }]);
  expect(joinSticks([key('W', 0), key('A', 25)], hints)).toHaveLength(2);
  expect(hints.cap('RMB', false), 'no right click in menus').toBeNull();
});

it('pages played with a gamepad: the names on it, as the profile maps them', () => {
  const trails = of('sundown-trails');
  expect(['RT', 'RB', 'LB', 'Select', 'Start', 'A', 'M', 'Left stick'].map((k) => trails.cap(k))).toEqual(['Right trigger', 'Right grip', null, 'Left grip', 'Press left stick', 'A', null, null]);
  expect(says(new Hints(), 'Press A to pedal. Use LT for the front brake')).toBe('Press A to pedal. Use LT for the front brake');
});

it('Abyssal Infinite: every action in its list of controls has a button', () => {
  const hints = of('abyssal-infinite');
  expect(['WASD', 'Q', 'E', 'Shift', 'LMB', 'RMB', 'Wheel', 'Esc', 'Z', 'M', 'H'].map((k) => hints.cap(k)))
    .toEqual(['Left stick', 'B', 'A', 'Left grip', 'Right trigger', 'Right grip', 'Press right stick', 'Y', 'X', null, null]);
  expect(hints.lists({ matches: (s: string) => s === '#k b' } as never)).toBe(true);
});

it('Bike NYC: names on the gamepad', () => {
  const bike = of('bike-nyc');
  expect(['RT', 'LT', 'RB', 'LB', 'A', 'Start'].map((k) => bike.cap(k))).toEqual(['Right trigger', 'Left trigger', 'Right grip', 'Left grip', 'A', 'Press left stick']);
});

it('Pelagos: its hints name the buttons', () => {
  const hints = of('pelagos');
  expect(['WASD', 'WS', 'AD', 'Space', 'Shift', 'E', 'R', 'T', 'B', 'L', 'G', 'C', 'Z', 'Wheel', 'Esc', 'Click', 'Mouse', 'V', 'M'].map((k) => hints.cap(k))).toEqual([
    'Left stick', 'Left stick', 'Left stick', 'B', 'Left grip', 'A', 'Left trigger', 'Hold left trigger', 'Right grip', 'X', 'Hold right trigger', 'Hold A', 'Hold right stick',
    'Press right stick', 'Y', 'Right trigger', 'Right stick', 'Hold right grip', null]);
});

it('a bold W or 5 is not a key for certain', () => {
  expect(['E', 'Shift', 'WASD', 'W', '5'].map((k) => isLikelyKey(k, 'maybe'))).toEqual([true, true, true, false, false]);
});

describe('makeRoom', () => {
  const item = (x: number, w: number, grown?: number) => ({ x, y: 10, w: w + (grown ?? 0), h: 20, own: false, ...(grown && { grown }) });
  it('moves the rest of the line, and keeps a line in the middle there', () => {
    const line = [item(440, 20, 40), item(470, 90)];
    makeRoom(line, 1000);
    expect(line.map((i) => i.x)).toEqual([420, 490]);
    const left = [item(20, 20, 40), item(50, 90), item(800, 50), { ...item(50, 90), y: 60 }];
    makeRoom(left, 1000);
    expect(left.map((i) => i.x), 'what is far away or on another line stays').toEqual([20, 90, 800, 50]);
  });
  it('squeezes a line of a paragraph', () => {
    const line = [item(100, 100), { ...item(210, 90, 200), edge: 300 }, item(310, 90)];
    makeRoom(line, 1000);
    expect(line.map((i) => i.x)[0]).toBe(100);
    expect(line[2]!.x + line[2]!.w).toBeLessThanOrEqual(401);
  });
  it('a key in a list of controls grows away from what it does', () => {
    const line = [{ ...item(200, 20, 50), listed: true }, item(222, 10), { ...item(240, 20, 30), listed: true }, item(270, 90)];
    makeRoom(line, 1000);
    expect(line.map((i) => i.x)).toEqual([120, 192, 210, 270]);
    const edge = [{ ...item(20, 20, 50), listed: true }, item(45, 90)];
    makeRoom(edge, 1000);
    expect(edge.map((i) => i.x), 'no room to the left').toEqual([0, 75]);
  });
  it('stays inside the page', () => {
    const line = [item(900, 20, 60), item(930, 60)];
    makeRoom(line, 1000);
    expect(line.map((i) => i.x)).toEqual([850, 940]);
  });
});

describe('keys on a canvas', () => {
  const setup = () => {
    const log: string[] = [];
    const note = (n: string) => (...a: unknown[]) => { log.push([n, ...a.map((v) => (typeof v === 'number' ? Math.round(v) : v))].join(' ')); };
    class Context {
      font = '10px serif'; fillStyle = '#fff';
      measureText(s: string) { return { width: s.length * 6 }; }
    }
    const c = Context.prototype as unknown as Record<string, unknown>;
    for (const m of ['fillText', 'strokeText', 'clearRect', 'roundRect', 'arcTo', 'arc', 'fillRect', 'strokeRect']) c[m] = note(m);
    for (const m of ['beginPath', 'moveTo', 'lineTo', 'fill', 'stroke', 'save', 'restore']) c[m] = () => {};
    const ctx = new Context() as unknown as CanvasRenderingContext2D;
    const pending: Array<() => void> = [];
    const red = of('red-sands'), undo = renameKeyCaps({ width: 1000, getContext: () => ctx } as unknown as HTMLCanvasElement, () => red, (f) => pending.push(f));
    const cap = (x: number, w: number, name: string, y = 0) => {
      ctx.beginPath(); ctx.arcTo(x + w, y, x + w, y + 20, 2); ctx.arcTo(x, y + 20, x, y, 2);
      [...name].forEach((s, i) => ctx.fillText(s, x + 3 + i * 6, y + 14));
    };
    return { log, ctx, cap, undo, pending };
  };
  it('a box with a key gets the name of the button, a letter without a box stays', () => {
    const { log, ctx, cap } = setup();
    ctx.fillText('E', 50, 14); // of the compass
    cap(100, 20, 'E');
    ctx.fillText('T', 130, 14);
    expect(log.filter((l) => /^fillText/.test(l))).toEqual(['fillText E 50 14', 'fillText A 110 14', 'fillText T 130 14']);
  });
  it('a longer name gets a wider box, and the rest of the row moves', () => {
    const { log, ctx, cap } = setup();
    cap(100, 30, 'LMB'); // RIGHT TRIGGER: 78 + 12 px
    ctx.fillText('F', 140, 14);
    cap(170, 20, 'R'); // RIGHT GRIP: 60 + 12 px
    ctx.fillText('L', 200, 14);
    ctx.fillText('x', 200, 90);
    expect(log.filter((l) => /^fillText/.test(l))).toEqual(['fillText RIGHT TRIGGER 145 14', 'fillText F 200 14', 'fillText RIGHT GRIP 266 14', 'fillText L 312 14', 'fillText x 200 90']);
    ctx.clearRect(0, 0, 999, 999);
    ctx.fillText('L', 200, 14);
    expect(log.at(-1)).toBe('fillText L 200 14');
  });
  it('a row right above keeps its shape', () => {
    const { log, cap } = setup();
    cap(100, 30, 'LMB', 24);
    log.length = 0;
    cap(150, 20, 'E');
    expect(log.filter((l) => /^arcTo/.test(l))).toEqual(['arcTo 170 0 170 20 2', 'arcTo 150 20 150 0 2']);
  });
  describe('in plain boxes', () => {
    const plain = (scale = 1) => {
      const all = setup(), { ctx } = all;
      Object.assign(ctx, { getTransform: () => ({ a: scale, e: 0 }) });
      const box = (x: number, name: string, y = 0) => { ctx.fillRect(x, y, 20, 20); ctx.strokeRect(x, y, 20, 20); ctx.fillText(name, x + 10, y + 10); };
      const texts = () => all.log.filter((l) => /^fillText/.test(l));
      return { ...all, box, texts };
    };
    it('a key gets the name of the button at once, amounts and grades stay', () => {
      const { box, texts, ctx, pending } = plain();
      box(100, 'E');
      ctx.fillText('OPEN', 130, 10);
      box(200, '3');
      box(300, 'A');
      box(400, 'OK');
      expect(texts()).toEqual(['fillText A 110 10', 'fillText OPEN 130 10', 'fillText 3 210 10', 'fillText A 310 10', 'fillText OK 410 10']);
      expect(pending, 'nothing is held back').toEqual([]);
    });
    it('a longer name on the left moves the rest of the row, plain boxes too, but no background', () => {
      const { box, texts, log, ctx } = plain();
      box(100, 'R'); // RIGHT GRIP: 60 + 12 px, 52 more
      box(130, 'E');
      ctx.fillRect(0, 0, 400, 300);
      expect(texts()).toEqual(['fillText RIGHT GRIP 136 10', 'fillText A 192 10']);
      expect(log.filter((l) => /^strokeRect/.test(l)).at(-1)).toBe('strokeRect 182 0 20 20');
      expect(log.at(-1)).toBe('fillRect 0 0 400 300');
    });
    it('at the right edge it grows to the left, unless something stands there', () => {
      const { box, texts, ctx } = plain(2); // 1000 px wide, 500 of its own
      box(400, 'R');
      ctx.fillText('24', 450, 10);
      expect(texts()).toEqual(['fillText RIGHT GRIP 384 10', 'fillText 24 450 10']);
      ctx.clearRect(0, 0, 500, 500);
      ctx.fillText('AMMO', 370, 10);
      box(400, 'R');
      expect(texts().slice(2)).toEqual(['fillText AMMO 370 10', 'fillText RIGHT GRIP 436 10']);
    });
    it('keys and what they do in columns of one text', () => {
      const { ctx, texts } = plain();
      ctx.fillText('WASD   MOVE      E   USE      Z   NOTHING', 10, 10);
      ctx.fillText('E   USE', 10, 40);
      ctx.fillText('SCORE   12      BEST   40', 10, 70);
      expect(texts()).toEqual(['fillText LEFT STICK   MOVE      A   USE      Z   NOTHING 10 10', 'fillText A   USE 10 40', 'fillText SCORE   12      BEST   40 10 70']);
    });
  });
  it('a line of keys with what they do, and a sentence about them', () => {
    const { ctx, log } = setup(), said = (s: string) => { ctx.fillText(s, 0, 0); return log.at(-1)!.slice(9, -4); };
    expect(['R   Sprint     ·     E   Slow time', 'Disarmed    ·    E   Draw staff', 'LEFT CLICK    ·    Break free', 'E   THROW', 'Group rush    ·    E to dodge'].map(said))
      .toEqual(['Right grip   Sprint     ·     A   Slow time', 'Disarmed    ·    A   Draw staff', 'RIGHT TRIGGER    ·    Break free', 'A   THROW', 'Group rush    ·    A to dodge']);
    expect(['N   NE   E', 'E   40', '3 KOs   /   SCORE', 'WAVE 2   ·   3 IN COMBAT', 'E'].map(said)).toEqual(['N   NE   E', 'E   40', '3 KOs   /   SCORE', 'WAVE 2   ·   3 IN COMBAT', 'E']);
    expect(ctx.measureText('R   Sprint').width, 'the plate behind it is as wide as the names').toBe(6 * 'Right grip   Sprint'.length);
  });
  it('a key in a circle: the name fits in there; a gauge and a grade stay', () => {
    const { ctx, log } = setup(), ring = (name: string, r = 14) => { log.length = 0; ctx.beginPath(); ctx.arc(100, 100, r, 0, 6); ctx.fillText(name, 100, 100); return log.filter((l) => /^fillText/.test(l)); };
    ctx.textAlign = 'center';
    expect(ring('R')).toEqual(['fillText RIGHT 100 96', 'fillText GRIP 100 104']);
    expect(ring('R', 60)).toEqual(['fillText R 100 100']);
    expect(ring('2.3')).toEqual(['fillText 2.3 100 100']);
    expect(ring('A')).toEqual(['fillText A 100 100']);
  });
  it('a page may draw a number: in a circle, in a box and beside them', () => {
    const { ctx, log } = setup(), draw = (at: number) => { log.length = 0; ctx.fillText(12 as unknown as string, at, 100); };
    ctx.textAlign = 'center'; ctx.beginPath(); ctx.arc(100, 100, 14, 0, 6); draw(100);
    expect(log).toContain('fillText 12 100 100');
    ctx.strokeRect(90, 90, 20, 20); draw(100);
    expect(log).toContain('fillText 12 100 100');
    draw(300);
    expect(log).toContain('fillText 12 300 100');
    expect(() => ctx.measureText(12345 as unknown as string)).not.toThrow();
  });
  it('a line that gets longer is squeezed where something stands beside it', () => {
    const { ctx } = setup(), given: Array<[string, number | undefined]> = [];
    const canvas = { width: 500, getContext: () => ctx2 }, ctx2 = Object.assign(Object.create(null), { ...ctx, font: '10px Arial', textAlign: 'right', measureText: (s: string) => ({ width: s.length * 6 }), fillText: (s: string, _x: number, _y: number, max?: number) => { given.push([s, max]); }, beginPath() {}, arc() {}, clearRect() {}, save() {}, restore() {} });
    const pending: Array<() => void> = [];
    renameKeyCaps(canvas as unknown as HTMLCanvasElement, () => new Hints({ keys: { 'right-grip': 'KeyR', a: 'KeyE' } }), (f) => pending.push(f));
    ctx2.fillText('R   SWITCH', 400, 100); // 60 px, 54 more
    expect(given.at(-1)).toEqual(['RIGHT GRIP   SWITCH', undefined]);
    Object.assign(ctx2, { textAlign: 'center' }); ctx2.beginPath(); ctx2.arc(300, 100, 14, 0, 6); ctx2.fillText('R', 300, 100); // up to 314
    Object.assign(ctx2, { textAlign: 'right', font: '10px Arial' }); ctx2.fillText('R   SWITCH', 400, 100);
    expect(given.at(-1)![1]).toBeCloseTo(114 * 0.72, 5);
    ctx2.fillText('R   SWITCH', 425, 100);
    expect(given.at(-1)![1], 'up to it').toBeCloseTo(425 - 314 - 5, 5);
  });
  it('other boxes keep their text, and all of it can be undone', () => {
    const { log, ctx, cap, pending, undo } = setup();
    cap(100, 30, 'OK');
    log.length = 0;
    pending.forEach((f) => f());
    expect(log).toEqual(['fillText O 103 14', 'fillText K 109 14']);
    undo();
    cap(100, 20, 'E');
    expect(log.at(-1)).toBe('fillText E 103 14');
  });
});

it('a game with its own gamepad controls that names only keys: hints name the buttons, and nothing presses those keys a second time', () => {
  const url = 'https://www.londonrush.online/?ref=photo';
  const london = profiles.find((p) => p.match.some((m) => matchesUrl(m, url)))!, hints = new Hints(london);
  expect(london.id).toBe('london-rush');
  expect(['E', 'F', 'Enter', 'Esc', 'M', 'I'].map((k) => hints.cap(k))).toEqual(['A', 'Y', 'A', 'Press left stick', 'Hold left grip', 'Hold X']);
  expect(says(hints, 'Teddy bear — press E / tap to start')).toBe('Teddy bear — press A / tap to start');
  // The game presses these itself when it reads the gamepad; two keys let go at once would pause it.
  for (const key of Object.keys(london.sameKeys!)) expect(Object.values(london.keys!)).not.toContain(key);
});

it('a game that reads gamepads but shows its keys: hints name the buttons, and only what the gamepad lacks is a real key', () => {
  const page = profiles.find((p) => p.id === 'skatepark')!, hints = new Hints(page);
  expect(['Space', 'F', 'E', 'Shift', 'Q', 'T', 'Esc', 'R', 'C', 'H'].map((k) => hints.cap(k)))
    .toEqual(['A', 'X', 'B', 'Right grip', 'Y', 'Left trigger', 'Left grip', 'Hold left grip', 'Press right stick', 'Right trigger']);
  expect([hints.stick(['W', 'S']), hints.stick(['A', 'D'])]).toEqual(['Left stick', 'Left stick']);
  // Steering is as fine as the stick: its keys would turn it into all or nothing.
  expect(Object.values(page.keys!).filter((k) => !k.startsWith('Mouse')).sort()).toEqual(['Escape', 'KeyC', 'KeyH', 'KeyR']);
});

it('a game with keys only, driven by the triggers: hints name them, also the right mouse button, which this game takes as a key', () => {
  const hints = of('planet0-drive');
  expect(['W', 'S', 'Space', 'E', 'C', 'H', 'F', 'G', 'I', 'Esc', 'RMB'].map((k) => hints.cap(k)))
    .toEqual(['Right trigger', 'Left trigger', 'B', 'Right grip', 'Y', 'X', 'Left grip', 'Press right stick', 'Hold X', 'Press left stick', 'A']);
  expect(hints.stick(['A', 'D'])).toBe('Left stick');
});

it('a shooter in Russian: hints name the buttons of the controllers', () => {
  const hints = of('hell-debug');
  expect(['F', 'Shift', 'Space', 'P', 'LMB'].map((k) => hints.cap(k))).toEqual(['Left trigger', 'Left grip', 'A', 'Y', 'Right trigger']);
  expect(hints.edits('F — добить клешнями')).toEqual([{ start: 0, end: 1, text: 'Left trigger' }]);
  expect(hints.stick(['W', 'A', 'S', 'D'])).toBe('Left stick');
});

it('a gamepad where Y is a pause: the names of its buttons are those that press them', () => {
  const h = new Hints({ padNames: CAREFUL_NAMES });
  expect([h.cap('Y'), h.cap('START'), h.cap('A')]).toEqual(['Left grip + Y', 'Y', 'A']);
});

it('keys that go together, and what a browser sends for a button of the mouse', () => {
  const h = new Hints({ keys: { 'right-trigger': 'Button0+KeyW', 'left-trigger': 'Button2', 'y-tap': 'Pause', 'right-grip-hold': 'KeyF' } });
  expect([h.cap('LMB'), h.cap('W'), h.cap('RMB'), h.cap('Esc'), h.cap('F')]).toEqual(['Right trigger', 'Right trigger', 'Left trigger', 'Y', 'Hold right grip']);
});
