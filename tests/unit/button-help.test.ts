import { describe, expect, it } from 'vitest';
import { AloftWatch, Climb } from '../../src/core/aloft';
import { choicesOf, PadNames, rowsOf, type State } from '../../src/core/button-labels';
import { layoutOf } from '../../src/core/controls';
import type { Vec } from '../../src/core/flat-screen';
import { CardWatch, Ring } from '../../src/core/hand-cards';
import { VirtualGamepad } from '../../src/core/input';
import { KeyWords } from '../../src/core/key-words';
import { hintsIn, padIn, pairsIn } from '../../src/core/page-source';

const LIST = "x=[['Move','W A S D'],['Sprint','SHIFT'],['Aim / discharge','RMB / LMB'],['Evade','SPACE'],['Recharge','R'],['Interact','E'],['Pulse','Q'],['Seal suit','H'],['Headlamp','F'],['Locate target','TAB'],['Free look','ALT'],['Hide HUD','V'],['Pause','ESC / P']]";
const PAD = 'a={gamepad:{Space:0,evade:1,reloadOrSwap:2,KeyV:3,KeyQ:4,KeyE:5,aim:6,fire:7,ShiftLeft:10,KeyC:11,KeyG:13}}';
const words = () => { const w = new KeyWords(); w.readList(pairsIn(LIST)); return w; };
const state = (s: Partial<State>): State => ({ channel: 'mouse', keys: {}, words: words(), pad: new PadNames(), aims: true, looks: false, aloft: false, drives: false, flies: false, ...s });

