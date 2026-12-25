import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames } from './helpers';

const screen = (page: Page) => page.evaluate(() => (window.__tab2vr.report() as { menuScreen: { state: string; texts: number; updateMs: number } }).menuScreen);
const cyan = async (page: Page) => (await eyes(page, 'cyan')).left.count;
const errors = (page: Page) => page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /error|no menu/i.test(l) && !/GL error: 0/.test(l)));

/** A site that has a profile, which only says that its picture is found out: the test scene stands in for it. */
const PROFILED = 'https://old-london-bridge-1600.denis-shiryaev.chatgpt.site/';

async function open(page: Page, query: string, at = '/'): Promise<void> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto(at + '?' + query);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
}

for (const three of ['three', 'three-r150']) {
  test(`${three}: the page's menu is on a screen in VR`, async ({ page }, info) => {
    await open(page, `three=${three}&ui=menu`);
    await enterVr(page);
    await expect.poll(() => cyan(page)).toBeGreaterThan(200);
    await info.attach('menu', { body: await page.screenshot(), contentType: 'image/png' });
    const { left, right } = await eyes(page, 'cyan');
    expect(right.count).toBeGreaterThan(200);
    expect(left.x, 'the screen has depth').toBeGreaterThan(right.x);
    expect((await eyes(page, 'red')).left.count, 'the world is still there').toBeGreaterThan(20);

    // Looking away and staying there brings the screen along.
    await page.evaluate(() => { window.__xrDevice.quaternion.set(0, Math.sin(0.9), 0, Math.cos(0.9)); });
    await expect.poll(async () => { const e = (await eyes(page, 'cyan')).left; return e.count > 200 && Math.abs(e.x - left.x) < 0.1; }).toBe(true);

    await page.keyboard.press('Alt+m');
    await expect.poll(() => cyan(page)).toBe(0);
    expect(await errors(page)).toEqual([]);
  });
}

test('HUD text shows up only when turned on', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tab2vr.settings', '{"hud":false}'));
  await open(page, 'ui=hud');
  await enterVr(page);
  // The click on "Enter VR" counts as mouse movement, which shows everything for a while. Until the page has been read there is nothing, either.
  await expect.poll(async () => (await screen(page)).updateMs).toBeGreaterThan(0);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toMatchObject({ state: 'empty', texts: 0 });
  await expect.poll(() => cyan(page), { message: 'also when that was read before the first update', timeout: 10_000 }).toBe(0);
  await page.keyboard.press('Alt+u');
  await expect.poll(() => cyan(page)).toBeGreaterThan(200);
  expect(await screen(page)).toMatchObject({ state: 'hud', texts: 1 });
});

test('a number of the HUD keeps up with a page that is slow to read', async ({ page }, info) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { shown: number }, { fillText } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.fillText = function (...a) { const n = /^(\d+) KM\/H$/.exec(a[0]); if (n) seen.shown = +n[1]!; return fillText.apply(this, a); };
  });
  await open(page, 'ui=hud');
  await page.evaluate(() => {
    const big = document.createElement('div'), speed = document.createElement('div');
    big.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden';
    big.innerHTML = '<p><b>a</b><i>b</i></p>'.repeat(1500);
    speed.style.cssText = 'position:fixed;right:20px;bottom:20px;font:24px sans-serif;color:#fff;text-transform:uppercase';
    document.body.append(speed, big);
    let n = 0;
    const next = () => { speed.textContent = `${++n} km/h`; };
    next(); setInterval(next, 50);
    const busy = () => { const t = performance.now(); while (performance.now() - t < 25); requestAnimationFrame(busy); };
    busy();
  });
  await enterVrByKey(page);
  await expect.poll(() => screen(page), { timeout: 15_000 }).toMatchObject({ state: 'hud' });
  const lag = () => page.evaluate(() => (parseInt(document.body.innerText.match(/(\d+) KM\/H/)![1]!) - (window as unknown as { shown: number }).shown) * 50);
  await page.waitForTimeout(2000);
  const lags: number[] = [];
  for (let i = 0; i < 25; i++) { lags.push(await lag()); await page.waitForTimeout(130); }
  lags.sort((a, b) => a - b);
  await info.attach('lag', { body: JSON.stringify(lags), contentType: 'application/json' });
  expect(lags[12], 'ms, half of the time').toBeLessThan(600);
  expect(await errors(page)).toEqual([]);
});

