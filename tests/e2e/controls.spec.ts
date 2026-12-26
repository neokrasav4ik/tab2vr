import { expect, test, type Page } from '@playwright/test';
import { aim, aimAt, button, enterVr, eyes, frames } from './helpers';

// Pages without a profile: what plays them is found out from what they listen to and how their camera moves.
interface Game { look: { yaw: number; pitch: number; shots: number }; keys: Set<string>; car: { speed: number; yaw: number; turns: number }; camera: { position: { toArray(): number[] } } }
interface Report { picture: { mode: string } | null; controls: { channel: string | null; person: string; wheel: boolean; flies: boolean; turn: number; keys: Record<string, string> }; menuScreen: { state: string }; log: string[] }
const report = (page: Page) => page.evaluate(() => window.__tab2vr.report() as unknown as Report);
const channel = (page: Page) => report(page).then((r) => r.controls.channel);
const look = (page: Page) => page.evaluate(() => ({ ...(window.__fixture as unknown as Game).look }));
const keys = (page: Page) => page.evaluate(() => [...(window.__fixture as unknown as Game).keys]);
const car = (page: Page) => page.evaluate(() => ({ ...(window.__fixture as unknown as Game).car }));
const point = (page: Page, yaw: number) => page.evaluate((a) => window.__xrDevice.controllers.right!.quaternion.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)), yaw);
const stick = (page: Page, x: number, y: number) => page.evaluate(([a, b]) => window.__xrDevice.controllers.left!.updateAxes('thumbstick', a!, b!), [x, y]);

async function open(page: Page, query: string): Promise<void> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?' + query);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  // The emulator lies over the page, and the ray would press it.
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('body > div, body > div *')) el.style.pointerEvents = el.dataset['engine'] ? 'auto' : 'none'; });
}

test('a shooter: a click catches the mouse, the hand aims and shoots, Y lets go of the mouse', async ({ page }) => {
  await open(page, 'mode=shooter&pad=off');
  await expect.poll(() => channel(page)).toBe('keys');
  await point(page, 0);
  await button(page, 'trigger', 1);
  await page.waitForTimeout(100);
  await button(page, 'trigger', 0);
  await expect.poll(() => channel(page)).toBe('mouse');
  expect((await look(page)).shots, 'that was only for the mouse').toBe(0);
  await point(page, 0.4);
  await expect.poll(async () => (await look(page)).yaw, 'the hand').toBeCloseTo(0.4, 1);
  await button(page, 'trigger', 1);
  await expect.poll(async () => (await look(page)).shots).toBe(1);
  await button(page, 'trigger', 0);
  await button(page, 'y-button', 1, 'left');
  await page.waitForTimeout(100);
  await button(page, 'y-button', 0, 'left');
  await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBeNull();
  await button(page, 'trigger', 1);
  await page.waitForTimeout(100);
  await button(page, 'trigger', 0);
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement), 'and goes on').toBe(true);
  expect(await report(page)).toMatchObject({ controls: { person: 'first' } });
  expect((await report(page)).log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
});

test('the page stands still for a moment while Y is pressed: it is a short press and lets go of the mouse all the same', async ({ page }) => {
  await open(page, 'mode=shooter&pad=off');
  await page.evaluate(() => void document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock());
  await expect.poll(() => channel(page)).toBe('mouse');
  await page.evaluate(async () => {
    const y = (v: number) => window.__xrDevice.controllers.left!.updateButtonValue('y-button', v), frame = () => new Promise((r) => requestAnimationFrame(r));
    y(1);
    for (let i = 0; i < 4; i++) await frame();
    for (const end = performance.now() + 700; performance.now() < end;);
    y(0);
  });
  await expect.poll(() => page.evaluate(() => document.pointerLockElement), { timeout: 3000 }).toBeNull();
});

for (const picture of ['full', 'simple'] as const) test(`a shooter seen from behind, ${picture} picture: the hand aims, the player stands still behind the hero, the crosshair is there at once, the right stick turns the body`, async ({ page }) => {
  await open(page, 'mode=shooter&pad=off&behind=2');
  if (picture === 'simple') await page.evaluate(() => { const t = window.__tab2vr as unknown as { change(s: object): void; restart(): void }; t.change({ fullPicture: false }); t.restart(); });
  await expect.poll(async () => (await report(page)).picture?.mode).toBe(picture);
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting && window.__tab2vr.frameStats.frames)).toBeGreaterThan(10);
  const aiming = () => page.evaluate(() => { const t = window.__tab2vr as unknown as { aims: boolean; eyeFrames: { aiming: string | null } | null }; return t.eyeFrames ? t.eyeFrames.aiming : t.aims ? 'page' : null; });
  const right = (x: number, y: number) => page.evaluate(([a, b]) => window.__xrDevice.controllers.right!.updateAxes('thumbstick', a!, b!), [x, y]);
  const hand = (pitch: number) => page.evaluate((a) => window.__xrDevice.controllers.right!.quaternion.set(Math.sin(a / 2), 0, 0, Math.cos(a / 2)), pitch);
  const stand = () => page.evaluate(() => Array.from((window.__tab2vr as unknown as { rig: { world: { elements: number[] } } }).rig.world.elements));
  await hand(-0.1);
  await page.evaluate(() => void document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock());
  await expect.poll(() => report(page).then((r) => r.controls.person)).toBe('third');
  await expect.poll(async () => (await look(page)).pitch, 'the hand aims').toBeCloseTo(-0.1, 1);
  expect(await aiming()).toBe('page');

  await page.evaluate(() => window.__tab2vr.change({ menuScreen: false })); // its texts are white as well
  await page.waitForTimeout(300);
  const white = await eyes(page, 'white');
  expect(white.left.count, 'the crosshair').toBeGreaterThan(3);
  const before = await stand();
  await hand(0.2);
  await expect.poll(async () => (await look(page)).pitch, 'up is up').toBeGreaterThan(0.1);
  await page.waitForTimeout(600);
  const after = await stand();
  expect(Math.hypot(...[12, 13, 14].map((i) => after[i]! - before[i]!)), 'the camera of the page goes round, the player does not').toBeLessThan(0.1);
  const up = await eyes(page, 'white');
  expect(up.left.count).toBeGreaterThan(3);
  expect(white.left.y - up.left.y, 'it is where shots go').toBeGreaterThan(0.05);
  if (picture === 'full') {
    // The browser answers most questions about WebGL itself. These two go to the card's process, and the script stands still until it has done all it was told before.
    const { asked, distance } = await page.evaluate(async () => {
      const t = window.__tab2vr as unknown as { active: { renderer: { getContext(): WebGL2RenderingContext } }; aimDepth: { distance: number | null }; frameStats: { frames: number } };
      const gl = t.active.renderer.getContext(), own = gl.getParameter, asked: number[] = [], from = t.frameStats.frames;
      gl.getParameter = function (this: WebGL2RenderingContext, what: number) { if (what === gl.SAMPLES || what === gl.COLOR_WRITEMASK) asked.push(what); return own.call(this, what); };
      while (t.frameStats.frames < from + 40) await new Promise((r) => setTimeout(r, 20));
      delete (gl as Partial<WebGL2RenderingContext>).getParameter;
      return { asked, distance: t.aimDepth.distance };
    });
    expect(distance, 'it knows how far the target is').toBeGreaterThan(0);
    expect(asked, 'and does not wait for the card to find out').toEqual([]);
  }
  await button(page, 'trigger', 1);
  await expect.poll(async () => (await look(page)).shots).toBe(1);
  await button(page, 'trigger', 0);
  const { aiming: told } = await page.evaluate(() => window.__tab2vr.report() as unknown as { aiming: { shots: number; last: string[] } });
  expect(told.shots).toBe(1);
  expect(told.last[0]).toContain('sight page');
  const yaw = async () => { const m = await stand(); return Math.atan2(m[8]!, m[10]!); }, from = await yaw();
  await right(1, 0);
  await expect.poll(async () => from - await yaw(), 'the stick turns the player').toBeGreaterThan(0.5);
  await right(0, 0);
});

