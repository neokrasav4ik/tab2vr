import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames, xrFrames } from './helpers';

// Getting into VR and out of it when something goes wrong on the way.
interface Win { __sessions: XRSession[]; __ended: number; __answer?: () => void }
const presenting = (page: Page) => page.evaluate(() => window.__tab2vr.presenting);
const log = (page: Page) => page.evaluate(() => window.__tab2vr.log.lines.join('\n'));
const status = (page: Page) => page.locator('.bar > span').innerText();
const enter = (page: Page) => page.getByRole('button', { name: 'Enter VR' });
const canvas = (page: Page) => page.evaluate(() => { const c = document.querySelector('canvas')!; return [c.width, c.height]; });
const ended = (page: Page) => page.evaluate(() => (window as unknown as Win).__ended);

async function open(page: Page, query = ''): Promise<string[]> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript(() => {
    const w = window as unknown as Win;
    w.__sessions = [];
    w.__ended = 0;
    const xr = navigator.xr!, original = xr.requestSession.bind(xr);
    xr.requestSession = async (...args) => {
      const s = await original(...args);
      w.__sessions.push(s);
      s.addEventListener('end', () => { w.__ended++; });
      return s;
    };
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?' + query);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  return errors;
}

async function worksAgain(page: Page, size: number[]): Promise<void> {
  await expect(enter(page)).toBeEnabled();
  expect(await presenting(page)).toBe(false);
  expect(await canvas(page), 'the canvas has its size').toEqual(size);
  const n = await frames(page);
  await expect.poll(() => frames(page), 'the page runs').toBeGreaterThan(n + 5);
  await enterVr(page);
  expect((await eyes(page, 'red')).right.count).toBeGreaterThan(100);
}

test('the headset does not answer: the button works again, a late session is closed', async ({ page }) => {
  const errors = await open(page), size = await canvas(page);
  await page.evaluate(() => {
    window.__tab2vr.limits.session = 300;
    const xr = navigator.xr!, original = xr.requestSession;
    xr.requestSession = async (...args) => {
      xr.requestSession = original;
      await new Promise<void>((r) => { (window as unknown as Win).__answer = r; });
      return original(...args);
    };
  });
  await enter(page).click();
  await expect(enter(page)).toBeVisible();
  await expect.poll(() => log(page)).toContain('no answer in 0.3 s');
  expect(await status(page)).toContain('the headset did not let the page in');
  await page.evaluate(() => (window as unknown as Win).__answer!());
  await expect.poll(() => ended(page), 'nobody needs it any more').toBe(1);
  expect(await presenting(page)).toBe(false);
  await page.evaluate(() => { window.__tab2vr.limits.session = 40_000; });
  await worksAgain(page, size);
  expect(errors).toEqual([]);
});

test('starting VR can be cancelled, but not by a double click', async ({ page }) => {
  const errors = await open(page), size = await canvas(page);
  await page.evaluate(() => {
    const xr = navigator.xr!, original = xr.requestSession;
    xr.requestSession = (...args) => { xr.requestSession = original; void args; return new Promise(() => {}); };
  });
  await enter(page).dblclick();
  const cancel = page.getByRole('button', { name: 'Cancel', exact: true });
  await expect(cancel).toBeVisible();
  await page.waitForTimeout(1100);
  await expect(cancel).toBeVisible();
  await cancel.click();
  await expect.poll(() => status(page)).toContain('VR start cancelled');
  await worksAgain(page, size);
  expect(errors).toEqual([]);
});

for (const [name, late] of [['never', false], ['too late', true]] as const) {
  test(`three.js gets its reference space ${name}: out of VR, and the next try works`, async ({ page }) => {
    const errors = await open(page), size = await canvas(page);
    await page.evaluate((answer) => {
      window.__tab2vr.limits.connect = 400;
      const xr = navigator.xr!, original = xr.requestSession;
      xr.requestSession = async (...args) => {
        xr.requestSession = original;
        const s = await original(...args), get = s.requestReferenceSpace.bind(s);
        s.requestReferenceSpace = async (type: XRReferenceSpaceType) => {
          if (type === 'local') await new Promise<void>((r) => { if (answer) setTimeout(r, 1200); });
          return get(type) as never;
        };
        return s;
      };
    }, late);
    await enter(page).click();
    await expect.poll(() => log(page)).toContain('could not connect in 0.4 s');
    await page.waitForTimeout(1500);
    expect(await ended(page), 'the session is closed').toBe(1);
    await page.evaluate(() => { window.__tab2vr.limits.connect = 15_000; });
    await worksAgain(page, size);
    expect(errors).toEqual([]);
  });
}

test('the headset ends the session while it starts', async ({ page }) => {
  const errors = await open(page), size = await canvas(page);
  await page.evaluate(() => {
    const xr = navigator.xr!, original = xr.requestSession;
    xr.requestSession = async (...args) => {
      xr.requestSession = original;
      const s = await original(...args), get = s.requestReferenceSpace.bind(s);
      s.requestReferenceSpace = async (type: XRReferenceSpaceType) => { const space = await get(type); await s.end(); return space as never; };
      return s;
    };
  });
  await enter(page).click();
  await expect.poll(() => log(page)).toContain('could not enter VR');
  await worksAgain(page, size);
  expect(errors).toEqual([]);
});

test('leaving goes on when one step of it fails, and the log says who ended the session', async ({ page }) => {
  const errors = await open(page), size = await canvas(page);
  await enterVr(page);
  await page.evaluate(() => { (window.__tab2vr as unknown as { ui: { stop(): void } }).ui.stop = function (this: object) { delete (this as { stop?: unknown }).stop; throw new Error('broken'); }; });
  await page.evaluate(() => (window as unknown as Win).__sessions[0]!.end());
  await expect(enter(page)).toBeVisible();
  expect(await log(page)).toContain('leaving VR: menu screen: broken');
  expect(await log(page)).toContain('VR off (ended by the headset or the browser)');
  await worksAgain(page, size);
  await page.keyboard.press('Alt+x');
  await expect.poll(() => log(page)).toContain('VR off (exit pressed)');
  expect(errors).toEqual([]);
});

test('a page that is closed lets go of the headset, also while VR is starting', async ({ page }) => {
  await open(page);
  await enterVr(page);
  await page.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
  await expect.poll(() => ended(page)).toBe(1);
  await expect.poll(() => log(page)).toContain('VR off (the page is closed)');
  await page.evaluate(() => {
    const xr = navigator.xr!, original = xr.requestSession;
    xr.requestSession = async (...args) => { xr.requestSession = original; await new Promise<void>((r) => { (window as unknown as Win).__answer = r; }); return original(...args); };
  });
  await enter(page).click();
  await expect.poll(() => page.evaluate(() => !!(window as unknown as Win).__answer)).toBe(true);
  await page.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide')); (window as unknown as Win).__answer!(); });
  await expect.poll(() => ended(page)).toBe(2);
  expect(await presenting(page)).toBe(false);
});

for (const mode of ['raf', 'animloop', 'composer', 'r3f']) {
  test(`${mode}: in and out ten times`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = await open(page, 'mode=' + mode), size = await canvas(page);
    for (let i = 1; i <= 10; i++) {
      await enter(page).click();
      await expect.poll(() => xrFrames(page)).toBeGreaterThan(3);
      await page.getByRole('button', { name: 'Exit VR' }).click();
      await expect(enter(page)).toBeVisible();
      expect(await ended(page)).toBe(i);
    }
    expect(await page.evaluate(() => window.__fixture!.connected)).toBe(10);
    expect((await log(page)).split('\n').filter((l) => /error|leaving VR/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
    await worksAgain(page, size);
    expect(errors).toEqual([]);
  });
}

test('out of memory: the panel says what to do, even if it was hidden, until the next try', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Alt+h');
  await page.evaluate(() => { setTimeout(() => { throw new RangeError('Array buffer allocation failed'); }); });
  await expect.poll(() => status(page)).toContain('paging file');
  await page.evaluate(() => window.__tab2vr.log.info('something else'));
  expect(await status(page)).toContain('paging file');
  await enterVr(page);
  expect(await status(page)).not.toContain('paging file');
});

test('WebGL context lost in VR: out of it, with an explanation', async ({ page }) => {
  await open(page);
  await enterVr(page);
  await page.evaluate(() => {
    const { renderer } = (window.__tab2vr as unknown as { views: Array<{ renderer: { getContext(): WebGL2RenderingContext } }> }).views[0]!;
    renderer.getContext().getExtension('WEBGL_lose_context')!.loseContext();
  });
  await expect.poll(() => presenting(page)).toBe(false);
  await expect.poll(() => status(page)).toContain('paging file');
  expect(await log(page)).toContain('VR off (WebGL context lost)');
});

test('the hidden panel tells how to get it back', async ({ page }) => {
  await open(page);
  const hint = page.locator('.hint');
  await expect(hint).toBeHidden();
  await page.getByRole('button', { name: '×' }).click();
  await expect(enter(page)).toBeHidden();
  await expect(hint).toContainText('Alt+H shows it again');
  await expect(hint, 'and does not stay in the way').toBeHidden({ timeout: 9000 });
  await page.keyboard.press('Alt+h');
  await expect(enter(page)).toBeVisible();

  await enterVr(page);
  await page.getByRole('button', { name: '×' }).click();
  await expect(hint, 'in VR there is another one').toBeHidden();
  await page.keyboard.press('Alt+x');
  await expect.poll(() => presenting(page)).toBe(false);
  await expect(enter(page)).toBeHidden();
  await page.keyboard.press('Alt+h');
  await expect(enter(page)).toBeVisible();
});