test('leaves out hidden, clipped and fading text', async ({ page }) => {
  await open(page, 'ui=menu');
  await page.keyboard.press('Alt+h');
  await enterVrByKey(page);
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu', texts: 1 });
});

test('a page that loads its scene after the start of VR gets its menu and the pictures of the controllers, too', async ({ page }) => {
  await open(page, 'ui=menu&loads');
  await page.keyboard.press('Alt+h'); // our own row would count as text of the menu
  await enterVrByKey(page);
  await expect.poll(() => page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /no menu screen in VR/.test(l)).length)).toBe(1);
  await page.waitForTimeout(2500);
  await page.evaluate(() => dispatchEvent(new Event('fixture:loaded')));
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu', texts: 1 });
  const lines = await page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /no menu screen|no pictures of the controllers|menu screen ready/.test(l)).map((l) => l.replace(/^.*?(no|menu) /, '$1 ').slice(0, 24)));
  expect(lines.sort(), 'each is told once').toEqual(['menu screen ready', 'no menu screen in VR yet', 'no pictures of the contr']);
});

test('settings: open from the controller, apply, survive a reload', async ({ page }, info) => {
  await open(page, 'ui=menu');
  await enterVr(page);
  const stick = (v: number) => page.evaluate((x) => window.__xrDevice.controllers.right!.updateButtonValue('thumbstick', x), v);
  await stick(1);
  await expect(page.getByRole('button', { name: 'Restart VR' })).toBeVisible();
  await stick(0);
  await expect.poll(async () => (await screen(page)).texts).toBeGreaterThan(30);
  await expect.poll(() => cyan(page), 'the page is hidden behind the settings').toBe(0);
  await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });

  await page.getByLabel('Resolution').fill('0.5');
  await page.getByRole('button', { name: '1 of 2' }).click();
  await page.getByLabel('Shadows', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Restart VR' }).click();
  await expect.poll(() => page.evaluate(() => window.__tab2vr.xrInfo!.scale)).toBe(0.5); // the emulator's buffer itself has a fixed size
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(true);
  expect(await errors(page)).toEqual([]);

  await page.reload();
  const settings = () => page.evaluate(() => window.__tab2vr.settings);
  expect(await settings()).toMatchObject({ framebufferScale: 0.5, shadowEvery: 2, shadows: false });
  await page.keyboard.press('Alt+s');
  await page.getByRole('button', { name: 'Defaults' }).click();
  expect(await settings()).toMatchObject({ framebufferScale: 1, shadowEvery: 1, shadows: true });
});

test('a menu taller than the window is shrunk to fit it, only in VR', async ({ page }) => {
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => { document.body.insertAdjacentHTML('beforeend', `<div id="tall" style="position:fixed;inset:0;overflow:auto;font-size:30px;z-index:1000">
      ${'<p style="margin:0;height:90px">Item</p>'.repeat(10)}<button id="last" aria-selected="true">Last</button></div>`); });
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await page.evaluate(() => { (window.__tab2vr as unknown as { ui: { page: { fitMenus: string } } }).ui.page.fitMenus = '#tall'; });
  const tall = () => page.evaluate(() => { const e = document.querySelector<HTMLElement>('#tall')!; return { over: e.scrollHeight - e.clientHeight, zoom: e.style.zoom, last: document.querySelector('#last')!.getBoundingClientRect().bottom <= innerHeight }; });
  expect(await tall()).toMatchObject({ zoom: '', last: false });
  await enterVrByKey(page);
  await expect.poll(tall).toMatchObject({ last: true });
  const zoom = +(await tall()).zoom;
  expect(zoom).toBeGreaterThan(0.65);
  await page.evaluate(() => { for (const p of [...document.querySelectorAll('#tall p')].slice(4)) p.remove(); });
  await expect.poll(async () => (await tall()).zoom, 'full size again when there is less in it').toBe('');
  await page.keyboard.press('Alt+x');
  await expect.poll(async () => (await tall()).zoom).toBe('');
  expect(await errors(page)).toEqual([]);
});