test('a shooter that keeps the player in its camera: nobody slides, and it walks where the hand aims', async ({ page }) => {
  await open(page, 'mode=shooter&pad=off&drive=steps');
  await expect.poll(() => channel(page)).toBe('keys');
  await page.evaluate(() => void document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock());
  await expect.poll(() => channel(page)).toBe('mouse');
  await point(page, 0);
  await page.evaluate(() => window.__xrDevice.quaternion.set(0, 0.6, 0, 0.8));
  await page.waitForTimeout(500);
  const place = () => page.evaluate(() => (window.__fixture as unknown as Game).camera.position.toArray() as [number, number, number]);
  const from = await place();
  await page.waitForTimeout(700);
  const still = await place();
  still.forEach((n, i) => expect(n, 'at rest').toBeCloseTo(from[i]!, 4));
  await stick(page, 0, -1);
  await page.waitForTimeout(700);
  const to = await place();
  expect(from[2] - to[2], 'ahead').toBeGreaterThan(0.5);
  expect(Math.abs(to[0] - from[0]), 'not where the head looks').toBeLessThan((from[2] - to[2]) * 0.2);
});

test('the mouse is caught, and the camera is updated before it is placed: both eyes see the same place', async ({ page }) => {
  await open(page, 'mode=composer&matrices=late&pad=off');
  await expect.poll(() => channel(page)).toBe('keys');
  await page.evaluate(() => void document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock());
  await expect.poll(() => channel(page)).toBe('mouse');
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
  const { left, right } = await eyes(page, 'yellow');
  expect(Math.abs(left.count - right.count)).toBeLessThan(left.count * 0.2);
});

test('a page that reads a gamepad gets no keys', async ({ page }) => {
  await open(page, 'mode=game&drive=walk');
  await expect.poll(() => channel(page)).toBe('gamepad');
  await stick(page, 0, -1);
  await page.waitForTimeout(300);
  expect(await keys(page)).toEqual([]);
  expect(await page.evaluate(() => window.__fixture!.axes[1])).toBe(-1);
});

test('a page that reads a gamepad: Y is a pause, the page gets its own Y only with the left grip', async ({ page }) => {
  await open(page, 'mode=game&drive=walk');
  await expect.poll(() => channel(page)).toBe('gamepad');
  const seen = (press: () => Promise<void>) => page.evaluate(() => {
    const all = new Set<number>(), look = () => { for (const i of (window.__fixture as unknown as { pressed: number[] }).pressed) all.add(i); (window as unknown as { __watch: number }).__watch = requestAnimationFrame(look); };
    look();
    (window as unknown as { __all: Set<number> }).__all = all;
  }).then(press).then(() => page.waitForTimeout(400)).then(() => page.evaluate(() => { cancelAnimationFrame((window as unknown as { __watch: number }).__watch); return [...(window as unknown as { __all: Set<number> }).__all].sort(); }));
  const tapY = async () => { await button(page, 'y-button', 1, 'left'); await page.waitForTimeout(100); await button(page, 'y-button', 0, 'left'); };
  expect(await seen(tapY)).toEqual([9]);
  await button(page, 'squeeze', 1, 'left');
  expect(await seen(tapY)).toEqual([3, 4]);
});

test('a page that reads a gamepad and has its pause only on the keyboard: Y presses that key', async ({ page }) => {
  await open(page, 'mode=game&drive=walk&pad=keys');
  await expect.poll(() => channel(page)).toBe('gamepad');
  await page.evaluate(() => { const w = window as unknown as { __escapes: number }; w.__escapes = 0; addEventListener('keydown', (e) => { if (e.code === 'Escape') w.__escapes++; }); });
  await button(page, 'y-button', 1, 'left');
  await page.waitForTimeout(100);
  await button(page, 'y-button', 0, 'left');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { __escapes: number }).__escapes)).toBe(1);
});

test('no menu after Y and the game goes on: the next Y takes the other key that the page names', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const keys = document.createElement('ul');
    keys.hidden = true;
    keys.innerHTML = '<li><kbd>Esc</kbd><span>Menu</span></li><li><kbd>P</kbd><span>Pause</span></li>';
    document.body.append(keys);
    addEventListener('keydown', (e) => {
      const w = window as unknown as { __keys: string[] };
      if (!e.repeat && e.code !== 'KeyW') (w.__keys ??= []).push(e.code);
      if (e.code === 'KeyP') document.body.insertAdjacentHTML('beforeend', '<div id="paused" style="position:fixed;inset:0;z-index:1000;background:#102030"><h1>Paused</h1><button>Resume</button><button>Restart</button><button>Settings</button></div>');
    });
  }));
  await open(page, 'mode=game&drive=walk');
  await expect.poll(() => channel(page)).toBe('gamepad');
  await page.waitForTimeout(1500); // its texts are read
  const tapY = async () => { await button(page, 'y-button', 1, 'left'); await page.waitForTimeout(100); await button(page, 'y-button', 0, 'left'); };
  const pressed = () => page.evaluate(() => (window as unknown as { __keys?: string[] }).__keys ?? []);
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))); // it walks on
  const says = (t: string) => expect.poll(() => page.evaluate(() => window.__tab2vr.log.lines.join('\n')), { timeout: 8000 }).toContain('the next Y tries ' + t);
  await tapY(); // the button Start, and as nothing comes of it, Escape
  await expect.poll(pressed).toEqual(['Escape']);
  await says('KeyP');
  await tapY();
  await expect.poll(pressed).toEqual(['Escape', 'KeyP']);
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as unknown as { menuScreen: { state: string } }).menuScreen.state)).toBe('menu');
});

