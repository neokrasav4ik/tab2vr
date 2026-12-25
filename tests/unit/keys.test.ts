import { beforeEach, describe, expect, it } from 'vitest';
import { InputGate, type Pads } from '../../src/core/input';
import { describeKey, KeySender } from '../../src/core/keys';

const pad = (pressed: number[], axes = [0, 0, 0, 0]) =>
  ({ buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: pressed.includes(i), touched: false, value: 0 })), axes }) as unknown as Gamepad;

describe('KeySender', () => {
  let sent: string[];
  let gate: InputGate;
  let keys: KeySender;
  beforeEach(() => {
    sent = [];
    gate = new InputGate();
    const body = { dispatchEvent: (e: { type: string; code: string }) => sent.push(e.type.slice(3) + ' ' + e.code) };
    class KeyboardEvent { constructor(readonly type: string, init: object) { Object.assign(this, init); } }
    keys = new KeySender({ document: { activeElement: null, body }, KeyboardEvent } as never, {
      'left-stick-up': 'KeyW', 'left-stick-left': 'KeyA', a: 'Space', 'left-trigger': 'ShiftLeft', 'right-trigger': 'ShiftLeft',
    });
  });
  const poll = (p: Pads) => { gate.update(p); keys.poll(p, gate); return sent.splice(0); };

  it('one keydown while held, one keyup', () => {
    expect(poll({ right: pad([4]) })).toEqual(['down Space']);
    expect(poll({ right: pad([4]) })).toEqual([]);
    expect(keys.holds('Space')).toBe(true);
    expect(poll({ right: pad([]) })).toEqual(['up Space']);
    expect(keys.holds('Space')).toBe(false);
  });
  it('a page that catches the mouse while the button is held hears that it is let go where it went down', () => {
    const heard: unknown[] = [], element = { dispatchEvent: (e: { type: string; clientX: number; clientY: number }) => heard.push([e.type, e.clientX, e.clientY]) };
    class MouseEvent { constructor(readonly type: string, init: object) { Object.assign(this, init); } }
    const doc = { pointerLockElement: null as object | null, body: null, activeElement: null };
    const k = new KeySender({ document: doc, MouseEvent, PointerEvent: MouseEvent } as never, { 'right-trigger': 'Button0' });
    k.under = () => ({ el: element as never, x: 640, y: 360 });
    const held = { right: pad([0]) };
    gate.update(held); k.poll(held, gate);
    doc.pointerLockElement = element;
    gate.update({}); k.poll({}, gate);
    expect(heard).toEqual(['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].map((t) => [t, 640, 360]));
  });
  it('a letter with Shift: Shift is down first and up last, and stays down if it was', () => {
    const seen: string[] = [], body = { dispatchEvent: (e: KeyboardEvent) => seen.push(`${e.type.slice(3)} ${e.key} ${e.shiftKey}`) };
    class KeyboardEvent { type!: string; key!: string; shiftKey!: boolean; constructor(type: string, init: object) { Object.assign(this, init, { type }); } }
    const k = new KeySender({ document: { activeElement: null, body }, KeyboardEvent } as never, { a: 'Shift:KeyT', 'left-trigger': 'ShiftLeft' });
    const step = (p: Pads) => { gate.update(p); k.poll(p, gate); return seen.splice(0); };
    expect(step({ right: pad([4]) })).toEqual(['down Shift true', 'down T true']);
    expect(step({ right: pad([]) })).toEqual(['up T true', 'up Shift false']);
    step({ left: pad([0]), right: pad([]) });
    expect(step({ left: pad([0]), right: pad([4]) })).toEqual(['down T true']);
    expect(step({ left: pad([0]), right: pad([]) })).toEqual(['up T true']);
  });
  it('the wheel, both ways, only for what has the mouse', () => {
    const turned: number[] = [], element = { dispatchEvent: (e: { deltaY: number }) => turned.push(e.deltaY) };
    class WheelEvent { constructor(readonly type: string, init: object) { Object.assign(this, init); } }
    const doc = { pointerLockElement: null as object | null, body: null, activeElement: null };
    const wheel = new KeySender({ document: doc, WheelEvent } as never, { a: 'WheelUp', b: 'Wheel' });
    const press = (i: number) => { for (const p of [{ right: pad([i]) }, {}] as Pads[]) { gate.update(p); wheel.poll(p, gate); } };
    press(4);
    doc.pointerLockElement = element;
    press(4); press(5);
    expect(turned).toEqual([-100, 100]);
  });
  it('a press of the mouse for pages that wait for the pointer', () => {
    const got: string[] = [], element = { dispatchEvent: (e: { type: string; button: number; buttons: number }) => got.push(`${e.type} ${e.button} ${e.buttons}`) };
    class PointerEvent { constructor(readonly type: string, init: object) { Object.assign(this, init); } }
    const k = new KeySender({ document: { pointerLockElement: element, body: null, activeElement: null }, PointerEvent } as never, { a: 'Pointer0' });
    for (const p of [{ right: pad([4]) }, {}] as Pads[]) { gate.update(p); k.poll(p, gate); }
    expect(got).toEqual(['pointerdown 0 1', 'pointerup 0 0']);
  });
  it('sticks: diagonals, and no chatter at the edge', () => {
    expect(poll({ left: pad([], [0, 0, -0.7, -0.7]) })).toEqual(['down KeyW', 'down KeyA']);
    expect(poll({ left: pad([], [0, 0, -0.1, -0.4]) })).toEqual(['up KeyA']);
    expect(poll({ left: pad([], [0, 0, 0, -0.2]) })).toEqual(['up KeyW']);
    expect(poll({ left: pad([], [0, 0, 0, -0.4]) })).toEqual([]);
  });
  it('a wheel: the key is down for as much of the time as the stick is tilted', () => {
    keys.smooth = 'sides';
    const share = (tilt: number) => {
      let down = 0;
      for (let i = 0; i < 720; i++) { const p = { left: pad([], [0, 0, -tilt, 0]) }; gate.update(p); keys.poll(p, gate, i * (1000 / 72)); if (keys.holds('KeyA')) down++; }
      keys.release();
      return down / 720;
    };
    expect(share(0.1)).toBe(0);
    expect(share(0.35)).toBeGreaterThan(0.2);
    expect(share(0.35)).toBeLessThan(0.36);
    expect(share(0.52)).toBeCloseTo(0.5, 1);
    expect(share(1)).toBe(1);
  });
  it('other keys: what is held and means something else now waits until it is let go', () => {
    poll({ left: pad([0], [0, 0, 0, -1]) });
    keys.use({ 'left-stick-up': 'KeyW', 'left-trigger': 'KeyS' });
    expect(sent.splice(0)).toEqual(['up ShiftLeft']);
    expect(poll({ left: pad([0], [0, 0, 0, -1]) })).toEqual([]);
    expect(poll({ left: pad([], [0, 0, 0, -1]) })).toEqual([]);
    expect(poll({ left: pad([0], [0, 0, 0, -1]) })).toEqual(['down KeyS']);
  });
  it('the gas that was a click for a moment: held all along, it goes on, and the click is not made twice', () => {
    Object.assign(keys, { button: (down: boolean, code: string) => sent.push((down ? 'down ' : 'up ') + code) });
    const car = { 'right-trigger': 'Button0+KeyW' }, shooter = { 'right-trigger': 'Button0' }, held = { right: pad([0]) };
    keys.use(car);
    expect(poll(held)).toEqual(['down Button0', 'down KeyW']);
    keys.use(shooter);
    expect(sent.splice(0)).toEqual(['up Button0', 'up KeyW']);
    expect(poll(held)).toEqual([]);
    keys.use(car);
    expect(sent.splice(0)).toEqual(['down KeyW']);
    expect(poll(held)).toEqual([]);
    expect(poll({ right: pad([]) })).toEqual(['up KeyW']);
    expect(poll(held)).toEqual(['down Button0', 'down KeyW']);
    // Let go in between, or pressed for a click: nothing comes back by itself.
    keys.use(shooter); sent.length = 0;
    expect(poll({ right: pad([]) })).toEqual([]);
    expect(poll(held)).toEqual(['down Button0']);
    keys.use(car); sent.length = 0;
    expect(poll(held)).toEqual([]);
  });

  it('two controls may share a key', () => {
    expect(poll({ left: pad([0]) })).toEqual(['down ShiftLeft']);
    expect(poll({ left: pad([0]), right: pad([0]) })).toEqual([]);
    expect(poll({ right: pad([0]) })).toEqual([]);
    expect(poll({})).toEqual(['up ShiftLeft']);
  });
  it('one button: a tap and a hold, keys that take turns', () => {
    const body = { dispatchEvent: (e: { type: string; code: string }) => sent.push(e.type.slice(3) + ' ' + e.code) };
    class KeyboardEvent { constructor(readonly type: string, init: object) { Object.assign(this, init); } }
    keys = new KeySender({ document: { activeElement: null, body }, KeyboardEvent } as never, { 'a-tap': 'KeyE', 'a-hold': 'KeyH', 'right-stick-press-tap': 'Digit5 KeyQ' });
    const at = (now: number, ...pressed: number[]) => { const p = { right: pad(pressed) }; gate.update(p); keys.poll(p, gate, now); return sent.splice(0); };
    expect([at(0, 4), at(200, 4), at(210), at(250), at(300)]).toEqual([[], [], ['down KeyE'], [], ['up KeyE']]);
    for (let t = 900; t < 1400; t += 100) expect(at(t, 4)).toEqual([]);
    expect([at(1400, 4), at(1600, 4), at(1700, 4), at(1800)]).toEqual([['down KeyH'], [], [], ['up KeyH']]);
    expect([at(2000, 3), at(2100), at(2200), at(2300, 3), at(2400), at(2500)]).toEqual([[], ['down Digit5'], ['up Digit5'], [], ['down KeyQ'], ['up KeyQ']]);
    expect([at(2600, 4), at(2700, 4), at(4400), at(4500)], 'the page stood still for a moment: a short press all the same').toEqual([[], [], ['down KeyE'], ['up KeyE']]);
    at(5000, 4);
    gate.all = true;
    expect([at(5100, 4), at(5200)], 'a menu has opened').toEqual([[], []]);
  });
  it('sends nothing while the controllers belong to the screen in VR, and lets go of keys', () => {
    poll({ right: pad([4]) });
    gate.all = true;
    expect(poll({ right: pad([4]) })).toEqual(['up Space']);
    gate.all = false;
    expect(poll({ right: pad([4]) }), 'until the button is released').toEqual([]);
    poll({});
    expect(poll({ right: pad([4]) })).toEqual(['down Space']);
    keys.release();
    expect(sent).toEqual(['up Space']);
  });
});

it('describeKey', () => {
  expect(describeKey('KeyW')).toEqual({ code: 'KeyW', key: 'w', keyCode: 87 });
  expect(describeKey('Digit1')).toEqual({ code: 'Digit1', key: '1', keyCode: 49 });
  expect(describeKey('Space')).toEqual({ code: 'Space', key: ' ', keyCode: 32 });
});
