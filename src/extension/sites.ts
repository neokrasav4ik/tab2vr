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

export interface SetSite { type: 'set-site'; pattern: string; enabled: boolean }
