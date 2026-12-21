import { enabledSites, sitePattern, type SetSite } from './sites';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const button = $<HTMLButtonElement>('toggle');

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const pattern = sitePattern(tab?.url);

if (!pattern) {
  $('site').textContent = 'This page cannot be opened in VR.';
  button.textContent = 'VR on this site';
} else {
  const on = (await enabledSites()).includes(pattern) && (await chrome.permissions.contains({ origins: [pattern] }));
  $('site').textContent = new URL(tab!.url!).host;
  button.textContent = on ? 'Turn off VR on this site' : 'VR on this site';
  button.className = on ? 'on' : '';
  $('hint').textContent = on ? 'Start the game, then press “Enter VR” at the top of the page.' : 'The page will reload.';
  button.disabled = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    const sent = chrome.runtime.sendMessage({ type: 'set-site', pattern, enabled: !on } satisfies SetSite);
    // Must be called right in the click, before any await.
    const granted = on || (await chrome.permissions.request({ origins: [pattern] }));
    await sent;
    if (granted && tab?.id !== undefined) await chrome.tabs.reload(tab.id);
    window.close();
  });
}

// Until the page is reloaded, tab2vr may be there on a site that has just been turned off, and the other way round: ask the page.
if (pattern && tab?.id !== undefined) {
  const inPage = (func: () => boolean) => chrome.scripting.executeScript({ target: { tabId: tab.id!, allFrames: true }, world: 'MAIN', func })
    .then((frames) => frames.some((f) => f.result), () => false);
  const panel = $<HTMLButtonElement>('panel');
  panel.hidden = !(await inPage(() => '__tab2vr' in window));
  panel.addEventListener('click', async () => {
    await inPage(() => { (window as unknown as { __tab2vr?: { showPanel(): void } }).__tab2vr?.showPanel(); return true; });
    window.close();
  });
}
