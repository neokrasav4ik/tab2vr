import { findGameFrame } from '../core/game-frame';
import { enabledSites, sitePattern, type GoOn, type SetSite } from './sites';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const toggle = $<HTMLButtonElement>('toggle'), game = $<HTMLButtonElement>('game'), panel = $<HTMLButtonElement>('panel');

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const pattern = sitePattern(tab?.url);
const host = (url: string) => new URL(url).host;

/** Runs in the page and in those of its frames that the extension has access to. */
const inPage = <T>(func: () => T): Promise<NonNullable<T>[]> =>
  chrome.scripting.executeScript({ target: { tabId: tab!.id!, allFrames: true }, world: 'MAIN', func })
    .then((frames) => frames.map((f) => f.result as T).filter((r) => r !== null && r !== undefined) as NonNullable<T>[], () => []);

if (!pattern || tab?.id === undefined) {
  $('site').textContent = 'This page cannot be opened in VR.';
  toggle.textContent = 'VR on this site';
} else {
  const id = tab.id;
  const sites = await enabledSites();
  const isOn = async (p: string) => sites.includes(p) && (await chrome.permissions.contains({ origins: [p] }));
  const on = await isOn(pattern);

  // The game may be in a frame from another site, and that one in yet another.
  const frames: { url: string; pattern: string; vr: boolean; on: boolean }[] = [];
  for (const { url, vr } of await inPage(findGameFrame)) {
    const p = sitePattern(url);
    if (p) frames.push({ url, pattern: p, vr, on: p === pattern ? on : await isOn(p) });
  }
  const closed = frames.find((f) => f.vr && !f.on);
  // A frame that may not open VR: its game can still have a tab of its own. Inside, its address is known better than from outside.
  const barred = frames.findLast((f) => !f.vr);
  const open = barred && ((await inPage(() => {
    const t = (window as unknown as { __tab2vr?: { framed: { blocked: boolean; quiet: boolean } } }).__tab2vr;
    return window.parent !== window && t?.framed.blocked && !t.framed.quiet && /^https?:/.test(location.href) ? location.href : null;
  }))[0] ?? barred.url);

  const press = (button: HTMLButtonElement, patterns: string[], enabled: boolean, next: SetSite['next']) => {
    button.addEventListener('click', async () => {
      toggle.disabled = game.disabled = true;
      const sent = chrome.runtime.sendMessage({ type: 'set-site', patterns, enabled, next } satisfies SetSite);
      // Must be called right in the click, before any await.
      const granted = !enabled || (await chrome.permissions.request({ origins: patterns }));
      await sent;
      if (granted) await chrome.runtime.sendMessage({ type: 'go-on' } satisfies GoOn);
      window.close();
    });
  };

  $('site').textContent = host(tab.url!);
  toggle.textContent = on ? 'Turn off VR on this site' : 'VR on this site';
  toggle.className = on ? 'on' : '';
  $('hint').textContent = on ? 'Start the game, then press “Enter VR” at the top of the page.' : 'The page will reload.';
  if (open) {
    game.textContent = 'Open the game in its own tab';
    game.hidden = false;
    toggle.hidden = !on;
    $('hint').textContent = `The page does not allow VR in the game’s frame (${host(open)}).`;
    press(game, [sitePattern(open)!], true, { tab: id, open });
  } else if (closed) {
    $('hint').textContent = `The game is in a frame from ${host(closed.url)}. The page will reload.`;
    if (on) {
      game.textContent = 'VR in the game’s frame';
      game.hidden = false;
      press(game, [closed.pattern], true, { tab: id });
    }
  }
  const all = new Set([pattern, ...(on ? frames.filter((f) => f.on) : closed && !open ? [closed] : []).map((f) => f.pattern)]);
  press(toggle, [...all], !on, { tab: id });
  toggle.disabled = false;

  // Until the page is reloaded, tab2vr may be there on a site that has just been turned off, and the other way round: ask the page.
  panel.hidden = !(await inPage(() => '__tab2vr' in window)).includes(true);
  panel.addEventListener('click', async () => {
    await inPage(() => { (window as unknown as { __tab2vr?: { showPanel(): void } }).__tab2vr?.showPanel(); return true; });
    window.close();
  });
}