test('a panel with settings at the side is a menu, a volume slider in the HUD is not', async ({ page }) => {
  await page.addInitScript(() => {
    const text = '<span style="font-size:24px;color:#fff">';
    addEventListener('DOMContentLoaded', () => { document.body.insertAdjacentHTML('beforeend', `
      <div id="panel" hidden style="position:fixed;right:0;top:0;width:260px;z-index:1000">${text}Seat</span><br><input type="range"><br><button>Done</button></div>
      <div id="hud" style="position:fixed;left:0;bottom:0;width:260px;z-index:1000">${text}Speed 80</span><br><input type="range"><button>Mute</button></div>`); });
  });
  await open(page, '');
  await enterVrByKey(page);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toMatchObject({ state: 'hud' });
  const show = (open: boolean) => page.evaluate((v) => { document.querySelector<HTMLElement>('#panel')!.hidden = !v; }, open);
  await show(true);
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  await show(false);
  await expect.poll(() => screen(page)).toMatchObject({ state: 'hud' });
  expect(await errors(page)).toEqual([]);
});

test('a page that says twice that it is ready gets one panel', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', (e) => { if (e.isTrusted) setTimeout(() => document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }))); }));
  await open(page, '');
  await expect(page.locator('tab2vr-panel')).toHaveCount(1);
  await enterVrByKey(page);
  expect(await errors(page)).toEqual([]);
});

test('a drawing whose colours are in the styles of the page has them in VR', async ({ page }) => {
  await open(page, 'ui=menu');
  await enterVrByKey(page);
  await expect.poll(() => cyan(page), 'the menu').toBeGreaterThan(200);
  await page.waitForTimeout(500);
  const before = await cyan(page);
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', `<style>#wing { position: fixed; z-index: 1; left: 40px; top: 300px } #wing .in { fill: #0ff } #wing .out { opacity: 0 } @keyframes come { from { opacity: 0 } } #wing g { animation: come .5s }</style>
    <svg id="wing" width="200" height="200" viewBox="0 0 10 10"><defs><clipPath id="round"><circle cx="5" cy="5" r="5"/></clipPath><rect id="part" width="10" height="10"/></defs>
      <g class="in" clip-path="url(#round)"><use href="#part"/></g><rect class="out" width="10" height="10"/></svg>`));
  await expect.poll(() => cyan(page)).toBeGreaterThan(before + 200);
  await page.waitForTimeout(700);
  expect(await cyan(page), 'and keeps them').toBeGreaterThan(before + 200);
  expect(await errors(page)).toEqual([]);
});

test('a map in a round button is not hidden by the colour of the button', async ({ page }) => {
  await open(page, 'ui=menu');
  await enterVrByKey(page);
  await expect.poll(() => cyan(page), 'the menu').toBeGreaterThan(200);
  await page.waitForTimeout(500);
  const before = await cyan(page);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<button id="city" style="position:fixed;z-index:1;left:40px;top:300px;width:200px;height:200px;padding:0;border:3px solid #fff;border-radius:50%;overflow:hidden;background:#dcd8cc"><canvas width="400" height="400" style="width:100%;height:100%;display:block"></canvas></button>');
    const g = document.querySelector<HTMLCanvasElement>('#city canvas')!.getContext('2d')!;
    setInterval(() => { g.fillStyle = '#0ff'; g.fillRect(0, 0, 400, 400); }, 66);
  });
  await expect.poll(() => cyan(page)).toBeGreaterThan(before + 200);
  expect(await errors(page)).toEqual([]);
});

test('an icon from the common set of the page is in VR, too', async ({ page }) => {
  await open(page, 'ui=menu');
  await enterVrByKey(page);
  await expect.poll(() => cyan(page), 'the menu').toBeGreaterThan(200);
  await page.waitForTimeout(500);
  const before = await cyan(page);
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="paint"><stop stop-color="#0ff"/></linearGradient></defs><symbol id="wings" viewBox="0 0 10 10"><rect width="10" height="10" fill="url(#paint)"/></symbol></svg>
    <svg id="icon" width="200" height="200" style="position:fixed;z-index:1;left:40px;top:300px"><use href="#wings"/></svg>`));
  await expect.poll(() => cyan(page)).toBeGreaterThan(before + 200);
  expect(await errors(page)).toEqual([]);
});

