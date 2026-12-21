import { readJson, safeLocalStorage } from './log';

export interface Settings {
  /** XR buffer resolution multiplier, applied on the next VR entry. */
  framebufferScale: number;
  /** Hide WebXR Layers from three.js: on Windows/Chromium that path may deliver no frames. */
  hideLayers: boolean;
  /** Force MSAA. Off by default: 4x MSAA on a headset-sized buffer can run the GPU out of memory. Needs a reload. */
  antialias: boolean;
  /** Take only position and heading from the page's camera, keeping the horizon level. */
  levelHorizon: boolean;
  /** View offset along the body axes, meters. */
  forward: number;
  up: number;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  framebufferScale: 1, hideLayers: true, antialias: false, levelHorizon: true, forward: 0, up: 0,
};

const KEY = 'tab2vr.settings';

/** defaults ← site profile ← what the user has changed on this site */
export function loadSettings(profile: Partial<Settings> = {}, storage = safeLocalStorage()): Settings {
  const out = { ...DEFAULT_SETTINGS, ...profile };
  const saved = readJson<Record<string, unknown>>(storage, KEY) ?? {};
  for (const k of Object.keys(DEFAULT_SETTINGS) as Array<keyof Settings>) {
    if (typeof saved[k] === typeof DEFAULT_SETTINGS[k]) (out as Record<string, unknown>)[k] = saved[k];
  }
  return out;
}