describe('flight and names of the buttons', () => {
  it('a hero who goes where he looks, up and down too, flies; on level ground he does not', () => {
    const go = (climbs: boolean) => { const w = new AloftWatch(); let p: Vec = [0, 0, 0]; for (let t = 0; t < 2000; t += 14) { p = [p[0], p[1] + (climbs ? 0.14 * Math.sin(0.4) : 0), p[2] - 0.14 * Math.cos(0.4)]; w.poll(true, p, 0.4, t); } return w; };
    expect(go(false).aloft).toBe(false);
    const w = go(true);
    expect(w.aloft).toBe(true);
    for (let t = 2000; t < 4000; t += 14) w.poll(false, [0, 60, 0], 0, t);
    expect(w.aloft).toBe(false);
  });
  it('the stick takes the view up from wherever the hand points, and gives it back', () => {
    const c = new Climb(); let p = 0;
    for (let t = 0; t < 1000; t += 14) p = c.poll(1, -0.3, t);
    expect(p).toBeCloseTo(1.05, 1);
    for (let t = 1000; t < 2000; t += 14) p = c.poll(0, -0.3, t);
    expect(p).toBe(-0.3);
  });
  it('reads the list of keys and the buttons of a gamepad in the scripts', () => {
    expect(words().words.map((w) => w.code)).toEqual(['ShiftLeft', 'Button2', 'Space', 'KeyR', 'KeyE', 'KeyQ', 'KeyH', 'KeyF', 'Tab', 'KeyV', 'KeyP']);
    expect(padIn(PAD)).toMatchObject({ 0: { code: 'Space' }, 2: { name: 'reload or swap' }, 10: { code: 'ShiftLeft' }, 13: { code: 'KeyG' } });
    expect(padIn('{aaa:0,bbb:1,ccc:2,ddd:3,eee:4,fff:5,ggg:6}')).toEqual({});
  });
  it('a list with the keys first, for a bird', () => {
    const w = new KeyWords();
    w.readList(pairsIn('k=[[`Mouse`,`Look and steer`],[`[W]`,`Flap (hold)`],[`[S]`,`Brake`],[`[A] [D]`,`Bank hard`],[`[Shift] or right mouse`,`Focus`],[`[Space] or left click`,`Tap to dive. Hold, let go to strike`],[`[E]`,`Perch`],[`[Q]`,`Sense`],[`[F]`,`Call`],[`[K]`,`Skills`],[`[V]`,`Camera`],[`[R]`,`Replay`]]'));
    expect([w.way, w.roll]).toEqual(['fly', null]);
    const keys = layoutOf('keys', { flies: true, words: w }), s = state({ channel: 'keys', words: w, keys, flies: true });
    const there = [...Object.values(keys), ...choicesOf(s).map((c) => c.code)];
    for (const code of ['Space', 'KeyE', 'KeyQ', 'KeyF', 'KeyK', 'KeyV', 'ShiftLeft']) expect(there).toContain(code);
    expect(keys['right-trigger']).toBe('Space');
  });
  it('hints that a page writes on a canvas, in the language that the page speaks', () => {
    const text = `{"E   Lancer":"E   Throw","Clic gauche   Frapper     ·     Clic droit   Saisir":"Left click   Strike     ·     Right click   Grab","F   Sortir":"F   Draw staff     ·     R   Cyclone","x":"X   Uppercut     /     Shift   Dodge","a":"Space   Wall jump","b":"Scroll   Zoom"}`;
    const w = new KeyWords(); w.readList(hintsIn(text, true));
    expect(['KeyE', 'KeyF', 'Space', 'Button0'].map((c) => w.labelOf(c))).toEqual(['Throw', 'Draw staff', 'Wall jump', 'Strike']);
    const keys = layoutOf('mouse', { words: w }), s = state({ words: w, keys }), there = [...Object.values(keys), ...choicesOf(s).map((c) => c.code)];
    for (const code of ['KeyE', 'KeyF', 'KeyR', 'Space']) expect(there).toContain(code);
    expect(rowsOf(s).find((r) => r.part === 'trigger' && r.hand === 'right')?.text).toBe('Strike');
    expect(keys['left-trigger']).toBe('Button2');
    expect(rowsOf(s).find((r) => r.part === 'trigger' && r.hand === 'left')?.text).toBe('Grab');
  });
  it('every key of the page is on a button or on the ring', () => {
    const w = words(), keys = layoutOf('mouse', { words: w }), s = state({ words: w, keys });
    const there = [...Object.values(keys), ...choicesOf(s).map((c) => c.code)];
    for (const code of ['ShiftLeft', 'Space', 'KeyR', 'KeyE', 'KeyQ', 'KeyH', 'KeyF', 'Tab']) expect(there).toContain(code);
    expect(rowsOf(s).map((r) => r.text)).toEqual(expect.arrayContaining(['Seal suit', 'Pulse', 'Headlamp', 'Turn']));
  });
  it('up and down are on the right stick, if the page has keys for them', () => {
    const w = new KeyWords(); w.readList([{ keys: 'SPACE', does: 'Ascend' }, { keys: 'C', does: 'Descend' }]);
    expect(layoutOf('mouse', { words: w })).toMatchObject({ 'right-stick-up': 'Space', 'right-stick-down': 'KeyC' });
  });
  it('a gamepad: names from the scripts, its missing buttons on the ring', () => {
    const w = new KeyWords(), pad = new PadNames(); pad.take(padIn(PAD));
    w.readList([{ keys: 'SHIFT', does: 'Fly / hover in air' }, { keys: 'C', does: 'Hover' }, { keys: 'G', does: 'Lock foe' }]);
    const s = state({ channel: 'gamepad', words: w, pad, aloft: true });
    expect(rowsOf(s).find((r) => r.part === 'stick' && r.how === 'press' && r.hand === 'left')?.text).toBe('Fly');
    expect(rowsOf(s).filter((r) => r.now).map((r) => r.how)).toEqual(['↑', '↓']);
    expect(choicesOf(s).find((c) => c.button === 13)?.text).toBe('Lock foe');
  });
  it('the right stick pressed and tilted chooses from the ring', () => {
    const pad = (on: boolean, x: number, y: number) => ({ buttons: [{}, {}, {}, { pressed: on }], axes: [0, 0, x, y] }) as unknown as Gamepad, r = new Ring();
    expect(r.poll(pad(true, 0, 0), 4, 0, false)).toEqual({ took: null });
    expect(r.open).toBe(false);
    r.poll(pad(true, 1, 0), 4, 100, false);
    expect([r.open, r.at]).toEqual([true, 1]);
    expect(r.poll(pad(false, 0, 0), 4, 200, true)).toEqual({ took: 1 });
  });
  it('the pictures come at the start, and when the player looks at a controller', () => {
    const w = new CardWatch(), head = { pos: [0, 1.6, 0] as Vec, dir: [0, 0, -1] as Vec }, low = { left: { origin: [-0.2, 1.1, -0.3] as Vec, dir: [0, 0, -1] as Vec } };
    expect(w.poll(true, head, low, 0)).toBe('front');
    expect(w.poll(true, head, low, 12000)).toBe(null);
    const down = { ...head, dir: [-0.33, -0.8, -0.5] as Vec };
    for (let t = 12000; t < 12600; t += 14) w.poll(true, down, low, t);
    expect(w.poll(true, down, low, 12600)).toBe('hands');
  });
  it('a gamepad that the page has seen stays, with nothing pressed', () => {
    const native = [null], win = { navigator: { getGamepads: () => native }, performance: { now: () => 0 } } as unknown as Window;
    const g = new VirtualGamepad(win, () => ({ inputSources: [] }) as unknown as XRSession);
    g.silent = true;
    expect(win.navigator.getGamepads()[0]).toBe(null);
    g.silent = false; win.navigator.getGamepads(); g.silent = true;
    expect(win.navigator.getGamepads()[0]?.connected).toBe(true);
  });
});