test('nothing pauses the page: the hint for Y goes away, and comes back when a menu does', async ({ page }) => {
  await open(page, 'mode=game&drive=walk&pad=keys');
  await expect.poll(() => channel(page)).toBe('gamepad');
  await page.waitForTimeout(1500); // its texts are read
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))); // it walks on
  const hints = () => page.evaluate(() => (window.__tab2vr as unknown as { help: { rows: Array<{ text: string }> } }).help.rows.map((r) => r.text));
  const tapY = async () => { await button(page, 'y-button', 1, 'left'); await page.waitForTimeout(100); await button(page, 'y-button', 0, 'left'); };
  await expect.poll(hints).toContain('Pause');
  await tapY();
  await page.waitForTimeout(4500);
  expect(await hints(), 'one press is not enough').toContain('Pause');
  await expect.poll(async () => { await tapY(); await page.waitForTimeout(4500); return hints(); }, { timeout: 25_000 }).not.toContain('Pause');
  await page.evaluate(() => addEventListener('keydown', (e) => { if (e.code === 'Escape' && !document.getElementById('paused')) document.body.insertAdjacentHTML('beforeend', '<div id="paused" style="position:fixed;inset:0;z-index:1000;background:#102030"><h1>Paused</h1><button>Resume</button><button>Restart</button><button>Settings</button></div>'); }));
  await tapY();
  await expect.poll(hints, { timeout: 8000 }).toContain('Pause');
});

test('a page that has something else on Start, and its pause on the keyboard: Y presses only the key', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const script = document.createElement('script');
    script.type = 'text/plain'; // only to be read
    script.text = 'P={A:0,B:1,X:2,Y:3,LB:4,RB:5,LT:6,RT:7,BACK:8,START:9};function read(){const w=navigator.getGamepads()[0];on(P.RB,"shiftUp"),on(P.LB,"shiftDown"),on(P.Y,"camera"),on(P.BACK,"reset"),on(P.START,"toggleAssists")}';
    const keys = document.createElement('ul');
    keys.hidden = true;
    keys.innerHTML = '<li><kbd>F</kbd><span>Get in the car</span></li><li><kbd>Tab</kbd><kbd>Esc</kbd><span>City map · pause</span></li><li><kbd>M</kbd><span>Radio · pause</span></li>';
    document.body.append(script, keys);
  }));
  await open(page, 'mode=game&drive=walk');
  await expect.poll(() => channel(page)).toBe('gamepad');
  await page.waitForTimeout(1500); // its scripts and texts are read
  await page.evaluate(() => {
    const w = window as unknown as { __seen: Set<string>; __fixture: { pressed: number[] } };
    w.__seen = new Set();
    addEventListener('keydown', (e) => w.__seen.add(e.code));
    const look = () => { for (const i of w.__fixture.pressed) w.__seen.add('button ' + i); requestAnimationFrame(look); };
    look();
  });
  await button(page, 'y-button', 1, 'left');
  await page.waitForTimeout(100);
  await button(page, 'y-button', 0, 'left');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => [...(window as unknown as { __seen: Set<string> }).__seen])).toEqual(['Escape']);
});

test('a car whose page catches the mouse by a click: the trigger is still the gas, and is not let go', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const list = document.createElement('div');
    list.style.cssText = 'position:fixed;left:40px;top:40px;z-index:9;pointer-events:none';
    list.innerHTML = [['W', 'Throttle'], ['S', 'Brake'], ['A / D', 'Steer'], ['C', 'Camera'], ['R', 'Reset car']].map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('');
    document.body.append(list);
    addEventListener('click', () => void document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock());
  }));
  await open(page, 'mode=game&pad=off&drive=car');
  await expect.poll(() => channel(page)).toBe('keys');
  await button(page, 'trigger', 1);
  await page.waitForTimeout(300);
  await button(page, 'trigger', 0);
  await expect.poll(() => channel(page)).toBe('mouse');
  await expect.poll(async () => (await car(page)).speed).toBeLessThan(0.05);
  await button(page, 'trigger', 1);
  await expect.poll(async () => (await car(page)).speed).toBeGreaterThan(0.15);
  // It rolls ahead for seconds with the sticks at rest, and is not in the air for that.
  await page.waitForTimeout(4000);
  expect((await car(page)).speed).toBeGreaterThan(0.15);
  const { aloft, rows } = await page.evaluate(() => (window.__tab2vr.report() as unknown as { buttons: { aloft: boolean; rows: string[] } }).buttons);
  expect([aloft, rows.join()]).toEqual([false, expect.not.stringContaining('Fly')]);
});

test('a list of keys that goes away when the game starts has been read by then', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const title = document.createElement('div'), start = document.createElement('button');
    title.style.cssText = 'position:fixed;left:40px;top:40px;z-index:9';
    title.innerHTML = '<div><span>↑ / ↓</span><span>Pitch (climb / dive)</span></div><div><span>← / →</span><span>Roll (bank)</span></div><div><span>Z / S</span><span>Throttle up / down</span></div><div><span>Q / D</span><span>Rudder (yaw)</span></div>';
    start.textContent = 'Take off';
    start.onclick = () => title.remove();
    title.append(start);
    document.body.append(title);
  }));
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=game&pad=off');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await page.getByText('Take off').click();
  await enterVr(page);
  await expect.poll(() => channel(page)).toBe('keys');
  await expect.poll(() => report(page).then((r) => (r.controls as unknown as { keys: Record<string, string> }).keys)).toMatchObject({ 'left-stick-up': 'ArrowUp', 'left-trigger': 'KeyZ', 'left-grip': 'KeyS', 'right-stick-left': 'KeyQ' });
});

