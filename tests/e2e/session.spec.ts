import { expect, test, type Page } from '@playwright/test';
import { button, enterVr, eyes, frames, xrFrames } from './helpers';

// Getting into VR and out of it when something goes wrong on the way.
interface Win { __sessions: XRSession[]; __ended: number; __answer?: () => void }
const presenting = (page: Page) => page.evaluate(() => window.__tab2vr.presenting);
const log = (page: Page) => page.evaluate(() => window.__tab2vr.log.lines.join('\n'));
const status = (page: Page) => page.locator('.bar span').innerText();
const enter = (page: Page) => page.getByRole('button', { name: 'Enter VR' });
const canvas = (page: Page) => page.evaluate(() => { const c = document.querySelector('canvas')!; return [c.width, c.height]; });
const ended = (page: Page) => page.evaluate(() => (window as unknown as Win).__ended);

async function open(page: Page, query = '', layers?: { method: boolean }): Promise<string[]> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  if (layers) await page.addInitScript(withLayers, layers.method);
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

// An old three.js breaks off when a session ends that has not fully started.
const oldError = (e: string) => /cancelAnimationFrame/.test(e);

/** Chrome with the flag for WebXR and WebGPU: a session has `layers`, whether or not the page may draw to them. */
function withLayers(method: boolean): void {
  const state = XRRenderState.prototype, own = Object.getOwnPropertyDescriptor(state, 'layers')!;
  Object.defineProperty(state, 'layers', { configurable: true, get(this: XRRenderState) { return own.get!.call(this) ?? []; } });
  class Binding {}
  if (method) Object.assign(Binding.prototype, { createProjectionLayer() { throw new Error('WebXR Layers are used'); } });
  Object.assign(window, { XRWebGLBinding: Binding });
}

for (const three of ['three', 'three-r150']) for (const method of [true, false]) {
  test(`${three}: into VR where a session has layers, ${method ? 'and they are hidden' : 'but there is no way to draw to them'}`, async ({ page }) => {
    const errors = await open(page, 'three=' + three, { method }), size = await canvas(page);
    await enterVr(page);
    expect((await eyes(page, 'red')).right.count).toBeGreaterThan(100);
    expect(await page.evaluate(() => window.__tab2vr.xrInfo!.layer)).toBe('XRWebGLLayer');
    expect(await page.evaluate(() => [(window as unknown as Win).__sessions[0]!.renderState.layers?.length, 'createProjectionLayer' in XRWebGLBinding.prototype]), 'they are only hidden').toEqual([0, method]);
    await page.getByRole('button', { name: 'Exit VR' }).click();
    await worksAgain(page, size);
    expect(errors).toEqual([]);
  });
}

for (const three of ['three', 'three-r150']) for (const [name, late] of [['never', false], ['too late', true]] as const) {
  test(`${three} gets its reference space ${name}: out of VR, and the next try works`, async ({ page }) => {
    const errors = await open(page, 'three=' + three), size = await canvas(page);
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
    expect(errors.filter((e) => three === 'three' || !oldError(e))).toEqual([]);
  });
}

for (const three of ['three', 'three-r150']) test(`${three}: the headset ends the session while it starts`, async ({ page }) => {
  const errors = await open(page, 'three=' + three), size = await canvas(page);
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
  expect(errors.filter((e) => three === 'three' || !oldError(e))).toEqual([]);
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

test('WebGL context lost and restored: VR starts again, although three.js believes that the context is ready for it', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => {
    // As in Chrome: what makes a context fit for the headset is lost with it, and its attributes don't tell.
    const proto = WebGL2RenderingContext.prototype, fit = new WeakSet<object>(), attributes = proto.getContextAttributes;
    proto.getContextAttributes = function () { return { ...attributes.call(this)!, xrCompatible: true }; };
    proto.makeXRCompatible = async function () { fit.add(this); };
    const w = window as unknown as { XRWebGLLayer: typeof XRWebGLLayer }, Layer = w.XRWebGLLayer;
    w.XRWebGLLayer = class extends Layer {
      constructor(...args: ConstructorParameters<typeof Layer>) {
        if (!fit.has(args[1])) throw new Error('WebGL context must be marked as XR compatible in order to use with an immersive XRSession');
        super(...args);
      }
    };
    const gl = (window.__tab2vr as unknown as { views: Array<{ renderer: { getContext(): WebGL2RenderingContext } }> }).views[0]!.renderer.getContext();
    const ext = gl.getExtension('WEBGL_lose_context')!;
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 1200);
  });
  await expect.poll(() => status(page)).toContain('paging file');
  await expect(enter(page), 'there is nothing to go into').toBeDisabled();
  await expect.poll(() => log(page)).toContain('WebGL context restored');
  await expect.poll(() => status(page)).toContain('works again');
  await enterVr(page);
  expect(await status(page)).not.toContain('works again');
  expect((await eyes(page, 'red')).right.count).toBeGreaterThan(100);
  expect(await log(page)).not.toContain('could not enter VR');
  expect(errors).toEqual([]);
});

