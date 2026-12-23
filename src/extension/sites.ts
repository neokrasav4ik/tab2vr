/** Match pattern of the site a tab is on, or null for pages an extension cannot run on. */
export function sitePattern(url: string | undefined): string | null {
  try {
    const u = new URL(url ?? '');
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.protocol + '//' + u.host + '/*' : null;
  } catch { return null; }
}

export async function enabledSites(): Promise<string[]> {
  return ((await chrome.storage.local.get('sites')).sites as string[] | undefined) ?? [];
}

/** `next`: what to do when the sites are on and the browser has access to all of them. */
export interface SetSite { type: 'set-site'; patterns: string[]; enabled: boolean; next?: { tab: number; open?: string } }
export interface GoOn { type: 'go-on' }
export interface Forget { type: 'forget' }