test('a key that stands on a button only in the style of the page is on the controllers, before the page has ever shown that button', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    document.head.insertAdjacentHTML('beforeend', `<style>#blast::before { content: 'X / ' } #close::before { content: 'K' } </style>`);
    document.body.insertAdjacentHTML('beforeend', '<button id="blast" hidden>BLOW IT!</button><button id="close" hidden>LEAVE NOW</button>');
    const w = window as unknown as { __codes: string[] }; w.__codes = [];
    addEventListener('keydown', (e) => w.__codes.push(e.code));
  }));
  await open(page, 'mode=game&pad=off&drive=car');
  const rows = () => page.evaluate(() => (window.__tab2vr.report() as unknown as { buttons: { rows: string[] } }).buttons.rows.join('\n'));
  await expect.poll(rows).toMatch(/blow it/i);
  expect(await rows(), 'a letter alone may be anything').not.toMatch(/leave now/i);
  const row = (await rows()).split('\n').find((r) => /blow it/i.test(r))!, [hand, part] = row.split(' ');
  const id = ({ lower: { left: 'x-button', right: 'a-button' }, upper: { left: 'y-button', right: 'b-button' }, grip: { left: 'squeeze', right: 'squeeze' } } as Record<string, Record<string, string>>)[part!]![hand!]!;
  await button(page, id as never, 1, hand as 'left' | 'right');
  await page.waitForTimeout(/hold/.test(row) ? 900 : 150);
  await button(page, id as never, 0, hand as 'left' | 'right');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __codes: string[] }).__codes), row).toContain('KeyX');
});

test('the gear beside the speed is no key', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const hud = document.createElement('div');
    hud.innerHTML = '<div><small>Drift to score</small><strong>0</strong><div><b>N</b><small>KM/H</small></div></div><div><span><kbd>WASD</kbd> Drive</span><span><kbd>Space</kbd> Drift</span><span><kbd>Shift</kbd> Boost</span></div>';
    document.body.append(hud);
  }));
  await open(page, 'mode=game&pad=off&drive=car');
  await expect.poll(() => channel(page)).toBe('keys');
  await expect.poll(() => report(page).then((r) => Object.values((r.controls as unknown as { keys: Record<string, string> }).keys))).toContain('Space');
  expect(await report(page).then((r) => Object.values((r.controls as unknown as { keys: Record<string, string> }).keys).filter((k) => /Key[NE]$/.test(k)))).toEqual([]);
});

test('a car: the trigger is the gas, half of the stick turns less than all of it', async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=car');
  await expect.poll(() => channel(page)).toBe('keys');
  await button(page, 'trigger', 1);
  await expect.poll(async () => (await car(page)).speed).toBeGreaterThan(0.15);
  await stick(page, 1, 0);
  await expect.poll(() => report(page).then((r) => r.controls.wheel)).toBe(true);
  const turned = async (x: number) => {
    await stick(page, x, 0);
    await page.waitForTimeout(200);
    const from = await car(page), at = await page.evaluate(() => window.__tab2vr.frameStats.frames);
    await page.waitForTimeout(1200);
    const to = await car(page);
    return (from.yaw - to.yaw) / (await page.evaluate(() => window.__tab2vr.frameStats.frames) - at);
  };
  const all = await turned(1), half = await turned(0.5);
  expect(half).toBeGreaterThan(all * 0.25);
  expect(half).toBeLessThan(all * 0.75);
});

test('a ship: the page says what its keys do, the sticks steer it, the hand does not', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('beforeend', '<p style="display:none">WASD/QE — fly · Space — fire · Shift — boost · G — torpedo · T — next target · Mouse — aim</p>')));
  await open(page, 'mode=game&pad=off&drive=plane');
  await page.evaluate(() => {
    void document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock();
    const moved = { n: 0 };
    (window as unknown as { __moved: typeof moved }).__moved = moved;
    document.addEventListener('mousemove', () => moved.n++);
  });
  await expect.poll(() => report(page).then((r) => r.controls)).toMatchObject({ channel: 'mouse', flies: true });
  await page.waitForTimeout(300);
  await page.evaluate(() => { (window as unknown as { __moved: { n: number } }).__moved.n = 0; });
  await point(page, 0.5);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __moved: { n: number } }).__moved.n)).toBe(0);
  await button(page, 'trigger', 1);
  await button(page, 'squeeze', 1);
  await stick(page, 0, -1);
  await expect.poll(async () => (await keys(page)).sort()).toEqual(['KeyG', 'KeyW', 'Space']);
  expect(await page.evaluate(() => window.__tab2vr.settings.levelHorizon), 'it rolls').toBe(false);
});

test('the window is not in front any more: the game goes on in VR, and hears of it again after that', async ({ page }) => {
  await open(page, 'mode=game&pad=off');
  const lost = () => page.evaluate(() => {
    let told = 0;
    const count = () => { told++; };
    addEventListener('blur', count);
    document.addEventListener('visibilitychange', count);
    dispatchEvent(new Event('blur'));
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    removeEventListener('blur', count);
    document.removeEventListener('visibilitychange', count);
    return told;
  });
  expect(await lost()).toBe(0);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect(await lost()).toBe(2);
});

const dragged = (page: Page) => page.evaluate(() => { const { drag, look } = window.__fixture as unknown as { drag: { presses: number; held: boolean }; look: { yaw: number } }; return { ...drag, yaw: look.yaw }; });
const rightStick = (page: Page, x: number) => page.evaluate((x) => window.__xrDevice.controllers.right!.updateAxes('thumbstick', x, 0), x);
for (const by of [0.005, -0.012]) test(`a page that turns while the mouse drags its picture, ${by} a pixel: the right stick turns it, also on the way, and lets go`, async ({ page }) => {
  await open(page, `mode=game&pad=off&drive=drag&drag=${by}`);
  await expect.poll(() => channel(page)).toBe('keys');
  await page.waitForTimeout(1500); // the hand comes to rest
  await rightStick(page, 1);
  await expect.poll(async () => (await dragged(page)).yaw, { timeout: 15000 }).toBeLessThan(-1);
  await rightStick(page, 0);
  await expect.poll(async () => (await dragged(page)).held).toBe(false);
  const { yaw } = await dragged(page);
  await page.evaluate(() => window.__xrDevice.controllers.left!.updateAxes('thumbstick', 0, -1));
  await rightStick(page, -1);
  await expect.poll(async () => (await dragged(page)).yaw).toBeGreaterThan(yaw + 0.5);
  await rightStick(page, 0);
  await expect.poll(async () => (await dragged(page)).held).toBe(false);
});

test('a click strikes and a drag looks around, as the page says itself: the right stick drags', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('beforeend', '<dl style="position:fixed;left:0;bottom:0"><dt>WASD</dt><dd>Move</dd><dt>Click</dt><dd>Fire</dd><dt>E</dt><dd>Interact</dd><dt>R</dt><dd>Reload</dd><dt>Drag / Wheel</dt><dd>Look / Zoom</dd></dl>')));
  await open(page, 'mode=game&pad=off&drive=drag&drag=0.005');
  await expect.poll(() => channel(page)).toBe('keys');
  await page.waitForTimeout(1500);
  await rightStick(page, 1);
  await expect.poll(async () => (await dragged(page)).yaw, { timeout: 15000 }).toBeLessThan(-1);
  await rightStick(page, 0);
  await expect.poll(async () => (await dragged(page)).held).toBe(false);
});

