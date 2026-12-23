// First values for the page's own settings, for pages whose usual ones are made for a flat screen (motion blur, blurred corners).
// They are written where the page keeps them, before it starts, and only until the player chooses something there.
import type { Log } from './log';

export type PageSetting = {
  /** The page's localStorage key. Its value is JSON. */
  key: string;
  /** Only for a graphics card whose name matches: a fast one can draw more. A regular expression. */
  card?: string;
  /** Values that mean "nothing chosen yet". A saved setting that differs is left alone; of an object inside, only what is named here counts. */
  when: Record<string, unknown>;
  set: Record<string, unknown>;
} | {
  /** The page's localStorage key. Its value is a plain text. */
  key: string;
  card?: string;
  /** Texts that mean "nothing chosen yet", besides no text at all. */
  when: string[];
  set: string;
};

/** Is all of `wanted` in `value`, also inside its objects? */
function has(value: unknown, wanted: unknown): boolean {
  if (!wanted || typeof wanted !== 'object') return value === wanted;
  return !!value && typeof value === 'object' && Object.entries(wanted).every(([k, v]) => has((value as Record<string, unknown>)[k], v));
}

/** `card`: the name of the graphics card, asked for only when a setting depends on it. */
export function applyPageSettings(storage: Pick<Storage, 'getItem' | 'setItem'>, settings: readonly PageSetting[], log: Log, card: () => string = () => ''): void {
  let name: string | undefined;
  for (const setting of settings) {
    const { key } = setting;
    try {
      if (setting.card && !new RegExp(setting.card, 'i').test(name ??= card())) continue;
      if (typeof setting.set === 'string') {
        const { when, set } = setting as Extract<PageSetting, { set: string }>, own = storage.getItem(key);
        if (own !== null && !when.includes(own)) continue;
        storage.setItem(key, set);
        log.info('page settings for VR: ' + key);
        continue;
      }
      const { when, set } = setting;
      const saved = JSON.parse(storage.getItem(key) ?? 'null') as Record<string, unknown> | null;
      if (saved && !has(saved, when)) continue;
      storage.setItem(key, JSON.stringify({ ...saved, ...set }));
      log.info('page settings for VR: ' + key);
    } catch (e) { log.error('page settings', e); }
  }
}
