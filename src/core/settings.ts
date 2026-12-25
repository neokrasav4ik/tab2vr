import { readJson, safeLocalStorage } from './log';

export interface Settings {
  /** On sites without a profile: the page's whole picture with all its effects, or only its world. From the next VR entry on. */
  fullPicture: boolean;
  /** Resolution multiplier. WebGL: of the XR buffer, applied on the next VR entry. WebGPU: of the page's own pipeline, at once. */
  framebufferScale: number;
  /** The graphics card decides how sharp the picture is, around that resolution. WebGL. */
  autoSharp: boolean;
  /** Headset frame rate, Hz. 0 = whatever the headset starts with. */
  frameRate: number;
  /** Hide WebXR Layers from three.js: on Windows/Chromium that path may deliver no frames. */
  hideLayers: boolean;
  /** Force MSAA. Off by default: 4x MSAA on a headset-sized buffer can run the GPU out of memory. Needs a reload. */
  antialias: boolean;

  /** Graphics in VR only; "true" / 0 / 1 mean "as on the page". */
  shadows: boolean;
  softShadows: boolean;
  /** Shadow map size, pixels. */
  shadowSize: number;
  /** Redraw shadows every N-th frame. */
  shadowEvery: number;
  /** Draw distance, scene units. */
  drawDistance: number;
  /** Brightness multiplier (works on pages that use tone mapping). */
  exposure: number;
  /** Finish the picture with a film curve, on pages that do it in their own full-screen shader. */
  filmColors: boolean;

  /** Take only position and heading from the page's camera, keeping the horizon level. */
  levelHorizon: boolean;
  /** Leave out the bobbing of the page's camera in step with the walk; jumps, stairs and bumps stay. */
  steadyWalk: boolean;
  /** View offset along the body axes, meters. */
  forward: number;
  up: number;
  /** How big the world looks: 2 = twice as big. Scales the distance between the eyes and head movements together. */
  worldScale: number;
  /** Look from behind the page's camera, shifted by chaseBack / chaseUp. */
  chase: boolean;
  chaseBack: number;
  chaseUp: number;

  /** Where the right controller aims: how much of the trembling of the hand to leave out. 0: nothing, 1: the usual amount. */
  steadyAim: number;
  /** How much the picture of what the player holds differs between the eyes: 1 as in the game, 0 flat. It stays where it is and as big as it is; the less, the easier for the eyes. */
  weaponParallax: number;
  /** How large the hands and the weapon look: 1 as in the game. The less parallax, the further away and so the larger they seem to be. */
  weaponSize: number;

  /** Show the page's menus on a screen in VR. */
  menuScreen: boolean;
  /** Width of that screen with the page's menus, with our own settings, and how far away it hangs, meters. */
  menuWidth: number;
  settingsWidth: number;
  menuDistance: number;
  /** Show the page's text there during play too (timer, speed): every change is a texture upload. */
  hud: boolean;
  /** The pictures of the controllers with the names of their buttons: briefly when there is something new, and when the player looks at a controller. */
  buttonHelp: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  fullPicture: true, framebufferScale: 1, autoSharp: true, frameRate: 0, hideLayers: true, antialias: false,
  shadows: true, softShadows: true, shadowSize: 0, shadowEvery: 1, drawDistance: 0, exposure: 1, filmColors: false,
  levelHorizon: true, steadyWalk: true, forward: 0, up: 0, worldScale: 1, chase: false, chaseBack: 2.6, chaseUp: 0.9, steadyAim: 1, weaponParallax: 0.35, weaponSize: 0.8,
  menuScreen: true, menuWidth: 2.4, settingsWidth: 1.5, menuDistance: 1.6, hud: true, buttonHelp: false,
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

/** Remembers only what the user has changed, so that later profile updates still reach the rest. */
export function saveSettings(changed: Partial<Settings>, storage = safeLocalStorage()): void {
  const saved = readJson<Partial<Settings>>(storage, KEY) ?? {};
  try { storage?.setItem(KEY, JSON.stringify({ ...saved, ...changed })); } catch { /* quota / disabled */ }
}

export function clearSettings(storage = safeLocalStorage()): void {
  try { storage?.removeItem(KEY); } catch { /* disabled */ }
}