test('a click strikes, and only a script of the page says that a drag looks around: the right stick drags', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    document.body.insertAdjacentHTML('beforeend', '<dl style="position:fixed;left:0;bottom:0"><dt>WASD</dt><dd>Move</dd><dt>Click</dt><dd>Fire</dd></dl>');
    const s = document.createElement('script');
    s.textContent = 'window.__hint = () => "Drag to look around. Hold the right mouse button to focus.";';
    document.body.append(s);
  }));
  await open(page, 'mode=game&pad=off&drive=drag&drag=0.005');
  await expect.poll(() => channel(page)).toBe('keys');
  await page.waitForTimeout(1500);
  await rightStick(page, 1);
  await expect.poll(async () => (await dragged(page)).yaw, { timeout: 15000 }).toBeLessThan(-1);
  await rightStick(page, 0);
  await expect.poll(async () => (await dragged(page)).held).toBe(false);
});

test('a page that does not turn while its picture is dragged gets one press of each button and no more', async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=drag&drag=0');
  await expect.poll(() => channel(page)).toBe('keys');
  await page.waitForTimeout(1500);
  await rightStick(page, 1);
  await expect.poll(async () => (await dragged(page)).presses, { timeout: 15000 }).toBe(2);
  await page.waitForTimeout(2000);
  await rightStick(page, 0);
  await page.waitForTimeout(300);
  await rightStick(page, -1);
  await page.waitForTimeout(1500);
  expect(await dragged(page)).toMatchObject({ presses: 2, held: false, yaw: 0 });
});

for (const touch of [false, true]) test(`a shooting range that reads a gamepad as well: the shot goes where the right hand points${touch ? ', also after a long pull on a computer with a touch screen' : ''}`, async ({ page }) => {
  if (touch) await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { configurable: true, get: () => 2 }); });
  await open(page, 'mode=game&drive=range');
  // The page listens for a caught mouse, as three's own controls do: only a few pulls of the trigger show that it catches none.
  await expect.poll(() => channel(page)).toBe('gamepad');
  for (let i = 0; i < 4; i++) { await button(page, 'trigger', 1); await page.waitForTimeout(150); await button(page, 'trigger', 0); await page.waitForTimeout(150); }
  const range = () => page.evaluate(() => ({ ...(window.__fixture as unknown as { range: { x: number; y: number; shots: { x: number; y: number }[] } }).range }));
  await expect.poll(() => channel(page)).toBe('keys');
  if (touch) { await button(page, 'trigger', 1); await page.waitForTimeout(800); await button(page, 'trigger', 0); expect(await page.evaluate(() => document.pointerLockElement === null), 'the page has not asked for the mouse').toBe(true); }
  for (const [yaw, pitch] of [[0, 0], [-0.3, 0.1], [0.25, -0.15]] as const) {
    const at = await page.evaluate(([yaw, pitch]) => {
      const [a, b] = [yaw / 2, pitch / 2], { camera } = window.__fixture as unknown as { camera: { projectionMatrix: { elements: number[] } } }, m = camera.projectionMatrix.elements;
      window.__xrDevice.controllers.right!.quaternion.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b));
      return { x: -m[0]! * Math.tan(yaw), y: (m[5]! * Math.tan(pitch)) / Math.cos(yaw) };
    }, [yaw, pitch] as const);
    await expect.poll(async () => { const { x, y } = await range(); return Math.hypot(x - at.x, y - at.y); }, `${yaw} ${pitch}`).toBeLessThan(0.02);
    const n = (await range()).shots.length;
    await button(page, 'trigger', 1);
    await expect.poll(async () => (await range()).shots.length).toBe(n + 1);
    await button(page, 'trigger', 0);
    const shot = (await range()).shots.at(-1)!;
    expect(Math.hypot(shot.x - at.x, shot.y - at.y)).toBeLessThan(0.02);
  }
  expect((await report(page)).log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
});
for (const by of ['hand', 'stick'] as const) test(`a bird that flies to the cursor, by the ${by}: it leads both ways, back in the middle it flies straight on, and the trigger clicks there`, async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=bird');
  const cursor = () => page.evaluate(() => ({ ...(window.__fixture as unknown as { cursor: { x: number; y: number; dives: number } }).cursor }));
  // The hand is held low, as people do. x, y: -1..1, down is 1.
  const lead = (x: number, y: number) => page.evaluate(([x, y, hand]) => {
    const c = window.__xrDevice.controllers.right!;
    if (!hand) return c.updateAxes('thumbstick', x as number, y as number);
    const [a, b] = [(-(x as number) * 0.49) / 2, (-0.6 - (y as number) * 0.38) / 2];
    c.quaternion.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b));
  }, [x, y, by === 'hand'] as const);
  await lead(0, 0);
  await page.mouse.move(900, 500); // where the menu was pressed last
  await expect.poll(() => channel(page)).toBe('keys');
  await expect.poll(async () => { const { x, y } = await cursor(); return Math.hypot(x, y); }, 'straight on').toBeLessThan(0.01);
  await page.waitForTimeout(1500); // the hand comes to rest
  const steers = () => page.evaluate(() => (window.__tab2vr as unknown as { controls: { cursor: { steers: boolean } } }).controls.cursor.steers);
  for (const way of [1, -1]) {
    const from = (await look(page)).yaw;
    await lead(way, 0);
    await page.waitForTimeout(1500);
    expect(Math.sign((await look(page)).yaw - from)).toBe(-way);
    const dot = () => page.evaluate(() => { const { aimed } = (window.__tab2vr as unknown as { ui: { screen: { aimed: { visible: boolean; matrix: { elements: number[] } } } } }).ui.screen; return aimed.visible; });
    expect(await dot(), 'the cursor is seen').toBe(true);
    await lead(0, 0);
    await expect.poll(async () => Math.abs((await cursor()).x)).toBeLessThan(0.02);
  }
  await expect.poll(steers).toBe(true);
  for (const y of [-0.5, -1, -0.5, 0.3, 0.7, 1]) { await lead(0.5, y); await page.waitForTimeout(700); } // slowly: a leap is no flight
  await lead(0, 0);
  await expect.poll(async () => (await report(page)).controls.flies).toBe(true);
  const { dives } = await cursor();
  await button(page, 'trigger', 1);
  await expect.poll(async () => (await cursor()).dives).toBe(dives + 1);
  await button(page, 'trigger', 0);
  expect(await keys(page), 'and no gas with it').toEqual([]);
  expect((await report(page)).log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
});

