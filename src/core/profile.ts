import type { Settings } from './settings';
import type { ButtonMap } from './input';
import type { KeyMap } from './keys';
import type { FilmOptions } from './film';
import type { Mark } from './marks';
import type { PageSetting } from './page-settings';
import type { ShaderPatch } from './shader-patches';

/** A site profile is pure data. Everything is optional: most sites should work without one. */
export interface Profile {
  id: string;
  /** URL patterns: `*` matches anything. */
  match: string[];
  settings?: Partial<Settings>;
  /** Overrides for the controller → standard gamepad mapping. */
  buttons?: ButtonMap;
  /** Controls of the headset → keyboard, for pages that don't read gamepads. */
  keys?: KeyMap;
  /** With `filmColors`: the uniform of the page's final shader that holds its current exposure. */
  exposureUniform?: string;
  /** With `filmColors`: more about how the page finishes its picture. */
  film?: FilmOptions;
  /** The page draws only what its camera sees: its camera must follow the head. */
  headCamera?: boolean;
  /** The page first draws the main scene into a picture with a depth texture, for its own shaders (what lies under the water): that draw stays the page's. Goes with `headCamera`. */
  depthPrepass?: boolean;
  /** WebGPU: the page's own pipeline (outlines, glow, colours) runs for each eye, instead of the bare scene for both. */
  eyePipeline?: boolean;
  /** WebGL: the page's whole frame runs for each eye, with its own sky, glow and colours. For pages that count time from the time of the frame. */
  eyeFrames?: boolean;
  /** With `eyeFrames`: crosshairs and target boxes of the page to draw in VR. */
  marks?: Mark[];
  /** With a level horizon: how much of the page camera's looking up and down to keep, 0..1. For flying, where what the camera follows would leave the view. */
  followPitch?: number;
  /** Changes in the page's shaders while in VR. */
  shaders?: ShaderPatch[];
  /** CSS selector of the page's menu screens, for pages where the usual guess (selected items, a lot of text) is wrong. */
  menus?: string;
  /** CSS selector of scrolling menus to shrink in VR until all of their contents fit the window. */
  fitMenus?: string;
  /** CSS selector of 2D canvases in the menus and the HUD (a map, a radar), to show on the screen in VR together with the text. */
  pictures?: string;
  /** The page's helper pictures (a rear-view mirror) only end up in its flat overlays: don't draw them in VR. */
  skipHelpers?: boolean;
  /** First values for the page's own settings, for pages whose usual ones don't suit VR. */
  pageSettings?: PageSetting[];
}

export function matchesUrl(pattern: string, url: string): boolean {
  const re = pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + re + '$').test(url);
}

export function findProfile(profiles: readonly Profile[], url: string): Profile | null {
  return profiles.find((p) => p.match.some((m) => matchesUrl(m, url))) ?? null;
}
