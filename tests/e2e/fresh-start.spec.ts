import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { enterVr, eyes, frames, xrFrames } from './helpers';

interface Win { __id: number; __alive: Set<string>; __sessions: number }

test('a game that goes to its menu by opening its page again: in VR it starts again in the same page, and the old one is gone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const scene = await readFile('dist/test/three.js', 'utf8');
  // Every run of the game has a number, and tells with it that it is still there.
  const game = `(() => {
    const id = window.__id = (window.__id ?? 0) + 1, alive = (what) => (window.__alive ??= new Set()).add(what + id);
    setInterval(() => alive('timer'), 30);
    addEventListener('keyup', () => alive('key'));
    const again = () => { requestAnimationFrame(again); alive('frame'); };
    again();
    ${scene}
  })();`;
  await page.route('**/static/game.js', (r) => r.fulfill({ contentType: 'text/javascript', body: game }));
  await page.route('**/rally/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>game</title><body style="margin:0"><div id="root"><script defer src="/static/game.js"></script></div>' }));
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return { id: 'test', match: [], startsAgain: { scripts: '/static/', root: '#root', globals: ['__fixture'], keep: ['grade'] } };
    } as typeof find;
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/rally/?grade=off&stage=1');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);

  await enterVr(page);
  for (let run = 2; run <= 4; run++) {
    await page.evaluate(() => { location.href = location.pathname; });
    await expect.poll(() => page.evaluate(() => window.__tab2vr.log.lines.filter((l) => l.includes('VR goes on in the new 3D view')).length), { timeout: 15_000 }).toBe(run - 1);
    await expect.poll(() => xrFrames(page)).toBeGreaterThan(10);
    expect(await page.evaluate(() => [(window as unknown as Win).__id, location.search, window.__tab2vr.presenting])).toEqual([run, '?grade=off', true]);
    await page.evaluate(() => (window as unknown as Win).__alive.clear());
    await page.keyboard.press('k');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => [...(window as unknown as Win).__alive].sort()), 'only the new game is running').toEqual(['frame' + run, 'key' + run, 'timer' + run]);
    await expect.poll(() => page.locator('canvas').count(), 'the waiting room is gone').toBe(1);
    const { left, right } = await eyes(page, 'red');
    expect(right.count).toBeGreaterThan(100);
    expect(left.x - right.x).toBeGreaterThan(0.02);
  }
  expect(await page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /VR off|stopping the old game/.test(l)))).toEqual([]);

  await page.getByRole('button', { name: 'Exit VR' }).click();
  await expect(page.getByRole('button', { name: 'Enter VR' })).toBeVisible();
  await page.evaluate(() => { location.href = location.pathname + '?flat'; });
  await page.waitForURL('**/rally/?flat');
  await expect.poll(() => page.evaluate(() => (window as unknown as Win).__id), 'without VR the page is opened again as always').toBe(1);
  expect(errors.filter((e) => !e.includes("null (reading '0')"))).toEqual([]); // the emulator stumbles once over each lost context
});