test('a gun that is aimed by dragging the mouse: the right hand drags it while the left trigger is held, and the right one fires', async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=walk');
  await page.evaluate(() => {
    const game = document.querySelector<HTMLElement>('canvas[data-engine]')!, gun = { x: 0, y: 0, presses: 0, shots: 0 };
    let from: { x: number; y: number } | null = null;
    Object.assign(window, { gun });
    game.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; gun.presses++; });
    addEventListener('pointerup', () => { from = null; });
    addEventListener('pointermove', (e) => { if (!from) return; gun.x += e.clientX - from.x; gun.y += e.clientY - from.y; from = { x: e.clientX, y: e.clientY }; });
    addEventListener('keydown', (e) => { if (e.code === 'Space') gun.shots++; });
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;bottom:10px;left:10px';
    bar.innerHTML = '<button title="Fire (Space)"><img alt=""></button><button title="Load shell (R)"><img alt=""></button>';
    document.body.append(bar);
  });
  const gun = () => page.evaluate(() => ({ ...(window as unknown as { gun: { x: number; y: number; presses: number; shots: number } }).gun }));
  const hand = (yaw: number, pitch: number) => page.evaluate(([yaw, pitch]) => {
    const [a, b] = [yaw! / 2, pitch! / 2];
    window.__xrDevice.controllers.right!.quaternion.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b));
  }, [yaw, pitch]);
  await hand(0, -0.6);
  await expect.poll(() => channel(page)).toBe('keys');
  await expect.poll(async () => (await report(page)).controls.keys['left-trigger']).toBe('Button0');
  for (const yaw of [0.3, -0.3, 0.3, -0.3, 0.2]) { await hand(yaw, -0.6); await page.waitForTimeout(400); }
  expect(await gun(), 'a hand that only moves drags nothing').toMatchObject({ x: 0, y: 0, presses: 0 });
  await button(page, 'trigger', 1, 'left');
  await expect.poll(async () => (await gun()).presses).toBe(1);
  await page.waitForTimeout(200);
  expect(Math.hypot((await gun()).x, (await gun()).y), 'it does not leap to the hand').toBeLessThan(5);
  await hand(-0.1, -0.6);
  await expect.poll(async () => (await gun()).x, 'to the right').toBeGreaterThan(60);
  await hand(-0.1, -0.4);
  await expect.poll(async () => (await gun()).y, 'up').toBeLessThan(-60);
  await button(page, 'trigger', 0, 'left');
  await page.waitForTimeout(200);
  const { x } = await gun();
  await hand(0.3, -0.6);
  await page.waitForTimeout(500);
  expect((await gun()).x, 'let go, it stays').toBe(x);
  await button(page, 'trigger', 1);
  await expect.poll(async () => (await gun()).shots).toBe(1);
  await button(page, 'trigger', 0);
});

test('a board where a drag turns the camera: a hand that shakes as it pulls the trigger clicks, and the world stays where it is', async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=board');
  const board = () => page.evaluate(() => ({ ...(window.__fixture as unknown as { board: { clicks: number; turned: number } }).board }));
  await expect.poll(() => channel(page)).toBe('keys');
  await page.evaluate(() => {
    const c = window.__xrDevice.controllers.right!, deg = Math.PI / 180;
    setInterval(() => { const t = performance.now() / 1000, a = (3 * Math.sin(t * 2) + 0.5 * Math.sin(t * 50)) * deg / 2, b = (-34 + 0.5 * Math.sin(t * 43)) * deg / 2;
      c.quaternion.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b)); }, 11);
  });
  await page.waitForTimeout(2500); // the hand comes to rest, and the page is asked whether it listens
  for (let i = 0; i < 3; i++) { await button(page, 'trigger', 1); await page.waitForTimeout(200); await button(page, 'trigger', 0); await page.waitForTimeout(700); } // the first ones may be spent on finding out whether it wants the mouse
  const from = await board();
  for (let i = 0; i < 4; i++) { await button(page, 'trigger', 1); await page.waitForTimeout(200); await button(page, 'trigger', 0); await page.waitForTimeout(300); }
  const to = await board();
  expect([to.clicks - from.clicks, to.turned - from.turned]).toEqual([4, 0]);
});

for (const drive of ['board', 'walk'] as const) test(`scripts that name no keys for moving, ${drive === 'board' ? 'and nothing walks: the left stick takes the player himself, and a click means what the hand points at from there' : 'but the page does walk: it is left alone'}`, async ({ page }) => {
  await open(page, `mode=game&pad=off&drive=${drive}`);
  await expect.poll(() => channel(page)).toBe('keys');
  // the fixture's scripts do name keys
  await page.evaluate(() => { const { controls } = window.__tab2vr as unknown as { controls: { words: { scripted: object }; learn(): void } }; Object.defineProperty(controls.words, 'scripted', { get: () => ({ moves: false }), set() {} }); controls.learn(); });
  const strolls = async () => ((await report(page)).controls as unknown as { strolls: boolean }).strolls;
  await expect.poll(strolls).toBe(true);
  await expect.poll(async () => ((await report(page)) as unknown as { buttons: { rows: string[] } }).buttons.rows.slice(0, 3).join(), 'and the pictures say so').toMatch(/Move.*Turn/);
  // how far the player has gone from the page's camera
  const off = () => page.evaluate(() => { const { gone } = (window.__tab2vr as unknown as { rig: { gone: { x: number; z: number } } }).rig; return [gone.x, gone.z]; });
  for (let i = 0; i < 2; i++) { await stick(page, 0, -1); await page.waitForTimeout(1300); await stick(page, 0, 0); await page.waitForTimeout(700); }
  const [x, z] = await off();
  if (drive === 'walk') { expect(await strolls()).toBe(false); expect(Math.hypot(x!, z!)).toBeLessThan(0.1); return; }
  expect(z!).toBeLessThan(-1);
  await button(page, 'trigger', 1); await page.waitForTimeout(150); await button(page, 'trigger', 0);
  await expect.poll(() => page.evaluate(() => (window.__fixture as unknown as { board: { clicks: number } }).board.clicks)).toBe(1);
  expect((await report(page)).log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
});

test('where only the sticks take the player about, the pictures of them light both, and say to wait while the page flies its camera', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tab2vr.settings', '{"buttonHelp":true}'));
  await open(page, 'mode=game&pad=off&drive=board');
  await expect.poll(() => channel(page)).toBe('keys');
  await page.evaluate(() => { const { controls } = window.__tab2vr as unknown as { controls: { words: { scripted: object }; learn(): void } }; Object.defineProperty(controls.words, 'scripted', { get: () => ({ moves: false }), set() {} }); controls.learn(); });
  const help = async () => ((await report(page)) as unknown as { buttons: { rows: string[]; shown: string | null } }).buttons;
  await expect.poll(async () => (await help()).rows.join()).toMatch(/Move.*Turn.*Pick/);
  expect((await help()).shown).toBe('front');
  await page.evaluate(() => { const camera = (window.__tab2vr as unknown as { active: { camera: { position: { z: number } } } }).active.camera; const id = setInterval(() => { camera.position.z += 0.02; }, 16); setTimeout(() => clearInterval(id), 2500); });
  await expect.poll(async () => (await help()).rows.join()).toContain('Wait a moment');
  await expect.poll(async () => (await help()).rows.join(), { timeout: 10_000 }).toContain('Pick');
  await stick(page, 0, -1); await page.waitForTimeout(2200); await stick(page, 0, 0);
  await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 1, 0)); await page.waitForTimeout(1200); await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0, 0));
  await expect.poll(async () => (await help()).shown, { timeout: 10_000 }).toBe(null);
});

