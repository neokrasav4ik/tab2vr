import type { Settings } from './settings';
import type { ButtonMap } from './input';

/** A site profile is pure data. Everything is optional: most sites should work without one. */
export interface Profile {
  id: string;
  /** URL patterns: `*` matches anything. */
  match: string[];
  settings?: Partial<Settings>;
  /** Overrides for the controller → standard gamepad mapping. */
  buttons?: ButtonMap;
}

export function matchesUrl(pattern: string, url: string): boolean {
  const re = pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + re + '$').test(url);
}

export function findProfile(profiles: readonly Profile[], url: string): Profile | null {
  return profiles.find((p) => p.match.some((m) => matchesUrl(m, url))) ?? null;
}
