import { describe, expect, it } from 'vitest';
import { KeyWords, type Act } from '../../src/core/key-words';
import { ControlChoice, layoutOf, type InputFacts, type Vec } from '../../src/core/controls';

const ahead = (yaw: number): Vec => [-Math.sin(yaw), 0, -Math.cos(yaw)];
function game(saved = {}) {
  const c = new ControlChoice(saved);
  let now = 0;
  const f: InputFacts = { now, locked: false, wanted: false, cares: false, padReads: 0, padSticks: false, menu: false, pos: [0, 1.6, 0], dir: ahead(0), yaw: 0, walks: false, forward: false, side: 0, drives: false, fires: false, ahead: 0, roll: 0 };
  const run = (frames: number, more: Partial<InputFacts> = {}, each?: (i: number) => Partial<InputFacts>) => {
    Object.assign(f, more);
    for (let i = 0; i < frames; i++) c.poll(Object.assign(f, { now: (now += 1000 / 72) }, each?.(i)));
  };
  return { c, run };
}

describe('what a page is played with', () => {
  it('waits before it takes the keyboard, and sends nothing until then', () => {
    const { c, run } = game();
    run(30);
    expect([c.channel, c.keys]).toEqual([null, {}]);
    run(60);
    expect(c.channel).toBe('keys');
    expect(c.keys['right-trigger']).toContain('KeyW');
  });
  it('a key that is only usual gives its button to one that the page names, if no script reads it and nothing else is free', () => {
    const said = (more: Array<[string, string]>, reads?: string[]) => { const w = new KeyWords(); w.readList([['P', 'Duraklat'], ['C', 'Kamera'], ['M', 'Ses'], ['L', 'Liderlik'], ['F', 'Akış'], ...more].map(([keys, does]) => ({ keys: keys!, does: does! }))); if (reads) w.scripted = { reads }; return w; };
    const all = [...'WASDPCMLFEBY'].map((k) => `Key${k}`).concat('Space'), later: Array<[string, string]> = [['B', 'Baş itici'], ['Y', 'Kıyı']];
    const before = layoutOf('keys', { words: said([], all) }), after = layoutOf('keys', { words: said([], all), late: said(later, all) });
    expect(before).toMatchObject({ 'left-grip': 'ShiftLeft', 'x-hold': 'KeyR' });
    expect(after).toEqual({ ...before, 'left-grip': 'KeyB', 'x-hold': 'KeyY' });
    expect(layoutOf('keys', { words: said(later, all) }), 'named from the start').toMatchObject({ 'left-grip': 'KeyB', 'x-hold': 'KeyY', 'right-grip': 'Space' });
    expect(Object.values(layoutOf('keys', { words: said([], [...all, 'ShiftLeft']), late: said(later, [...all, 'ShiftLeft']) })), 'it runs with Shift').toContain('ShiftLeft');
    expect(layoutOf('keys', { words: said([]), late: said(later) }), 'nobody knows what is read').toEqual(before);
  });
  it('who steps straight to the side from a stand, both ways, drives no car: the trigger is only a click there', () => {
    // [how far to the side per frame, how far ahead, turn of the camera per frame]
    const play = (go: number, on: number, turn: number, rolls = 0) => {
      const { c, run } = game();
      run(120);
      let x = 0, z = 0, yaw = 0;
      for (const side of [1, -1, 1, -1]) {
        const coasts = () => ({ pos: [(x += rolls), 9, z] as Vec });
        run(40, {}, coasts);
        run(8, {}, (i) => ({ side: (side * i) / 16, walks: i > 4, ...coasts() })); // the stick on its way
        run(45, { side, walks: true }, () => ({ pos: [(x += go * side), 9, (z -= on)], yaw: (yaw -= turn * side), dir: [-Math.sin(yaw) * 0.5, -0.86, -Math.cos(yaw) * 0.5] }));
        run(8, { walks: false }, (i) => ({ side: (side * (7 - i)) / 16, ...coasts() }));
        run(0, { side: 0 });
      }
      return c.keys;
    };
    expect(play(0.07, 0, 0)).toMatchObject({ 'right-trigger': 'Button0', 'left-stick-up': 'KeyW' });
    expect(play(0.07, 0, 0)['left-trigger']).toBeUndefined();
    expect(play(0.07, 0.1, 0)['right-trigger'], 'changes lanes on its way').toBe('Button0+KeyW');
    expect(play(0.02, 0.1, 0.01)['right-trigger'], 'a car').toBe('Button0+KeyW');
    expect(play(0, 0, 0)['right-trigger'], 'a car that stands').toBe('Button0+KeyW');
    expect(play(0.07, 0, 0, 0.05)['right-trigger'], 'it was on its way already').toBe('Button0+KeyW');
  });
  it('a page that reads a gamepad gets no keys; one that asks now and then does', () => {
    const pad = game(), seldom = game();
    pad.run(120, { padReads: 1 });
    expect([pad.c.channel, pad.c.keys]).toEqual(['gamepad', {}]);
    seldom.run(120, {}, (i) => ({ padReads: i % 30 ? 0 : 1 }));
    expect(seldom.c.channel).toBe('keys');
  });
  it('knows the key that opens a car, also when the page only says what comes of it', () => {
    const { c } = game();
    expect(['KeyE', 'KeyF', 'KeyP'].map((k) => c.uses(k))).toEqual([true, false, false]);
    c.words.readList([{ keys: 'E', does: 'Drive' }, { keys: 'F', does: 'Enter car' }, { keys: 'P', does: 'Pause' }]);
    expect(['KeyE', 'KeyF', 'KeyP'].map((k) => c.uses(k))).toEqual([true, true, false]);
  });
  it('on foot the page has the mouse, in the car it lets go of it: the gamepad is back, but not in a menu', () => {
    const { c, run } = game();
    run(120, { padReads: 1 });
    run(10, { locked: true });
    expect(c.channel).toBe('mouse');
    run(200, { locked: false, menu: true });
    expect(c.channel, 'a pause').toBe('mouse');
    run(30, { menu: false });
    expect(c.channel, 'it may take the mouse again').toBe('mouse');
    run(60);
    expect(c.channel).toBe('gamepad');
    run(10, { locked: true });
    expect(c.channel, 'on foot again').toBe('mouse');
    run(30, { locked: false, used: true });
    expect(c.channel, 'he has just got into the car').toBe('gamepad');
  });
  it('a page that knows the gamepad only in the car: out of it the keys walk, and in it the gamepad is back', () => {
    const { c, run } = game();
    c.words.readList([{ keys: 'W S', does: 'Accel / brake' }, { keys: 'A D', does: 'Steer' }, { keys: 'Space', does: 'Drift' }, { keys: 'F', does: 'Exit car' }]);
    c.learn();
    run(120, { padReads: 1 });
    run(300, { padReads: 0 });
    expect(c.channel, 'nobody pushes the stick').toBe('gamepad');
    run(300, { walks: true, forward: true, ahead: 1, menu: true });
    expect(c.channel, 'a menu').toBe('gamepad');
    run(100, { menu: false });
    expect(c.channel).toBe('keys');
    expect(c.keys['left-stick-up']).toContain('KeyW');
    expect(Object.values(c.keys).flat()).toContain('KeyF');
    run(90, { padReads: 1, walks: false, forward: false, ahead: 0 });
    expect([c.channel, c.keys]).toEqual(['gamepad', {}]);
  });
  it('a page that draws seldom keeps its gamepad', () => {
    const { c, run } = game();
    run(120, { padReads: 1 });
    run(1200, { walks: true, padSticks: true }, (i) => ({ padReads: i % 24 ? 0 : 1, pos: [0, 1.6, -i / 50] }));
    expect(c.channel).toBe('gamepad');
  });
  it('a page that hands on the mouse in a way of its own keeps its gamepad; without one the hand aims', () => {
    const fires = game(), before = game(), none = game();
    fires.run(120, { padReads: 1 });
    fires.run(300, { locked: true, ownLock: true });
    expect([fires.c.channel, fires.c.keys, fires.c.mouse]).toEqual(['gamepad', {}, undefined]);
    before.run(120, { padReads: 1, locked: true, ownLock: true });
    expect(before.c.channel, 'it had the mouse before VR').toBe('gamepad');
    none.run(120, { locked: true, ownLock: true });
    expect(none.c.channel).toBe('mouse');
  });
  it('the mouse is caught: the hand aims, also when the page reads a gamepad, and a pause changes nothing', () => {
    const { c, run } = game();
    run(120, { padReads: 1 });
    run(1, { locked: true });
    expect(c.channel).toBe('mouse');
    expect(c.keys['right-trigger']).toBe('Button0');
    run(200, { locked: false, menu: true });
    expect(c.channel).toBe('mouse');
  });
  it('a board or a car that nobody shoots from keeps its gamepad when the mouse is caught, and its buttons', () => {
    const board = game(), armed = game(), said = [{ keys: 'WASD', does: 'Steer' }, { keys: 'Space', does: 'Ollie' }, { keys: 'C', does: 'Recenter camera' }];
    board.c.words.readList(said);
    armed.c.words.readList([...said, { keys: 'F', does: 'Fire' }]);
    for (const g of [board, armed]) { g.c.learn(); g.run(120, { padReads: 1 }); g.run(10, { locked: true }); }
    expect([board.c.channel, board.c.keys, armed.c.channel]).toEqual(['gamepad', {}, 'mouse']);
  });
  it('a page that shoots where the cursor is gets the hand, also when it reads a gamepad, unless it can be walked in or nobody looks at the cursor', () => {
    const shot = { keys: 'Left click', does: 'Fire' }, sight = { keys: 'Right click', does: 'Aim' };
    const range = game(), walks = game(), catches = game(), plain = game();
    range.c.words.readList([shot, sight]);
    walks.c.words.readList([shot, sight, { keys: 'WASD', does: 'Move' }]);
    catches.c.words.readList([shot, sight]);
    for (const g of [range, walks, catches, plain]) { g.c.learn(); g.run(120, { padReads: 1, cares: g === catches }); }
    expect([range, walks, catches, plain].map((g) => g.c.channel)).toEqual(['keys', 'gamepad', 'gamepad', 'gamepad']);
    expect(range.c.points).toBe(true);
    expect(range.c.keys).toMatchObject({ 'right-trigger': 'Button0', 'left-trigger': 'Button2', 'left-stick-left': 'KeyA' });
    for (let i = 0; i < 5; i++) { catches.run(5, { fires: true }); catches.run(5, { fires: false }); }
    expect(catches.c.points, 'it had its chance to catch the mouse').toBe(true);
    catches.run(60, { fires: true, touch: true, cares: true });
    expect([catches.c.points, catches.c.lends], 'the trigger is held on a computer with a touch screen: the page keeps the cursor').toEqual([true, false]);
    catches.run(5, { fires: false });
    for (let i = 0; i < 400; i++) range.c.cursor.put({ x: 100 + i * 2, y: 300 });
    range.run(200);
    expect([range.c.channel, range.c.points]).toEqual(['gamepad', false]);
  });
  it('a world at a slant: the right hand points at a place in it, also when nobody was seen to look at the cursor', () => {
    const { c, run } = game();
    run(120, { slants: true });
    expect([c.channel, c.points]).toEqual(['keys', true]);
    expect(c.keys).toMatchObject({ 'right-trigger': 'Button0', 'left-trigger': 'Button2' });
    for (let i = 0; i < 400; i++) c.cursor.put({ x: 100 + i * 2, y: 300 });
    run(200, { slants: true });
    expect(c.points).toBe(true);
    expect(c.cursor.point, 'the click goes there, also when the page looks only then').toEqual({ x: 898, y: 300 });
    run(5, { slants: false });
    expect(c.points, 'another world, seen as others are').toBe(false);
  });
  it('a page whose blows are drawn gets them from the right hand, until nobody looks at the cursor', () => {
    const { c, run } = game();
    Object.assign(c.words, { draws: true }); c.learn(); run(120);
    expect([c.channel, c.draws, c.points, c.keys['right-trigger']]).toEqual(['keys', true, true, 'Button0']);
    for (let i = 0; i < 400; i++) c.cursor.put({ x: 100 + i * 2, y: 300 });
    run(10);
    expect([c.draws, c.points]).toEqual([false, false]);
  });
  it('a cue turns to what the right hand points at, until nobody looks at the cursor', () => {
    const cue = game(), other = game();
    for (const g of [cue, other]) { g.c.words.readList([{ keys: 'A/D', does: 'adjusts aim' }]); g.c.words.pulls = g === cue; g.c.learn(); g.run(120); }
    expect([cue.c.channel, cue.c.points, other.c.points]).toEqual(['keys', true, false]);
    for (let i = 0; i < 400; i++) cue.c.cursor.put({ x: 100 + i * 2, y: 300 });
    cue.run(10);
    expect(cue.c.points).toBe(false);
  });
  it('a gamepad that moves nothing gives way to the keys, one that has moved something stays', () => {
    const deaf = game(), fine = game();
    deaf.run(120, { padReads: 1 });
    deaf.run(500, { drives: true });
    expect(deaf.c.channel).toBe('keys');
    fine.run(120, { padReads: 1 });
    fine.run(60, { drives: true }, (i) => ({ pos: [i * 0.1, 1.6, 0] }));
    fine.run(1000);
    expect(fine.c.channel).toBe('gamepad');
  });
  it('a car in a world that moves round it keeps its gamepad: the page reads the sticks, and the cockpit shakes', () => {
    const shakes = (i: number): Partial<InputFacts> => ({ pos: [(i % 2) * 0.002, 1.6, 0] });
    const car = game(), still = game(), blind = game();
    for (const g of [car, still, blind]) g.run(120, { padReads: 1, padSticks: g !== blind });
    car.run(1000, { drives: true }, shakes);
    still.run(500, { drives: true });
    blind.run(500, { drives: true }, shakes);
    expect([car, still, blind].map((g) => g.c.channel)).toEqual(['gamepad', 'keys', 'keys']);
  });
  it('the arrows, if the letters move nothing', () => {
    const { c, run } = game();
    run(100);
    run(120, { walks: true, forward: true });
    expect(c.keys['left-stick-up']).toBe('ArrowUp');
    run(120, {}, (i) => ({ pos: [i * 0.1, 1.6, 0] }));
    run(400);
    expect(c.keys['left-stick-up'], 'later it is only a wall').toBe('ArrowUp');
  });
  it('the page names the keys of a car and nobody gets out of it: the stick is a wheel at once, however late the camera turns', () => {
    const said = [{ keys: 'WASD', does: 'Drive' }, { keys: 'Space', does: 'Handbrake' }, { keys: 'Shift', does: 'Boost' }];
    const car = game(), gets = game(), walks = game();
    car.c.words.readList(said);
    gets.c.words.readList([...said, { keys: 'F', does: 'Enter car' }]);
    walks.c.words.readList([{ keys: 'WASD', does: 'Move' }, { keys: 'Shift', does: 'Sprint' }, { keys: 'C', does: 'Camera' }]);
    for (const g of [car, gets, walks]) g.run(120);
    expect([car, gets, walks].map((g) => g.c.wheel)).toEqual([true, false, false]);
    for (const g of [car, gets, walks]) g.run(200, { walks: true, side: 1 }, (i) => ({ pos: [i * 0.05, 1.6, -i * 0.4] }));
    expect([car, gets, walks].map((g) => g.c.wheel), 'the camera has not turned yet').toEqual([true, false, false]);
  });
  it('a car: the stick to the side turns it while it rolls; who walks steps aside', () => {
    const car = game(), feet = game();
    car.run(100);
    const round = (i: number) => ({ yaw: -i * 0.01, pos: [10 - 10 * Math.cos(i * 0.01), 1.6, -10 * Math.sin(i * 0.01)] as [number, number, number] });
    car.run(260, { walks: true, side: 1 }, round);
    expect(car.c.wheel).toBe(true);
    const half = game();
    half.run(100);
    half.run(260, { walks: true, side: 0.5 }, round);
    expect(half.c.wheel, 'the key is down with half a stick, too').toBe(true);
    feet.run(100);
    feet.run(200, { walks: true, side: 1 }, (i) => ({ pos: [i * 0.05, 1.6, 0] }));
    expect(feet.c.wheel).toBe(false);
  });
  it('a fast car whose camera keeps to the road has not stepped aside: once the view turns, it is a car', () => {
    const { c, run } = game();
    run(100);
    let x = 0, z = 0, yaw = 0;
    const go = (frames: number, side: number, turn: number) => run(frames, { walks: true, side }, () => ({ pos: [(x += 0.05 * side), 1.6, (z -= 0.6)], yaw: (yaw -= turn * side) }));
    go(120, 1, 0); // it slides to the side a little on its way ahead
    go(200, -1, 0.004); go(200, 1, 0.004);
    expect(c.wheel).toBe(true);
  });
  it('who has stepped aside under a view that stood still is in no car when the page turns it after him for a while; when it goes with the stick to both sides, he is', () => {
    const { c, run } = game();
    run(100);
    let x = 0, z = 0, yaw = 0;
    const go = (frames: number, side: number, turn: number) => run(frames, { walks: true, side }, () => ({ pos: [(x += Math.cos(yaw) * 0.015 * side - Math.sin(yaw) * 0.05), 1.6, (z -= Math.cos(yaw) * 0.05 + Math.sin(yaw) * 0.015 * side)], yaw: (yaw -= turn) }));
    go(120, 0.5, 0); // a wall and the camera's own way: hardly aside
    go(300, 1, 0.004);
    expect(c.wheel, 'in the gate').toBe(false);
    go(120, 1, 0);
    go(200, 1, 0.006); go(200, -1, -0.006);
    expect(c.wheel, 'he has got into a car').toBe(true);
    go(150, 1, 0);
    expect(c.wheel, 'and out').toBe(false);
  });
  it('who takes his first step aside in a gate that turns the view is in no car, and neither when it turns with the stick to both sides, with breaks', () => {
    for (const side of [1, -1]) {
      const { c, run } = game();
      run(100);
      let x = 0, z = 0, yaw = 0;
      const go = (frames: number, to: number, turn: number) => run(frames, { walks: true, side: to * side }, () => ({ pos: [(x += Math.cos(yaw) * 0.03 * to * side - Math.sin(yaw) * 0.05), 1.6, (z -= Math.cos(yaw) * 0.05 + Math.sin(yaw) * 0.03 * to * side)], yaw: (yaw -= turn * to * side) }));
      go(190, 0.5, 0.004);
      expect(c.wheel, 'the first one, for three seconds').toBe(false);
      for (let k = 0; k < 3; k++) { go(70, 1, 0.004); go(80, 1, 0); go(70, -1, 0.004); go(80, -1, 0); }
      expect(c.wheel).toBe(false);
    }
  });
  it('what gets faster for seconds and goes on without gas is steered by halves, also when the view never turns; who walks is not', () => {
    const goes = (pace: (v: number, gas: boolean) => number) => {
      const { c, run } = game();
      let v = 0, z = 0, goer = pace;
      const step = (gas: boolean) => () => { v = goer(v, gas); return { pos: [0, 1.6, (z -= v)] as [number, number, number] }; };
      run(100);
      const tries = () => { for (let k = 0; k < 2; k++) { run(350, { walks: true, forward: true, ahead: 1 }, step(true)); run(200, { walks: false, forward: false, ahead: 0 }, step(false)); } };
      tries();
      return Object.assign(c, { gets: (other: typeof pace) => { goer = other; tries(); return c.smooth; } });
    };
    const walks = (v: number, gas: boolean) => v + ((gas ? 0.08 : 0) - v) * 0.15;
    const car = goes((v, gas) => (gas ? v + 0.002 : v * 0.998)), feet = goes(walks), late = goes((v, gas) => v + ((gas ? 0.08 : 0) - v) * 0.016);
    expect([car.smooth, feet.smooth, late.smooth], 'a car, feet, feet with a camera that follows a second late').toEqual(['sides', 'none', 'none']);
    expect(car.wheel, 'the buttons stay where they are').toBe(false);
    expect(car.gets(walks), 'out of the car').toBe('none');
  });
  it('what goes by itself and never stands is steered by halves once its way bends with the stick, long before the view turns; lanes and feet are not', () => {
    // `bend`: turn of the way per frame, `slide`: to the side per frame, i: frames since the push
    const goes = (bend: (i: number, side: number) => number, slide: (i: number, side: number) => number = () => 0, own = 0.25) => {
      const { c, run } = game();
      let x = 0, z = 0, course = 0;
      const step = (side: number) => (i: number) => { course -= bend(i, side); const s = slide(i, side); return { pos: [(x += -Math.sin(course) * own + s), 1.6, (z -= Math.cos(course) * own)] as Vec, yaw: 0, dir: ahead(0) }; };
      run(300, {}, step(0));
      run(110, { side: 0.5, walks: true }, step(0.5)); // a second and a half
      return c;
    };
    const skier = goes((i, side) => (side && i > 25 ? 0.003 : 0)), lanes = goes(() => 0, (i, side) => (side ? 0.15 * Math.sin(Math.min(1, i / 40) * Math.PI) : 0));
    const slides = goes(() => 0, (_, side) => side * 0.2), road = goes(() => 0.002), feet = goes((i, side) => (side ? 0.003 : 0), (_, side) => side * 0.1, 0);
    expect({ skier: skier.smooth, lanes: lanes.smooth, slides: slides.smooth, road: road.smooth, feet: feet.smooth }).toEqual({ skier: 'sides', lanes: 'none', slides: 'none', road: 'none', feet: 'none' });
    expect(skier.wheel, 'the buttons stay where they are').toBe(false);
  });
  it('gas ahead and a brake back are pedals: steered by halves from the first turn, unless somebody walks there or gets out', () => {
    const of = (pairs: Array<[string, Act]>) => {
      const { c, run } = game();
      run(100);
      for (const [code, act] of pairs) c.words.words.push({ code, act });
      c.words.way = 'walk';
      return c.smooth;
    };
    const skis: Array<[string, Act]> = [['ArrowUp', 'gas'], ['ArrowDown', 'brake'], ['Space', 'jump']];
    expect(of(skis)).toBe('sides');
    expect([of([...skis, ['KeyF', 'car']]), of([...skis, ['KeyC', 'crouch']]), of([['KeyT', 'gas'], ['ArrowDown', 'brake']])]).toEqual(['none', 'none', 'none']);
  });
  it('a page that has nothing but a jump has it under the thumb, too; any other key it names keeps A as it was', () => {
    const of = (...pairs: Array<[string, Act]>) => layoutOf('keys', { words: Object.assign(new KeyWords(), { words: pairs.map(([code, act]) => ({ code, act })) }) });
    expect([of(['Space', 'jump']).a, of(['Space', 'jump'])['right-grip']]).toEqual(['Space', 'Space']);
    expect(of(['ArrowUp', 'jump']).a).toBe('ArrowUp');
    expect(of(['Space', 'jump'], ['KeyP', 'pause']).a, 'a pause is no other use').toBe('Space');
    expect([of(['Space', 'jump'], ['KeyE', 'use']).a, of(['Space', 'jump'], ['KeyF', 'fire']).a, of(['Space', 'handbrake']).a, of().a]).not.toContain('Space');
  });
  it('a click in a menu, the gas in play', () => {
    expect(layoutOf('keys', { menu: true })['right-trigger']).toBe('Button0');
    expect(layoutOf('keys', { arrows: true })['right-trigger']).toBe('Button0+ArrowUp');
  });
  it('a page that says how to drive keeps the gas on its trigger when a click has caught the mouse', () => {
    const said = (list: [string, string][]) => { const w = new KeyWords(); w.readList(list.map(([keys, does]) => ({ keys, does }))); return w; };
    const boat: [string, string][] = [['W', 'Throttle ahead'], ['S', 'Throttle astern'], ['A / D', 'Steer to port or starboard'], ['C', 'Camera'], ['R', 'Reset'], ['Mouse', 'Look around']];
    expect(layoutOf('mouse', { words: said(boat) })).toMatchObject({ 'right-trigger': 'Button0+KeyW', 'left-trigger': 'KeyS', b: 'KeyC' });
    expect(layoutOf('mouse', { words: said([...boat, ['Left click', 'Fire']]) })['right-trigger']).toBe('Button0'); // a tank
    expect(layoutOf('mouse', { words: said([['WASD', 'Move'], ['Mouse', 'Look'], ['E', 'Use']]) })['right-trigger']).toBe('Button0');
    expect(layoutOf('mouse', { words: said([['W', 'Drive forward'], ['Tab', 'Map'], ['P', 'Pause']]) })['right-trigger']).toBe('Button0'); // one word about a car is no car yet
  });
  it('without words: what most pages take', () => {
    expect(layoutOf('mouse')).toEqual({
      'left-stick-up': 'KeyW', 'left-stick-down': 'KeyS', 'left-stick-left': 'KeyA', 'left-stick-right': 'KeyD', 'right-trigger': 'Button0', 'left-trigger': 'Button2',
      'left-grip': 'ShiftLeft', 'right-grip': 'KeyR', a: 'KeyE', b: 'KeyC', x: 'Space', 'right-stick-press-tap': 'Wheel', 'y-tap': 'Pause',
    });
    expect(layoutOf('keys')).toMatchObject({ 'right-trigger': 'Button0+KeyW', 'left-trigger': 'KeyS', 'right-grip': 'Space', a: 'KeyE', b: 'KeyC', 'x-hold': 'KeyR' });
    expect(layoutOf('keys')).not.toHaveProperty('x');
  });
});