for (const at of ['/', PROFILED]) test(`digits that a page draws itself, each from one outline used several times, are in VR while they change: ${at === PROFILED ? 'a profile that says nothing of the HUD' : 'no profile'}`, async ({ page, baseURL }) => {
  await page.route(PROFILED + '**', async (route) => route.fulfill({ response: await route.fetch({ url: baseURL + '/' + route.request().url().slice(PROFILED.length) }) }));
  await open(page, 'ui=menu', at);
  expect(await page.evaluate(() => (window.__tab2vr as unknown as { own: unknown }).own !== null)).toBe(at === PROFILED);
  await enterVrByKey(page);
  await expect.poll(() => cyan(page), 'the menu').toBeGreaterThan(200);
  await page.waitForTimeout(500);
  const before = await cyan(page);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<b id="speed" style="position:fixed;z-index:1;left:40px;top:300px"></b>');
    let n = 0;
    setInterval(() => {
      const id = `d${++n}`; // the outline is under what it is moved by, and its colour comes from where it is used
      document.getElementById('speed')!.innerHTML = `<svg width="200" height="200" viewBox="0 0 80 80" aria-hidden="true"><defs><path id="${id}" d="M-40 0H0V${60 + n % 20}H-40z" fill-rule="evenodd"/><linearGradient id="${id}face"><stop stop-color="#0ff"/></linearGradient></defs>
        <g stroke-linejoin="round"><use href="#${id}" x="60" y="3" fill="#200" stroke="#100" stroke-width="5"/><use href="#${id}" x="60" fill="url(#${id}face)"/></g></svg>`;
    }, 60);
  });
  await expect.poll(() => cyan(page)).toBeGreaterThan(before + 200);
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(150); expect(await cyan(page), 'and they stay').toBeGreaterThan(before + 200); }
  expect(await errors(page)).toEqual([]);
});

test('a choice at the side is a menu, a switch of two is not', async ({ page }) => {
  await open(page, 'ui=none');
  await enterVrByKey(page);
  const show = (names: string[]) => page.evaluate((names) => {
    document.getElementById('choice')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div id="choice" style="position:fixed;left:10px;top:200px;pointer-events:none">${names.map((n) => `<label style="display:block;pointer-events:auto"><input type="radio" name="side" style="opacity:0;position:absolute">${n}</label>`).join('')}</div>`);
  }, names);
  await show(['Slow', 'Fast']);
  await expect.poll(() => screen(page)).toMatchObject({ state: 'hud', texts: 2 });
  await show(['White', 'Black', 'Neither']);
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  expect(await errors(page)).toEqual([]);
});

test('a menu at the side is a menu, buttons of the HUD are not', async ({ page }) => {
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => { document.body.insertAdjacentHTML('beforeend', `
      <div style="position:fixed;left:0;top:0;z-index:1000;font-size:24px;color:#fff"><button id="go" hidden>Start the raid</button><br><button>Camera</button><button>Lights</button><button>Horn</button><p>Speed 80</p></div>`); });
  });
  await open(page, '');
  await enterVrByKey(page);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toMatchObject({ state: 'hud' });
  await page.evaluate(() => { document.querySelector<HTMLElement>('#go')!.hidden = false; });
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  expect(await errors(page)).toEqual([]);
});

test('a list of large buttons at the side is a menu while the keys choose from it, small tools are not', async ({ page }) => {
  await open(page, 'ui=none');
  await enterVrByKey(page);
  const show = (height: number, focus: boolean) => page.evaluate(([height, focus]) => {
    document.getElementById('list')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div id="list" style="position:fixed;left:10px;top:120px">${['Route', 'Missions', 'Weather', 'Garage', 'Records', 'Sound'].map((n) => `<button style="display:block;height:${height}px;padding:0">${n}</button>`).join('')}</div>`);
    if (focus) document.querySelector<HTMLElement>('#list button')!.focus();
  }, [height, focus] as const);
  await show(24, true);
  await expect.poll(() => screen(page)).toMatchObject({ state: 'hud' });
  await show(50, false);
  await page.waitForTimeout(600);
  expect(await screen(page)).toMatchObject({ state: 'hud' });
  await show(50, true);
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  expect(await errors(page)).toEqual([]);
});

