// Registers the page script only for the sites the user has turned on: it changes how the page creates WebGL.
import { enabledSites, type Forget, type GoOn, type SetSite } from './sites';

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
    id: SCRIPT_ID, matches: allowed, js: ['inject.js'], world: 'MAIN', runAt: 'document_start', allFrames: true, matchOriginAsFallback: true,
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
// The popup closes while the browser asks for permission, so what follows is remembered here and done once.
type Next = NonNullable<SetSite['next']> & { patterns: string[] };
const waiting = async (): Promise<Next | undefined> => (await chrome.storage.session.get('next')).next as Next | undefined;
async function goOn(): Promise<void> {
  const next = await waiting();
  // Access to some other site was given: not what this is waiting for.
  if (!next || !(await chrome.permissions.contains({ origins: next.patterns }))) return;
  await chrome.storage.session.remove('next');
  if (next.open) await chrome.tabs.create({ url: next.open });
  else await chrome.tabs.reload(next.tab);
}
chrome.permissions.onAdded.addListener(() => void enqueue(async () => { await sync(); await goOn(); }));

chrome.runtime.onMessage.addListener((m: SetSite | GoOn | Forget, _sender, reply) => {
  if (m.type !== 'set-site' && m.type !== 'go-on' && m.type !== 'forget') return;
  enqueue(async () => {
    if (m.type === 'go-on') return goOn();
    const refused = await waiting();
    await chrome.storage.session.remove('next');
    const sites = new Set(await enabledSites());
    if (m.type === 'forget') {
      if (!refused) return;
      for (const p of refused.patterns) if (!(await chrome.permissions.contains({ origins: [p] }))) sites.delete(p);
      await chrome.storage.local.set({ sites: [...sites] });
      return;
    }
    for (const p of m.patterns) if (m.enabled) sites.add(p); else sites.delete(p);
    await chrome.storage.local.set({ sites: [...sites] });
    if (m.next) await chrome.storage.session.set({ next: { ...m.next, patterns: m.patterns } });
    await sync();
  }).then(() => reply({ ok: true }), (e) => reply({ ok: false, error: String(e) }));
  return true;
});
