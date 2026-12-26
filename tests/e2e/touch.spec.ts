import { expect, test, type Page } from '@playwright/test';
import { button, enterVr, frames } from './helpers';

const yaw = (page: Page) => page.evaluate(() => (window.__fixture as unknown as { look: { yaw: number } }).look.yaw);
const channel = (page: Page) => page.evaluate(() => (window.__tab2vr.report() as unknown as { controls: { channel: string } }).controls.channel);
const lists = (page: Page) => page.evaluate(() => ({ points: navigator.maxTouchPoints, coarse: window.__coarse.matches, wide: matchMedia('(min-width: 1px)').matches }));
declare global { interface Window { __coarse: MediaQueryList } }

/** A computer with a touch screen; mouse: the mouse comes first, as on a desktop computer with a driver for touch. */
const computer = async (page: Page, mouse: boolean) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript((mouse) => {
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { configurable: true, get: () => 2 });
    const real = Object.getOwnPropertyDescriptor(MediaQueryList.prototype, 'matches')!.get!;
    Object.defineProperty(MediaQueryList.prototype, 'matches', { configurable: true, get(this: MediaQueryList) { return /any-pointer: coarse/.test(this.media) || (/^\(pointer: fine\)$/.test(this.media) ? mouse : real.call(this)); } });
    window.__coarse = matchMedia('(any-pointer: coarse)');
    for (const name of ['ontouchstart', 'ontouchmove']) for (const owner of [window, Document.prototype, HTMLElement.prototype]) Object.defineProperty(owner, name, { configurable: true, writable: true, value: null });
  }, mouse);
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
};

test('where the mouse comes first a page never takes the computer for a phone', async ({ page }) => {
  await computer(page, true);
  await page.addInitScript(() => { Object.assign(window, { __asked: [navigator.maxTouchPoints, matchMedia('(any-pointer: coarse)').matches, 'ontouchstart' in window, 'ontouchmove' in document.createElement('canvas')] }); });
  await page.goto('/?mode=shooter&pad=off&touch=load');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  expect(await page.evaluate(() => (window as unknown as { __asked: unknown[] }).__asked), 'while it loads').toEqual([0, false, false, false]);
  await enterVr(page);
  await expect.poll(() => channel(page)).toBe('keys');
  await button(page, 'trigger', 1);
  await page.waitForTimeout(100);
  await button(page, 'trigger', 0);
  await expect.poll(() => channel(page)).toBe('mouse');
  await page.evaluate(() => window.__tab2vr.exit('test'));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => [navigator.maxTouchPoints, matchMedia('(any-pointer: coarse)').matches]), 'and after VR').toEqual([0, false]);
});

for (const way of ['live', 'load']) {
  test(`a page that takes the computer for a phone is played with the hand (${way})`, async ({ page }) => {
    await computer(page, false);
    await page.goto(`/?mode=shooter&pad=off&touch=${way}`);
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    await enterVr(page);
    expect(await lists(page), 'no fingers in a headset').toEqual({ points: 0, coarse: false, wide: true });
    await expect.poll(() => channel(page)).toBe('keys');
    await button(page, 'trigger', 1);
    await page.waitForTimeout(100);
    await button(page, 'trigger', 0);
    await expect.poll(() => channel(page)).toBe('mouse');
    const before = await yaw(page);
    await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', -1, 0));
    await expect.poll(async () => (await yaw(page)) - before, 'the stick turns the body').toBeGreaterThan(0.4);
    await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0, 0));
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => document.pointerLockElement), 'a pause').toBeNull();
    await button(page, 'trigger', 1);
    await page.waitForTimeout(100);
    await button(page, 'trigger', 0);
    await expect.poll(() => page.evaluate(() => document.pointerLockElement?.localName), 'the game goes on').toBe('canvas');
    await page.evaluate(() => window.__tab2vr.exit('test'));
    await expect.poll(() => lists(page), 'the page is as it was').toEqual({ points: 2, coarse: true, wide: true });
    expect(await page.evaluate(() => [Object.hasOwn(navigator, 'maxTouchPoints'), document.pointerLockElement])).toEqual([false, null]);
  });
}

test('a page that never asks for the mouse is not given it: a slow press on its board is a click, not a drag', async ({ page }) => {
  await computer(page, false);
  await page.goto('/?mode=game&pad=off&drive=board');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await page.evaluate(() => {
    const seen = Object.assign(window, { __caught: 0, __ends: [] as number[][] }), ends = seen.__ends;
    setInterval(() => { if (document.pointerLockElement) seen.__caught++; }, 5);
    for (const type of ['pointerdown', 'pointerup'] as const) addEventListener(type, (e) => ends.push([e.clientX, e.clientY]), true);
  });
  await enterVr(page);
  await expect.poll(() => channel(page)).toBe('keys');
  await page.evaluate(() => { (window as unknown as { __ends: number[][] }).__ends.length = 0; }); // the press that began VR
  await button(page, 'trigger', 1);
  await page.waitForTimeout(900);
  await button(page, 'trigger', 0);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __ends: number[][] }).__ends.length)).toBe(2);
  const [caught, ends, clicks] = await page.evaluate(() => { const w = window as unknown as { __caught: number; __ends: number[][]; __fixture: { board: { clicks: number } } }; return [w.__caught, w.__ends, w.__fixture.board.clicks] as const; });
  expect(caught).toBe(0);
  expect(ends[1]).toEqual(ends[0]);
  expect(clicks).toBe(1);
});

for (const mouse of [true, false]) {
  test(`styles for fingers do not count in a headset (${mouse ? 'the mouse' : 'fingers'} first)`, async ({ page }) => {
    await computer(page, mouse);
    await page.goto('/?mode=game&pad=off');
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    const style = (id: string, css: string) => page.evaluate(([id, css]) => { document.head.append(Object.assign(document.createElement('style'), { id, textContent: css })); }, [id, css] as const);
    const media = (id: string) => page.evaluate((id) => {
      const all = (rules: CSSRuleList): string[] => [...rules].flatMap((r) => [...(r instanceof CSSMediaRule ? [r.media.mediaText] : []), ...('cssRules' in r ? all(r.cssRules as CSSRuleList) : [])]);
      return all((document.getElementById(id) as HTMLStyleElement).sheet!.cssRules);
    }, id);
    const theirs = ['(any-pointer: coarse) and (orientation: landscape)', '(min-width: 1px)', '(hover: none)'];
    const ours = ['(max-width: 0px) and (orientation: landscape)', '(min-width: 1px)', '(max-width: 0px)'];
    const css = `@media ${theirs[0]} { #a { color: red } @media ${theirs[1]} { #a { color: blue } } } #b { @media ${theirs[2]} { color: red } }`;
    await style('early', css);
    await enterVr(page);
    expect(await media('early'), 'in VR').toEqual(ours);
    await style('late', css);
    await expect.poll(() => media('late'), 'what comes during the game').toEqual(ours);
    await page.evaluate((asked) => { (document.getElementById('early') as HTMLStyleElement).sheet!.insertRule(`@media ${asked} { #c { color: red } }`, 0); }, theirs[2]);
    await expect.poll(() => media('early'), 'a rule that a script adds to a sheet we have seen').toEqual([ours[2], ...ours]);
    await page.evaluate(() => window.__tab2vr.exit('test'));
    await expect.poll(() => media('early'), 'and after VR').toEqual([theirs[2], ...theirs]);
    expect(await media('late')).toEqual(theirs);
  });
}