describe('the person', () => {
  /** The view goes round, because the mouse has turned it. */
  const byMouse = (c: ControlChoice, radius: number) => (i: number): Partial<InputFacts> => { c.sent(-0.02 / c.turn); return turning(radius)(i); };
  const turning = (radius: number) => (i: number): Partial<InputFacts> => {
    const yaw = i * 0.02, d = ahead(yaw);
    return { yaw, dir: d, pos: [-d[0] * radius, 1.6, -d[2] * radius] };
  };
  it('a camera that goes around the hero: the hand aims, and the stick turns the body evenly', () => {
    const { c, run } = game();
    run(120, { locked: true }, byMouse(c, 5));
    expect(c.person).toBe('third');
    expect(c.mouse?.look).toBeUndefined();
    expect(c.mouse?.glide).toBeGreaterThan(0);
  });
  it('from behind a hero a gamepad that the page reads is better than the mouse', () => {
    const { c, run } = game();
    run(60, { locked: true, padReads: 1 });
    expect(c.channel).toBe('mouse');
    run(120, {}, byMouse(c, 5));
    expect(c.channel).toBe('gamepad');
    run(60, { locked: false, menu: true, padReads: 0 });
    expect(c.channel).toBe('gamepad');
  });
  it('a page behind its hero that would catch the mouse gets a click with a shot, and then the hand aims', () => {
    const { c, run } = game();
    run(120, { padReads: 1, cares: true });
    expect([c.channel, c.keys['right-trigger'], c.mouse]).toEqual(['gamepad', 'Button0', undefined]);
    run(120, { padReads: 1, cares: true, locked: true }, byMouse(c, 5));
    expect(c.keys['right-trigger']).toBeUndefined();
    expect(c.mouse?.glide).toBeGreaterThan(0);
  });
  it('a ship is steered by the sticks of the gamepad also where the page has caught the mouse: the view goes with it, not with the hand', () => {
    const ship = game();
    Object.assign(ship.c.words, { way: 'fly', roll: ['KeyA', 'KeyD'] });
    ship.run(120, { padReads: 1, cares: true, locked: true });
    expect([ship.c.flies, ship.c.channel, ship.c.mouse]).toEqual([true, 'gamepad', undefined]);
    // Its pause reads no gamepad and has the mouse free: the buttons stay where they are.
    ship.run(300, { padReads: 0, locked: false, wanted: true, menu: true });
    expect(ship.c.channel, 'paused').toBe('gamepad');
    ship.run(5, { locked: true, menu: false });
    expect(ship.c.channel, 'and goes on').toBe('gamepad');
  });
  it('a plane that the gamepad flies keeps it when our click has caught the mouse; who shoots on foot aims with the hand', () => {
    const play = (words: [string, string][], moved: 'walks' | 'flies' | 'not') => {
      const { c, run } = game();
      c.words.readList(words.map(([keys, does]) => ({ keys, does })));
      run(120, { padReads: 1, padSticks: true, cares: true });
      let z = 0, v = 0;
      if (moved === 'walks') run(72, { walks: true, forward: true, ahead: 1 }, () => ({ pos: [0, 1.6, (z -= 0.05)] }));
      if (moved === 'flies') run(330, { drives: true, fires: true }, () => ({ pos: [0, 1.6, (z -= (v += 0.002))] }));
      run(1, { walks: false, forward: false, ahead: 0, drives: false, fires: false });
      run(30, { locked: true });
      return c.channel;
    };
    const city: [string, string][] = [['F', 'Use'], ['H', 'Horn'], ['N', 'Night'], ['L', 'Lights']], war: [string, string][] = [...city, ['R', 'Reload'], ['Left click', 'Fire']];
    expect(play(city, 'walks')).toBe('gamepad');
    expect(play(war, 'flies'), 'a plane with guns').toBe('gamepad');
    expect(play(war, 'walks')).toBe('mouse');
    expect(play(city, 'not'), 'the gamepad has done nothing yet').toBe('mouse');
    expect(play([], 'walks'), 'nobody knows what there is to do').toBe('mouse');
  });
  it('a page that waits for fingers gets the mouse after a click, unless it asks itself', () => {
    const click = { cares: true, fires: true }, phone = game(), desk = game(), asks = game();
    for (const g of [phone, desk, asks]) { g.run(120, { cares: true }); expect(g.c.channel).toBe('keys'); }
    phone.run(5, { ...click, touch: true });
    expect(phone.c.lends, 'it may still ask').toBe(false);
    phone.run(30, { fires: false });
    expect(phone.c.lends).toBe(true);
    phone.run(60, { locked: true, lent: true });
    phone.run(60, { locked: false, lent: false });
    expect([phone.c.channel, phone.c.lends], 'the player has paused').toEqual(['mouse', false]);
    phone.run(5, { fires: true }); phone.run(30, { fires: false });
    expect(phone.c.lends, 'and goes on').toBe(true);
    desk.run(5, click); desk.run(60, { fires: false });
    expect(desk.c.lends, 'no touch screen').toBe(false);
    asks.run(5, { ...click, touch: true }); asks.run(60, { fires: false, wanted: true, locked: true });
    expect(asks.c.lends).toBe(false);
  });
  it('one that takes no notice of the mouse it was lent goes back to the keys and does not get it again', () => {
    const { c, run } = game();
    run(120, { cares: true, touch: true });
    run(120, { locked: true, lent: true }, () => { c.sent(20); return {}; });
    expect(c.deaf).toBe(true);
    run(5, { locked: false, lent: false });
    expect(c.channel).toBe('keys');
    run(5, { fires: true }); run(60, { fires: false });
    expect(c.lends).toBe(false);
  });
  /** A page behind its hero with a gamepad that has caught the mouse. The hand asks for `to`; `hears`: how much of the mouse the page takes. */
  const caught = (hears: () => boolean, limit = Infinity) => {
    const g = game(), { c } = g;
    let yaw = 0, to = 0, turned = 0;
    const each = (): Partial<InputFacts> => {
      let x = c.nudge;
      if (c.mouse && !c.asks) { x = -(to - yaw) * 0.12 / 0.0022; c.sent(x); }
      if (hears()) yaw = Math.max(-limit, Math.min(limit, yaw - x * 0.0022));
      turned = Math.max(turned, Math.abs(yaw));
      const d = ahead(yaw);
      return { yaw, dir: d, pos: [-d[0] * 5, 1.6, -d[2] * 5] };
    };
    g.run(120, { padReads: 1, cares: true });
    let t = 0;
    g.run(300, { locked: true }, () => { to = Math.sin(t++ / 20); return each(); });
    return { c, play: (frames: number, aim: (i: number) => number) => g.run(frames, {}, (i) => { to = aim(i); return each(); }), get yaw() { return yaw; }, get turned() { return turned; } };
  };
  const swing = (i: number) => Math.sin(i / 20);
  it('a page that has followed the hand and stops for a moment: the hand goes on after it', () => {
    let on = true;
    const p = caught(() => on);
    expect([p.c.channel, !!p.c.mouse]).toEqual(['gamepad', true]);
    on = false; p.play(40, () => 1.5); // a swing while the page hangs
    on = true; p.play(20, () => 1.5);
    expect(!!p.c.mouse, 'half a second').toBe(true);
    on = false; p.play(600, swing);
    expect([p.c.deaf, p.c.mouse], 'a long scene: the stick').toEqual([true, undefined]);
    on = true; p.play(330, swing);
    expect([p.c.deaf, !!p.c.mouse], 'and the hand has it back').toEqual([false, true]);
    p.play(200, () => 0.5);
    expect(p.yaw).toBeCloseTo(0.5, 1);
  });
  it('long frames say nothing: a page that hangs again and again is not asked', () => {
    let on = true;
    const p = caught(() => on);
    let asked = 0;
    on = false; p.play(55, () => { if (p.c.asks) asked++; return 1.5; });
    on = true; p.play(20, () => 1.5);
    expect(asked).toBe(0);
  });
  it('a view that is at its end while the hand points past it has not stopped listening', () => {
    const p = caught(() => true, 1.1);
    let without = 0;
    p.play(3000, () => { if (!p.c.mouse) without++; return 1.6; });
    expect(without).toBe(0);
  });
  it('a page that never takes notice of the mouse beside a gamepad has the stick, also when its car turns', () => {
    const { c, run } = game({ person: 'third' });
    let mouse = 0, yaw = 0, t = 0;
    run(120, { padReads: 1, cares: true });
    run(9000, { locked: true }, () => { t++; if (c.mouse) mouse++; if (c.mouse && !c.asks) c.sent(40); yaw += t > 1000 ? 0.02 * Math.sin(t / 60) : 0; const d = ahead(yaw); return { yaw, dir: d, pos: [-d[0] * 5, 1.6, -d[2] * 5] }; });
    expect(c.deaf).toBe(true);
    expect(mouse, 'two seconds of two minutes').toBeLessThan(150);
  });
  it('one that turns where it stands, also when it was taken for the other before', () => {
    const { c, run } = game({ person: 'third' });
    run(120, { locked: true }, turning(0.1));
    expect(c.person).toBe('first');
  });
  it('a scene with a camera of its own in the middle of a fight changes nothing', () => {
    const { c, run } = game();
    run(120, { locked: true }, turning(0.1));
    run(300, { locked: true }, turning(5));
    expect(c.person).toBe('first');
  });
  it('a page that has changed it for good is followed, once the mouse has turned it for long enough', () => {
    const { c, run } = game();
    run(120, { locked: true }, turning(0.1));
    run(900, { locked: true }, byMouse(c, 5));
    expect(c.person).toBe('third');
  });
  it('walking says nothing about it', () => {
    const { c, run } = game();
    run(200, { locked: true, walks: true }, turning(5));
    expect(c.person).toBe('first');
  });
  it('learns how far the page turns for a pixel', () => {
    const { c, run } = game();
    run(400, { locked: true }, (i) => { c.sent(-4); return { yaw: i * 4 * 0.006 }; });
    expect(c.turn).toBeCloseTo(0.006, 3);
  });
});

