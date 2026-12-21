// Registers the page script only for the sites the user has turned on: it changes how the page creates WebGL.
import { enabledSites, type SetSite } from './sites';

const SCRIPT_ID = 'tab2vr';

async function sync(): Promise<void> {
  const allowed: string[] = [];
  for (const p of await enabledSites()) if (await chrome.permissions.contains({ origins: [p] })) allowed.push(p);
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (!allowed.length) {
    if (registered.length) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    return;
  }
  const script: chrome.scripting.RegisteredContentScript = {
    id: SCRIPT_ID, matches: allowed, js: ['inject.js'], world: 'MAIN', runAt: 'document_start', allFrames: true,
  };
  if (registered.length) await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);
}

// One change at a time, or two quick ones would overwrite each other.
let queue: Promise<unknown> = Promise.resolve();
function enqueue(job: () => Promise<void>): Promise<void> {
  const run = queue.then(job);
  queue = run.catch((e) => console.error('[tab2vr]', e));
  return run;
}

chrome.runtime.onInstalled.addListener(() => void enqueue(sync));
chrome.runtime.onStartup.addListener(() => void enqueue(sync));
chrome.permissions.onRemoved.addListener(() => void enqueue(sync));
// The popup closes while the browser asks for permission, so the rest happens here.
chrome.permissions.onAdded.addListener(({ origins = [] }) => void enqueue(async () => {
  await sync();
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true, url: origins });
  if (tab?.id !== undefined) await chrome.tabs.reload(tab.id);
}));

chrome.runtime.onMessage.addListener((m: SetSite, _sender, reply) => {
  if (m.type !== 'set-site') return;
  enqueue(async () => {
    const sites = new Set(await enabledSites());
    if (m.enabled) sites.add(m.pattern); else sites.delete(m.pattern);
    await chrome.storage.local.set({ sites: [...sites] });
    await sync();
  }).then(() => reply({ ok: true }), (e) => reply({ ok: false, error: String(e) }));
  return true;
});
