// First values for the page's own settings, for pages whose usual ones are made for a flat screen (motion blur, blurred corners).
// They are written where the page keeps them, before it starts, and only until the player chooses something there.
import type { Log } from './log';

export type PageSetting = {
  /** The page's localStorage key. Its value is JSON. */
  key: string;
  /** Values that mean "nothing chosen yet". A saved setting that differs is left alone. */
  when: Record<string, unknown>;
  set: Record<string, unknown>;
} | {
  /** The page's localStorage key. Its value is a plain text. */
  key: string;
  /** Texts that mean "nothing chosen yet", besides no text at all. */
  when: string[];
  set: string;
};

export function applyPageSettings(storage: Pick<Storage, 'getItem' | 'setItem'>, settings: readonly PageSetting[], log: Log): void {
  for (const setting of settings) {
    const { key } = setting;
    try {
      if (typeof setting.set === 'string') {
        const { when, set } = setting as Extract<PageSetting, { set: string }>, own = storage.getItem(key);
        if (own !== null && !when.includes(own)) continue;
        storage.setItem(key, set);
        log.info('page settings for VR: ' + key);
        continue;
      }
      const { when, set } = setting;
      const saved = JSON.parse(storage.getItem(key) ?? 'null') as Record<string, unknown> | null;
      if (saved && Object.entries(when).some(([k, v]) => saved[k] !== v)) continue;
      storage.setItem(key, JSON.stringify({ ...saved, ...set }));
      log.info('page settings for VR: ' + key);
    } catch (e) { log.error('page settings', e); }
  }
}