describe('keys that the page names', () => {
  const named = (words: Array<[string, Act, boolean?]>, more: Partial<KeyWords> = {}) => Object.assign(new KeyWords(), { words: words.map(([code, act, held]) => ({ code, act, held })), ...more });
  it('go where the player looks for them, the others to what is free', () => {
    const words = named([['Button0', 'fire'], ['KeyQ', 'aim'], ['KeyF', 'light'], ['KeyR', 'reload'], ['ShiftLeft', 'sprint'], ['KeyE', 'use'], ['KeyC', 'crouch'], ['Space', 'jump'], ['KeyG', 'throw'], ['KeyM', 'none']]);
    expect(layoutOf('mouse', { words })).toMatchObject({ 'right-trigger': 'Button0', 'left-trigger': 'KeyQ', 'left-grip': 'ShiftLeft', a: 'KeyE', b: 'KeyC', x: 'Space', 'right-grip-tap': 'KeyR', 'right-grip-hold': 'KeyF', 'left-stick-press-tap': 'KeyG' });
    expect(Object.values(layoutOf('mouse', { words }))).not.toContain('KeyM');
  });
  it('a caught mouse shoots with its left button, unless the page clearly names another key', () => {
    const fire = (words: KeyWords) => layoutOf('mouse', { words })['right-trigger'];
    const unsure = named([['KeyR', 'fire']]);
    unsure.words[0]!.unsure = true;
    expect(fire(unsure)).toBe('Button0');
    expect(fire(named([['Button0', 'use']])), 'a click does something else, too').toBe('Button0');
    expect(fire(named([['KeyF', 'fire']]))).toBe('KeyF');
  });
  it('an arrow with work of its own is on the other stick', () => {
    const words = named([['ArrowUp', 'other'], ['ArrowDown', 'other']], { way: 'fly' });
    expect(layoutOf('keys', { flies: true, words })).toMatchObject({ 'left-stick-up': 'KeyW', 'right-stick-up': 'ArrowUp', 'right-stick-down': 'ArrowDown' });
    expect(Object.values(layoutOf('mouse', { flies: true, words })), 'or on a button').toContain('ArrowUp');
  });

  it('a click and a key strike alike, and no click is sent there: the trigger is that key, not a press of the stick (Arrakeen)', () => {
    const words = Object.assign(named([['ShiftLeft', 'handbrake'], ['Space', 'up'], ['Button0', 'melee'], ['KeyF', 'use'], ['KeyJ', 'melee']], { way: 'fly' }), { either: { Button0: 'KeyJ' } });
    const map = layoutOf('keys', { flies: true, cursor: true, words });
    expect(map['right-trigger']).toBe('KeyJ');
    expect(Object.values(map).filter((c) => c === 'KeyJ')).toHaveLength(1);
  });
  it('what is only usual gives way, what has to be held stays whole', () => {
    const words = named([['Button0', 'fire'], ['KeyR', 'reload'], ['ShiftLeft', 'sprint'], ['KeyE', 'use', true], ['KeyF', 'melee'], ['KeyG', 'throw'], ['KeyV', 'camera'], ['KeyB', 'items']]);
    const map = layoutOf('mouse', { words });
    expect(map).toMatchObject({ a: 'KeyE', b: 'KeyF', x: 'Space' });
    expect(map).not.toHaveProperty('a-hold');
  });
  it('what the page wants held is on a button that can be held, though it is named last', () => {
    const words = named([['Button2', 'aim'], ['KeyR', 'reload'], ['ShiftLeft', 'sprint'], ['Space', 'jump'], ['KeyC', 'crouch'], ['KeyG', 'shield'], ['KeyF', 'light'], ['KeyQ', 'other', true]]);
    expect(layoutOf('mouse', { words })).toMatchObject({ a: 'KeyQ', b: 'KeyC', x: 'Space', 'right-grip-tap': 'KeyR', 'right-grip-hold': 'KeyG', 'left-stick-press-tap': 'KeyF' });
  });
  it('another key than usual, and a usual key that does something else here', () => {
    const map = layoutOf('mouse', { words: named([['KeyF', 'use'], ['KeyE', 'heal'], ['KeyR', 'again']]) });
    expect(map.a).toBe('KeyF');
    expect(Object.values(map)).toContain('KeyE');
    expect(Object.values(map), 'never by accident').not.toContain('KeyR');
  });
  it('a car: gas and brake stay, back on the road takes a long press, starting again is on nothing', () => {
    const map = layoutOf('keys', { wheel: true, words: named([['Space', 'handbrake'], ['KeyV', 'camera'], ['KeyF', 'car'], ['KeyH', 'horn'], ['KeyB', 'respawn'], ['KeyR', 'again'], ['KeyP', 'pause']]) });
    expect(map).toMatchObject({ 'right-trigger': 'Button0+KeyW', 'left-trigger': 'KeyS', 'right-grip': 'Space', a: 'KeyF', b: 'KeyV', 'x-tap': 'KeyH', 'x-hold': 'KeyB', 'y-tap': 'KeyP' });
    expect(Object.values(map)).not.toContain('KeyR');
  });
  it('the arrows, if the page names only them', () => {
    const { c, run } = game();
    Object.assign(c.words, { way: 'drive', arrows: true });
    c.learn();
    run(100);
    expect(c.keys).toMatchObject({ 'left-stick-left': 'ArrowLeft', 'right-trigger': 'Button0+ArrowUp' });
  });
});