test('a pause whose Resume does not ask for the mouse again: the ray is gone after it, stays in a submenu, and all that a second time', async ({ page }) => {
  await open(page, 'mode=shooter&drive=walk');
  await page.evaluate(() => {
    const game = document.querySelector<HTMLElement>('canvas[data-engine]')!, menu = document.createElement('div');
    menu.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:none;place-content:center;background:#000a';
    menu.innerHTML = '<div id="first"><h1>Paused</h1><button id="go">Resume</button><button id="more">Options</button></div><div id="second" hidden><p>Nothing here</p><button id="back">Fine</button></div>';
    document.body.append(menu);
    const $ = (id: string) => menu.querySelector<HTMLElement>('#' + id)!;
    const show = (id: 'first' | 'second' | null) => { menu.style.display = id ? 'grid' : 'none'; for (const p of ['first', 'second']) $(p).hidden = p !== id; };
    $('go').onclick = () => show(null);
    $('more').onclick = () => show('second');
    $('back').onclick = () => show('first');
    Object.assign(window, { __pause: () => { document.exitPointerLock(); show('first'); }, __shown: () => menu.style.display === 'grid' });
    void game.requestPointerLock();
  });
  const state = () => report(page).then((r) => r.menuScreen.state), ray = () => page.evaluate(() => (window.__tab2vr as unknown as { pointer: { mode: string } }).pointer.mode);
  const press = (id: string) => page.evaluate((i) => document.getElementById(i)!.click(), id);
  const pause = () => page.evaluate(() => (window as unknown as { __pause(): void }).__pause());
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  await expect.poll(state, 'the mouse on the desk has been still for a while').not.toBe('menu');
  for (const time of ['first', 'second']) {
    await pause();
    await expect.poll(ray, `the ${time} pause`).toBe('menu');
    await press('more');
    await page.waitForTimeout(1200);
    expect(await ray(), 'a submenu').toBe('menu');
    await press('back');
    await page.waitForTimeout(300);
    await press('go');
    await expect.poll(ray, `after the ${time} Resume`).toBe('off');
    await page.waitForTimeout(700);
    expect(await state(), 'and it stays a game').not.toBe('menu');
  }
});

for (const at of ['below the middle', 'in a corner'] as const) test(`somebody is spoken to and the page lets go of the mouse, with one button ${at}`, async ({ page }) => {
  await open(page, 'mode=shooter&drive=walk');
  await page.evaluate((at) => {
    setInterval(() => navigator.getGamepads(), 8);
    const b = Object.assign(document.createElement('button'), { textContent: 'CHOOSE LOOK.' }), game = document.querySelector<HTMLElement>('canvas[data-engine]')!;
    b.style.cssText = `position:fixed;z-index:2147483000;display:none;width:220px;height:48px;bottom:60px;${at === 'in a corner' ? 'right:20px' : 'left:calc(50% - 110px)'}`;
    b.onclick = () => { b.style.display = 'none'; void game.requestPointerLock(); };
    document.body.append(b);
    addEventListener('keydown', (e) => { if (e.code === 'KeyE') setTimeout(() => { document.exitPointerLock(); b.style.display = 'block'; }, 300); });
    void game.requestPointerLock();
  }, at);
  await expect.poll(() => channel(page)).toBe('mouse');
  await page.waitForTimeout(4000); // the mouse on the desk
  await button(page, 'a-button', 1);
  await page.waitForTimeout(150);
  await button(page, 'a-button', 0);
  const ray = () => page.evaluate(() => (window.__tab2vr as unknown as { pointer: { mode: string } }).pointer.mode);
  await expect.poll(() => page.evaluate(() => !document.pointerLockElement)).toBe(true);
  if (at === 'in a corner') {
    await page.waitForTimeout(2500);
    expect(await ray(), 'that is a part of the HUD: he plays on').not.toBe('menu');
    return;
  }
  await expect.poll(ray, 'the ray can press it').toBe('menu');
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'CHOOSE LOOK.')!.click());
  await expect.poll(ray, 'it has been pressed').not.toBe('menu');
});

test('on foot the page has the mouse, in the car it lets go of it: no menu comes of that, and the gamepad drives', async ({ page }) => {
  await open(page, 'mode=shooter&drive=walk');
  await page.evaluate(() => { setInterval(() => navigator.getGamepads(), 8); });
  await expect.poll(() => channel(page)).toBe('gamepad');
  await page.evaluate(() => {
    addEventListener('keydown', (e) => { if (e.code === 'KeyE') setTimeout(() => document.exitPointerLock(), 300); });
    void document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock();
  });
  await expect.poll(() => channel(page)).toBe('mouse');
  await page.waitForTimeout(4000); // the mouse on the desk
  await button(page, 'a-button', 1);
  await page.waitForTimeout(150);
  await button(page, 'a-button', 0);
  const seat = await page.evaluate(() => new Promise<{ after: number; menu: boolean }>((ok) => {
    let left = 0, menu = false;
    const look = () => {
      const now = performance.now(), { controls, menuScreen } = window.__tab2vr.report() as unknown as { controls: { channel: string }; menuScreen: { state: string } };
      if (!document.pointerLockElement) left ||= now;
      if (left) menu ||= menuScreen.state === 'menu';
      if (left && (controls.channel === 'gamepad' || now - left > 5000)) ok({ after: now - left, menu }); else setTimeout(look, 20);
    };
    look();
  }));
  expect(seat.menu).toBe(false);
  expect(seat.after, 'the trigger is the gas soon after he has sat down').toBeLessThan(900);
});