test('a result right on the picture is a menu when the page puts the keys on "Ride again", a row of tools that was clicked is not', async ({ page }) => {
  await open(page, 'ui=none');
  await enterVrByKey(page);
  const show = (words: string[]) => page.evaluate((words) => {
    document.getElementById('row')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div id="row" style="position:fixed;left:40px;bottom:60px;z-index:1000">${words.map((n) => `<button style="height:30px">${n}</button>`).join('')}</div>`);
  }, words);
  await show(['Restart', 'Camera', 'Sound']);
  await page.locator('#row button').first().click();
  await page.waitForTimeout(3600); // for 3 s after the mouse has moved everything is shown, as in a menu
  expect(await screen(page)).toMatchObject({ state: 'hud' });
  await show(['Ride again', 'Records', 'Menu']);
  await page.waitForTimeout(600);
  expect(await screen(page)).toMatchObject({ state: 'hud' });
  await page.keyboard.press('Shift');
  await page.evaluate(() => document.querySelector<HTMLElement>('#row button')!.focus());
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  expect(await errors(page)).toEqual([]);
});

test('a button that starts the game is known behind the key that is drawn on it', async ({ page }) => {
  await open(page, 'ui=none');
  await enterVrByKey(page);
  const show = (first: string) => page.evaluate((first) => {
    document.getElementById('row')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div id="row" style="position:fixed;left:40px;bottom:60px;z-index:1000">${[first, 'Taipei', 'Hong Kong'].map((n) => `<button style="height:30px">${n}</button>`).join('')}</div>`);
  }, first);
  await show('<kbd>A</kbd>Horn');
  await page.waitForTimeout(600);
  expect(await screen(page)).toMatchObject({ state: 'hud' });
  await show('<kbd><i>A</i></kbd>Start from here');
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  expect(await errors(page)).toEqual([]);
});

test('two large buttons at the side are a menu if one of them starts the game', async ({ page }) => {
  await page.addInitScript(() => {
    const button = 'style="display:block;width:410px;height:70px"';
    addEventListener('DOMContentLoaded', () => { document.body.insertAdjacentHTML('beforeend', `
      <div style="position:fixed;left:40px;top:300px;z-index:1000;font-size:24px;color:#fff"><button id="first" ${button}>Lights</button><button ${button}>Watch a demo</button><p>Speed 80</p></div>`); });
  });
  await open(page, '');
  await enterVrByKey(page);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toMatchObject({ state: 'hud' });
  await page.evaluate(() => { document.querySelector('#first')!.textContent = 'Играть'; });
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  await page.evaluate(() => { document.querySelector<HTMLElement>('#first')!.style.cssText = 'display:block;width:60px;height:30px'; });
  await expect.poll(() => screen(page)).toMatchObject({ state: 'hud' });
  expect(await errors(page)).toEqual([]);
});

test('a title at the side with two buttons in a row is a menu if one of them starts the game', async ({ page }) => {
  await page.addInitScript(() => {
    const button = 'style="width:180px;height:56px"';
    addEventListener('DOMContentLoaded', () => { document.body.insertAdjacentHTML('beforeend', `
      <div id="title" style="position:fixed;left:77px;top:250px;width:550px;height:410px;z-index:1000;font-size:24px;color:#fff"><h1>Rally</h1><div style="display:flex;gap:12px"><button id="first" ${button}>Lights</button><button ${button}>Watch a demo</button></div></div>`); });
  });
  await open(page, '');
  await enterVrByKey(page);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toMatchObject({ state: 'hud' });
  await page.evaluate(() => { document.querySelector('#first')!.textContent = 'Start the stage'; });
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  // As small as a row of tools, or a part of the HUD that lets the mouse through to the game.
  await page.evaluate(() => { document.querySelector<HTMLElement>('#title')!.style.height = '120px'; });
  await expect.poll(() => screen(page)).toMatchObject({ state: 'hud' });
  await page.evaluate(() => { document.querySelector<HTMLElement>('#title')!.style.cssText += ';height:410px;pointer-events:none'; for (const b of document.querySelectorAll<HTMLElement>('#title button')) b.style.pointerEvents = 'auto'; });
  await page.waitForTimeout(800);
  expect(await screen(page)).toMatchObject({ state: 'hud' });
  expect(await errors(page)).toEqual([]);
});