describe('what flies', () => {
  const nose = (i: number): Vec => { const p = Math.sin(i / 60) * 0.5, y = i * 0.004; return [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)]; };
  /** Moves where it looks, `on` and on. */
  const flight = () => { let pos: Vec = [0, 100, 0]; return (i: number): Partial<InputFacts> => { const dir = nose(i); pos = [pos[0] + dir[0], pos[1] + dir[1], pos[2] + dir[2]]; return { pos, dir, yaw: i * 0.004 }; }; };

  it('the page says so: its keys on the stick, the hand turns nothing', () => {
    const { c, run } = game();
    c.words.words.push({ code: 'Space', act: 'fire' }, { code: 'KeyF', act: 'missile' }, { code: 'ShiftLeft', act: 'boost' }, { code: 'KeyT', act: 'target' }, { code: 'KeyR', act: 'other' }, { code: 'KeyB', act: 'shield' }, { code: 'KeyC', act: 'camera' }, { code: 'KeyN', act: 'light' }, { code: 'KeyP', act: 'pause' });
    Object.assign(c.words, { way: 'fly', roll: ['KeyQ', 'KeyE'] });
    c.learn();
    run(60, { locked: true });
    expect([c.flies, c.rolls, c.mouse, c.smooth]).toEqual([true, true, undefined, 'both']);
    expect(c.keys).toEqual({
      'left-stick-up': 'KeyW', 'left-stick-down': 'KeyS', 'left-stick-left': 'KeyA', 'left-stick-right': 'KeyD', 'right-stick-left': 'KeyQ', 'right-stick-right': 'KeyE',
      'right-trigger': 'Space', 'left-trigger': 'ShiftLeft', 'right-grip-tap': 'KeyF', a: 'KeyT', b: 'KeyB', x: 'KeyC', 'left-grip': 'KeyN', 'right-grip-hold': 'KeyR', 'y-tap': 'Pause',
    });
  });
  it('it goes on by itself, where the mouse looks: the stick steers then, not the hand', () => {
    const { c, run } = game();
    run(400, { locked: true }, flight());
    expect(c.flies).toBe(true);
    expect(c.mouse).toMatchObject({ flies: true });
    expect(c.keys['right-trigger']).toBe('Button0');
  });
  it('who is carried along looks elsewhere, who stands goes nowhere, who walks asks for it', () => {
    const boat = game(), still = game(), walk = game();
    boat.run(600, { locked: true }, (i) => ({ dir: nose(i), pos: [0, 1.6, -i * 0.2] }));
    still.run(600, { locked: true }, (i) => ({ dir: nose(i) }));
    walk.run(600, { locked: true, walks: true }, flight());
    expect([boat.c.flies, still.c.flies, walk.c.flies]).toEqual([false, false, false]);
  });
  it('a flight on keys: the stick tips the nose, both ways', () => {
    const plane = game();
    const way = (i: number) => (Math.floor(i / 100) % 2 ? -1 : 1);
    const go = (tip: (i: number) => number) => { let p = 0; return (i: number): Partial<InputFacts> => { p += tip(i); return { ahead: way(i), walks: true, forward: way(i) > 0, dir: [0, Math.sin(p), -Math.cos(p)], pos: [0, 0, -i * 0.3] }; }; };
    plane.run(100);
    plane.run(520, {}, go((i) => way(i) * 0.006));
    expect([plane.c.flies, plane.c.smooth, plane.c.keys['right-trigger']]).toEqual([true, 'both', 'Space']);
    for (const long of [8, 15, 25, 40]) for (const from of [0, 1, 2, 3]) {
      const car = game();
      car.run(100);
      car.run(3000, {}, go((i) => Math.cos(i / long + from) * 0.12 / long));
      expect(car.c.flies, `hills ${long} ${from}`).toBe(false);
    }
  });
  it('a gamepad is better than the mouse there', () => {
    const { c, run } = game();
    run(400, { locked: true, padReads: 1 }, flight());
    expect(c.channel).toBe('gamepad');
  });
  it('it leans far over: the horizon goes along', () => {
    const { c, run } = game();
    run(400, { locked: true }, flight());
    expect(c.rolls).toBe(false);
    run(60, { roll: 1.2 }, flight());
    expect(c.rolls).toBe(true);
  });
});