test('a page that shows its world from above: with a level horizon the middle of its picture is still before the player, no nearer and no further', async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=above');
  await expect.poll(() => channel(page)).toBe('keys');
  const body = () => page.evaluate(() => { const m = (window.__tab2vr as unknown as { rig: { world: { elements: number[] } } }).rig.world.elements, [x, y, z] = [m[12]!, m[13]!, m[14]!]; return { down: (Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI, far: Math.hypot(x, y, z), up: m[5]! }; });
  await expect.poll(async () => Math.round((await body()).down)).toBeLessThan(50);
  const { far, up } = await body();
  expect(up).toBeCloseTo(1, 4);
  expect(Math.abs(far - 20 / Math.sin(Math.PI / 3))).toBeLessThan(2.5); // the headset's own height is not taken out of it
});

test('a page that knows no key for its menu gets a press of its own menu button from Y, and the next Y closes it', async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=above');
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;top:8px;right:8px;z-index:99999">
      <button id="corner" aria-label="Menu" aria-expanded="false" style="width:44px;height:44px;float:right">≡</button>
      <div id="list" hidden style="clear:both;width:240px;font:18px sans-serif">${['Take back a move', 'Show a hint', 'Pace: calm', 'Sound: on', 'Leave the game'].map((t) => `<button style="display:block;width:240px;height:52px">${t}</button>`).join('')}</div></div>`);
    const corner = document.querySelector<HTMLElement>('#corner')!, list = document.querySelector<HTMLElement>('#list')!;
    corner.onclick = () => { list.hidden = !list.hidden; corner.ariaExpanded = String(!list.hidden); corner.ariaLabel = list.hidden ? 'Menu' : 'Close the menu'; };
  });
  const isOpen = () => page.evaluate(() => !document.querySelector<HTMLElement>('#list')!.hidden);
  const y = async () => { await button(page, 'y-button', 1, 'left'); await page.waitForTimeout(150); await button(page, 'y-button', 0, 'left'); };
  await expect.poll(() => channel(page)).toBe('keys');
  await page.waitForTimeout(1500);
  expect(await isOpen()).toBe(false);
  await y();
  await expect.poll(isOpen, 'the key does nothing, the button does').toBe(true);
  await page.waitForTimeout(1500);
  await y();
  await expect.poll(isOpen, 'right away').toBe(false);
  await y();
  await expect.poll(isOpen, { timeout: 700 }).toBe(true);
});

test('a flight that begins with a button at the side of its title: the hand comes back from it, and it flies straight on', async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=bird');
  await page.evaluate(() => {
    const b = document.body.appendChild(document.createElement('button'));
    b.id = b.textContent = 'Explore';
    b.style.cssText = 'position:fixed;z-index:2147483000;left:40px;top:400px;width:180px;height:60px;font:24px sans-serif';
    // As a mouse would have, the press leaves the cursor of the page on the button.
    b.onclick = (e) => { b.remove(); document.querySelector('canvas')!.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: e.clientX, clientY: e.clientY, pointerType: 'mouse' })); document.querySelector('canvas')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: e.clientX, clientY: e.clientY })); };
  });
  const cursor = () => page.evaluate(() => { const { x, y } = (window.__fixture as unknown as { cursor: { x: number; y: number } }).cursor; return Math.hypot(x, y); });
  await expect.poll(() => channel(page)).toBe('keys');
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as { pointer: { mode: string } }).pointer.mode)).toBe('hud');
  await page.evaluate(() => { (window.__tab2vr as unknown as { controls: { cursor: { leans: boolean } } }).controls.cursor.leans = true; }); // what the title looked like
  await aimAt(page, page.locator('#Explore'));
  await page.waitForTimeout(500);
  await button(page, 'trigger', 1);
  await page.waitForTimeout(150);
  await button(page, 'trigger', 0);
  await expect.poll(() => page.locator('#Explore').count()).toBe(0);
  await page.waitForTimeout(1500); // he looks first
  await page.evaluate(() => { const [a, b] = [-0.05, -0.12]; window.__xrDevice.controllers.right!.quaternion.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b)); });
  await page.waitForTimeout(1500);
  expect(await cursor()).toBeLessThan(0.05);
  const from = (await look(page)).yaw;
  await page.waitForTimeout(1000);
  expect(Math.abs((await look(page)).yaw - from)).toBeLessThan(0.02);
});

test('a button that the game shows while it goes on is pressed with the ray; a hand that sweeps over it or is firing does not press it', async ({ page }) => {
  await open(page, 'mode=game&pad=off&drive=car');
  await page.evaluate(() => {
    const w = window as unknown as { __got: string[] }, got: string[] = w.__got = [];
    const add = (id: string, css: string) => { const b = document.body.appendChild(document.createElement('button')); b.id = id; b.textContent = id; b.style.cssText = 'position:fixed;z-index:2147483000;width:180px;height:60px;font:24px sans-serif;' + css; b.onclick = () => got.push(id); };
    add('Overhead', 'left:200px;top:60px');
    addEventListener('mousedown', (e) => { if ((e.target as Element).localName === 'canvas') got.push('game'); });
  });
  const mode = () => page.evaluate(() => (window.__tab2vr.report() as { pointer: { mode: string } }).pointer.mode), got = () => page.evaluate(() => (window as unknown as { __got: string[] }).__got.filter((g) => g !== 'game'));
  await expect.poll(() => channel(page)).toBe('keys');
  await expect.poll(mode).toBe('hud');
  const overhead = page.locator('#Overhead'), wait = (ms: number) => page.waitForTimeout(ms);
  await aimAt(page, overhead);
  await wait(400);
  await button(page, 'trigger', 1);
  await wait(150);
  expect(await keys(page), 'the game does not see it').toEqual([]);
  await button(page, 'trigger', 0);
  await expect.poll(got).toEqual(['Overhead']);
  // The trigger was pulled for the game, and the hand comes to the button after that.
  await aim(page, 700, 420);
  await wait(200);
  await button(page, 'trigger', 1);
  await wait(150);
  await aimAt(page, overhead);
  await wait(300);
  await button(page, 'trigger', 0);
  await button(page, 'trigger', 1);
  await wait(150);
  await button(page, 'trigger', 0);
  await wait(200);
  expect(await got()).toEqual(['Overhead']);
});