test('arrows to choose with and a button that takes the choice are a menu, arrows alone are not', async ({ page }) => {
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => { document.body.insertAdjacentHTML('beforeend', `
      <div style="position:fixed;left:10px;bottom:10px;z-index:1000;font-size:24px;color:#fff"><button aria-label="Previous car">❮</button><button id="next" aria-label="Next car">❯</button><button id="take">Lights</button><p>Speed 80</p></div>`); });
  });
  await open(page, '');
  await enterVrByKey(page);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toMatchObject({ state: 'hud' });
  await page.evaluate(() => { document.querySelector('#take')!.textContent = 'RACE ❯'; });
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu' });
  await page.evaluate(() => { document.querySelector<HTMLElement>('#next')!.hidden = true; });
  await expect.poll(() => screen(page)).toMatchObject({ state: 'hud' });
  expect(await errors(page)).toEqual([]);
});

async function enterVrByKey(page: Page): Promise<void> {
  await page.keyboard.press('Alt+v');
  await expect.poll(() => page.evaluate(() => window.__tab2vr.frameStats.frames)).toBeGreaterThan(10);
}

test('a key that hangs on a button is seen, and has the name of what presses it while the page has the mouse', async ({ page }) => {
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => { document.body.insertAdjacentHTML('beforeend', `<style>.cap[data-key]::before{content:attr(data-key);display:inline-block;min-width:18px;margin-right:9px;padding:1px 7px;border:1px solid #fff;border-radius:4px;background:#333;font:700 12px/18px sans-serif}
      .icon::before{content:"\\e001"}.far::after{content:"New";position:absolute;right:0}</style><div id="told" style="position:fixed;left:0;right:0;top:300px;text-align:center;color:#fff;font:24px sans-serif">
      <button class="cap" data-key="Space">Respawn</button><button aria-keyshortcuts="Space Enter"><small>SPACE</small> <span>Skip</span></button><p class="icon">Map</p><p class="far">Shop</p></div>`); });
  });
  await open(page, 'ui=none');
  await page.evaluate(() => {
    const { ui } = window.__tab2vr as unknown as { ui: { hints: { constructor: new (p: object) => unknown }; setControls: () => void } };
    ui.setControls = () => {};
    ui.hints = new ui.hints.constructor({ keys: { x: 'Space' } }) as typeof ui.hints;
  });
  await enterVr(page);
  const drawn = () => page.evaluate(() => {
    const { ui } = window.__tab2vr as unknown as { ui: { drawn: string } };
    return ui.drawn ? (JSON.parse(ui.drawn) as [0, 0, 0, 0, { items: Array<{ text: string; x: number; w: number; own: boolean }>; boxes: Array<{ kind: string; x: number; w: number }> }])[4] : { items: [], boxes: [] };
  });
  const words = async () => (await drawn()).items.filter((i) => !i.own).map((i) => i.text).sort().join(' ');
  await expect.poll(words, 'the ray presses it').toBe('Map Respawn SPACE Shop Skip Space');
  const { items, boxes } = await drawn(), key = items.find((i) => i.text === 'Space')!, name = items.find((i) => i.text === 'Respawn')!, button = boxes.find((b) => b.kind === 'button' && b.x <= key.x && b.x + b.w >= name.x + name.w);
  expect(name.x - key.x - key.w, 'in front of the word: its padding, edge and margin').toBeGreaterThan(12);
  expect(name.x - key.x - key.w).toBeLessThan(22);
  expect(button, 'both are on the button').toBeTruthy();
  await page.evaluate(() => { Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => document.body }); document.querySelector('#told p')!.textContent = 'Maps'; });
  await expect.poll(words, 'nothing but the button of the controller does').toBe('Maps Respawn Shop Skip X X');
  expect(await errors(page)).toEqual([]);
});