test('the browser may lose the context for a moment while it gets it ready for the headset', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    let done = false;
    WebGL2RenderingContext.prototype.makeXRCompatible = async function (this: WebGL2RenderingContext) {
      if (done) return;
      done = true;
      const ext = this.getExtension('WEBGL_lose_context')!, back = new Promise((r) => { this.canvas.addEventListener('webglcontextrestored', r, { once: true }); });
      ext.loseContext();
      setTimeout(() => ext.restoreContext(), 200);
      await back;
    };
  });
  await enterVr(page);
  expect(await log(page)).toContain('it moves to the graphics card of the headset');
  expect(await status(page)).not.toContain('paging file');
  expect((await eyes(page, 'red')).right.count).toBeGreaterThan(100);
});

const nextWorld = (page: Page, query: string) => page.evaluate((q) => {
  history.replaceState(null, '', '?' + q);
  const s = document.createElement('script');
  s.type = 'module';
  s.src = '/three.js?again=' + Math.random();
  document.body.append(s);
}, query);
const close = (page: Page) => page.evaluate(() => window.__fixture!.close!());

for (const mode of ['raf', 'animloop', 'composer']) {
  test(`${mode}: a game that makes a new renderer for its next world stays in VR`, async ({ page }, info) => {
    const errors = await open(page, 'mode=' + mode);
    await enterVr(page);
    for (let i = 1; i <= 2; i++) {
      await close(page);
      await expect.poll(() => log(page)).toContain('VR waits for the next one');
      await page.waitForTimeout(700);
      expect(await presenting(page)).toBe(true);
      await info.attach('waiting', { body: await page.screenshot(), contentType: 'image/png' });
      expect(await page.evaluate(() => { let n = 0; requestAnimationFrame(() => { n = 1; }); return new Promise((r) => setTimeout(() => r(n), 200)); }), 'the page can load').toBe(1);
      await nextWorld(page, 'mode=' + mode);
      await expect.poll(async () => (await log(page)).split('VR goes on in the new 3D view').length, { timeout: 10_000 }).toBe(i + 1);
      await expect.poll(() => xrFrames(page)).toBeGreaterThan(10);
      await expect.poll(() => page.locator('canvas').count(), 'the waiting room is gone').toBe(1);
      const { left, right } = await eyes(page, 'red');
      expect(right.count).toBeGreaterThan(100);
      expect(left.x - right.x, 'each eye has its own view').toBeGreaterThan(0.02);
    }
    expect(await ended(page), 'all in one session').toBe(0);
    expect(await status(page)).not.toContain('paging file');
    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(enter(page)).toBeVisible();
    const n = await frames(page);
    await expect.poll(() => frames(page), 'the page runs').toBeGreaterThan(n + 5);
    await enterVr(page);
    // The emulator itself stumbles once over each lost context.
    expect((await log(page)).split('\n').filter((l) => /error|leaving VR/i.test(l) && !/GL error: 0|emulator\.js/.test(l))).toEqual([]);
    expect(errors.filter((e) => !e.includes("null (reading '0')"))).toEqual([]);
  });
}

test('waiting for the next world: Y leaves VR, and so does a long wait', async ({ page }) => {
  await open(page);
  await enterVr(page);
  await close(page);
  await expect.poll(() => log(page)).toContain('VR waits for the next one');
  await page.waitForTimeout(500);
  await button(page, 'y-button', 1, 'left');
  await expect.poll(() => presenting(page)).toBe(false);
  await button(page, 'y-button', 0, 'left');
  expect(await log(page)).toContain('VR off (exit pressed)');
  await nextWorld(page, '');
  await expect(enter(page)).toBeEnabled();
  await enterVr(page);
  await page.evaluate(() => { window.__tab2vr.limits.renderer = 600; });
  await close(page);
  await expect.poll(() => log(page)).toContain('VR off (the page has closed its 3D view)');
  expect(await ended(page)).toBe(2);
  expect(await status(page)).not.toContain('paging file');
});

test('the next renderer is there before the old one is closed', async ({ page }) => {
  await open(page);
  await enterVr(page);
  await page.evaluate(() => { (window as unknown as { __old: unknown }).__old = window.__fixture; });
  await nextWorld(page, '');
  await page.waitForTimeout(2500);
  await page.evaluate(() => (window as unknown as { __old: { close(): void } }).__old.close());
  await expect.poll(() => log(page), { timeout: 10_000 }).toContain('VR goes on in the new 3D view');
  expect(await ended(page)).toBe(0);
});

test('the hidden panel tells how to get it back', async ({ page }) => {
  await open(page);
  const hint = page.locator('.hint');
  await expect(hint).toBeHidden();
  await enter(page).hover();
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

test('the diagnostics tell whether the headset hides the corners of the picture', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty((window as unknown as { XRSession?: { prototype: object } }).XRSession?.prototype ?? {}, 'onvisibilitymaskchange', { value: null, configurable: true }); });
  await open(page);
  const mask = () => page.evaluate(() => (window.__tab2vr.report() as { lensMask: unknown }).lensMask);
  await page.evaluate(() => {
    const xr = navigator.xr!, original = xr.requestSession.bind(xr);
    xr.requestSession = async (...args) => {
      const s = await original(...args);
      setTimeout(() => { for (const eye of ['left', 'right']) s.dispatchEvent(Object.assign(new Event('visibilitymaskchange'), { eye, index: 0, vertices: new Float32Array([-9, -9, 9, -9, 9, 9, -9, 9]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) })); });
      return s;
    };
  });
  await enterVr(page);
  await expect.poll(mask).toEqual(['left 0', 'right 0'].map((view) => ({ view, corners: 4, triangles: 2, seenPercent: 100 })));
});