test('hints of the page name the buttons of the controllers, on the screen in VR only', async ({ page }, info) => {
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => { document.body.insertAdjacentHTML('beforeend', `<div id="hints" style="position:fixed;left:0;right:0;top:300px;text-align:center;color:#fff;font:24px sans-serif">
      <p aria-selected="true"><span class="hud-key">LMB</span> <span id="what">Shoot</span></p><p id="line">Space to climb</p><p>East <span>E</span></p>
      <p style="width:150px;margin:auto">Hold E at the bus for 4 seconds to fit it</p><button>Start <kbd>E</kbd></button></div>`); });
  });
  await open(page, 'ui=none');
  await page.evaluate(() => {
    const { ui } = window.__tab2vr as unknown as { ui: { hints: { constructor: new (p: object) => unknown }; setControls: () => void } };
    ui.setControls = () => {}; // the page has no profile: what is found out about it must not replace these
    ui.hints = new ui.hints.constructor({ keys: { a: 'KeyE', 'right-trigger': 'Mouse0', 'right-stick-up': 'Space' } }) as typeof ui.hints;
  });
  const before = await page.locator('#hints').innerHTML();
  await enterVr(page);
  const texts = () => page.evaluate(() => {
    const { ui } = window.__tab2vr as unknown as { ui: { drawn: string } };
    return ui.drawn ? (JSON.parse(ui.drawn) as [0, 0, 0, 0, { items: Array<{ text: string; x: number; w: number; own: boolean }> }])[4].items.filter((i) => !i.own) : [];
  });
  await expect.poll(async () => (await texts()).map((i) => i.text).join(' ')).toBe('Right trigger Shoot Right stick ↑ to climb East E Hold A at the bus for 4 seconds to fit it Start E');
  const [name, what] = await texts();
  expect(what!.x, 'room for the longer name').toBeGreaterThanOrEqual(name!.x + name!.w);
  await info.attach('hints', { body: await page.screenshot(), contentType: 'image/png' });
  expect(await page.locator('#hints').innerHTML()).toBe(before);
  expect(await errors(page)).toEqual([]);
});

test('a counter that changes while the page is read, or a list written anew, does not take the rest of the page away', async ({ page }) => {
  await open(page, 'ui=menu');
  await page.evaluate(() => {
    const row = (i: number) => `<div><span>row ${i} </span><b>${Math.random().toFixed(3)}</b></div>`;
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:0;top:0;width:300px;font:8px/9px sans-serif;color:#fff';
    box.innerHTML = '<section id="list"></section><p id="count">0</p><p>the last words</p>';
    document.body.append(box);
    const write = () => { document.querySelector('#list')!.innerHTML = Array.from({ length: 60 }, (_, i) => row(i)).join(''); document.querySelector('#count')!.textContent = String(performance.now()); };
    const { port1, port2 } = new MessageChannel(); // more often than any piece of the reading
    port1.onmessage = () => { write(); setTimeout(() => port2.postMessage(0), 1); };
    write(); port2.postMessage(0);
  });
  await enterVr(page);
  const read = () => page.evaluate(() => {
    const { ui } = window.__tab2vr as unknown as { ui: { looks: number; last: { items: Array<{ text: string }> } | null } }, texts = ui.last?.items.map((i) => i.text) ?? [];
    return { looks: ui.looks, last: texts.filter((t) => t === 'the last words').length, rows: texts.filter((t) => /^row 59/.test(t)).length };
  });
  await expect.poll(async () => (await read()).last, { timeout: 15_000 }).toBe(1);
  const seen = new Map<number, string>();
  while (seen.size < 8) { const { looks, last, rows } = await read(); seen.set(looks, `${last} ${rows}`); await page.waitForTimeout(20); }
  expect([...new Set(seen.values())], 'every look finds each of them once').toEqual(['1 1']);
  expect(await errors(page)).toEqual([]);
});
