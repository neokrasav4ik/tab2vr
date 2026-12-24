import type { Settings } from './settings';
import type { ButtonMap } from './input';
import type { KeyMap } from './keys';
import type { FilmOptions } from './film';
import type { CameraPlaces } from './gpu-camera';
import type { Mark } from './marks';
import type { MouseLook } from './mouse-look';
import type { PageSetting } from './page-settings';
import type { StartsAgain } from './fresh-start';
import type { ScriptPatch } from './page-scripts';
import type { ShaderPatch } from './shader-patches';

/** A site profile is pure data. Everything is optional: most sites should work without one. */
export interface Profile {
  id: string;
  /** URL patterns: `*` matches anything. */
  match: string[];
  settings?: Partial<Settings>;
  /** The page's whole picture, with its glow and its colours, is drawn as on pages without a profile: the profile is only about controls and menus. Goes with none of the fields that say how to draw. */
  autoPicture?: boolean;
  /** Overrides for the controller → standard gamepad mapping. */
  buttons?: ButtonMap;
  /** Controls of the headset → keyboard and mouse buttons, for pages that don't read gamepads. */
  keys?: KeyMap;
  /** Other keys the page's hints may name → the one of `keys` that does the same: in VR a hint names the button that presses it. */
  sameKeys?: Record<string, string>;
  /** Pages that need a mouse. First person: the right controller aims, the right stick turns the body, `sight` looks through the sight of the weapon. Third person (`look`): the stick turns the camera, the head aims. */
  mouse?: MouseLook;
  /** With `filmColors`: the uniform of the page's final shader that holds its current exposure. */
  exposureUniform?: string;
  /** With `filmColors`: more about how the page finishes its picture. */
  film?: FilmOptions;
  /** The page draws only what its camera sees: its camera must follow the head. */
  headCamera?: boolean;
  /** The page first draws the main scene into a picture with a depth texture, for its own shaders (what lies under the water): that draw stays the page's. Goes with `headCamera`. */
  depthPrepass?: boolean;
  /** Pages that draw with WebGPU themselves: where their camera is, if it is not found by itself. */
  gpuCamera?: CameraPlaces;
  /** Pages that draw with WebGPU themselves: changes in the script inside of the page. `__tab2vr.sees(x, y, z, ex, ey, ez)` tells it whether a box
   * is in view of the headset: its middle, from the page's camera, and half its size. Undefined without VR. */
  scripts?: ScriptPatch[];
  /** Pages that draw with WebGPU themselves: they blend a picture (clouds) with the one of the frame before. Each eye gets its own older picture. */
  eyeHistory?: boolean;
  /** WebGPU: the page's own pipeline (outlines, glow, colours) runs for each eye, instead of the bare scene for both. */
  eyePipeline?: boolean;
  /** WebGPU: the page puts its picture together with calls of its own, not in one pipeline: each of its steps is drawn for each eye. */
  frameSteps?: boolean;
  /** WebGL: the page's whole frame runs for each eye, with its own sky, glow and colours. For pages that count time from the time of the frame. */
  eyeFrames?: boolean;
  /** With `eyeFrames`: the page draws each frame once, and that is drawn again for the other eye. So it is unless `eyeClock` or `marks` are there:
   * a page that runs twice moves on in between, and what it shows for one frame (the flash of a shot) would reach one eye only. */
  eyeOnce?: boolean;
  /** With `eyeFrames`: what the player holds is drawn by a camera of its own, with a narrower view, from the same place.
   * `apart`: that camera never moves, and what the player holds is a scene of its own around it. */
  handCamera?: boolean | 'apart';
  /** With `eyeFrames`: the page's second run gets a time this much later, ms, for pages that take no time at all for a whole step. */
  eyeDelay?: number;
  /** With `eyeFrames`: the page asks `performance.now()` for the time, not its frame. Its second run is told the time of the first one, plus `eyeDelay`. */
  eyeClock?: boolean;
  /** With `eyeFrames`: the page fills the time that its frame leaves with other work (it builds the land ahead), and takes one run for the whole frame.
   * Both runs start at the same time for it, and time goes twice as fast: it finds as much time left as there really is. */
  eyeBudget?: boolean;
  /** With `eyeFrames`: the page works out what its camera sees from `fov` and `aspect` (for its own shadows): they are the eye's while it draws.
   * `exact`: its `view` too, for pages that make a projection of their own out of these (for what lies far away). */
  eyeLens?: boolean | 'exact';
  /** With `eyeFrames`: the page picks what it draws (grass, trees) and turns its smoke by a copy of its camera's rotation: directions made from it are the eye's while it draws. */
  eyeTurn?: boolean;
  /** With `eyeFrames`: an eye is a window this many times smaller, and the page's renderer has this many pixels for each of its pixels.
   * The world stays as sharp, and a HUD that the page draws on a canvas of the same size gets larger letters. 2: no rounding on the way back to the size of the eye. */
  eyeDensity?: number;
  /** With `eyeFrames`: the page draws what a mirror shows (a wet floor) with a copy of its camera's projection. */
  mirrors?: boolean;
  /** With `eyeFrames`: at times (in a pause) the page draws only every n-th of its frames. They are run until one is drawn. */
  drawsEvery?: number;
  /** With `drawsEvery`: in a pause the page draws nothing until the size of its window changes. */
  redraws?: boolean;
  /** What the page is told about the density of the screen's pixels, for pages that change their resolution as they go. */
  pixelRatio?: number;
  /** With `eyeFrames`: crosshairs and target boxes of the page to draw in VR. */
  marks?: Mark[];
  /** With a level horizon: how much of the page camera's looking up and down to keep, 0..1. For flying, where what the camera follows would leave the view. */
  followPitch?: number;
  /** With `eyeFrames`: the page reads numbers back from the graphics card some frames late, without asking if they are there.
   * Two runs a frame make that too early, and the page would wait for the card: it gets them when they are ready. */
  lateReads?: boolean;
  /** Names of materials that are set up as clear glass, but let nothing through (their picture says so).
   * For real glass three.js draws the whole scene once more, for each eye. In VR these are drawn as what they look like. */
  solidGlass?: string[];
  /** Changes in the page's shaders while in VR. */
  shaders?: ShaderPatch[];
  /** CSS selector of the page's menu screens, for pages where the usual guess (selected items, a lot of text) is wrong. */
  menus?: string;
  /** CSS selector of what the page hangs over things in its flat picture (names over cars): on the screen in VR it would be in the wrong place, and is left out. */
  pinned?: string;
  /** Those menus cover the page's HUD: while one is open, only it is shown in VR. */
  menusCover?: boolean;
  /** CSS selector of scrolling menus to shrink in VR until all of their contents fit the window. */
  fitMenus?: string;
  /** CSS selector of 2D canvases, images, icons (svg) and elements with a picture as their background, in the menus and the HUD, to show on the screen in VR together with the text. */
  pictures?: string;
  /** CSS selector of elements whose background shows there, too, as a plain plate: cards and buttons of a menu. */
  plates?: string;
  /** CSS selector of bars in the HUD (health, fuel): an element with another one inside that is as long as the bar is full. */
  bars?: string;
  /** CSS selector of 2D canvases among the `pictures` that the page is to draw on the processor. For small ones that change all the time: the graphics card would have to be waited for. */
  picturesNear?: string;
  /** CSS selector of keys in the page's list of controls, where nothing else tells that they are keys. */
  keyCaps?: string;
  /** The middle of those canvases to leave out, a fraction of their height: the page's crosshair, which belongs into the world. */
  picturesHole?: number;
  /** Leave out the gradients that the page draws across those canvases to darken the edges of the view. */
  picturesBare?: boolean;
  /** The page wipes those canvases and draws them anew in every frame: what would not reach the screen in VR is not drawn. */
  picturesRedrawn?: boolean;
  /** The page's helper pictures (a rear-view mirror) only end up in its flat overlays: don't draw them in VR. */
  skipHelpers?: boolean;
  /** First values for the page's own settings, for pages whose usual ones don't suit VR. */
  pageSettings?: PageSetting[];
  /** The game goes back to its menu by opening its page again, which would end VR: in VR it starts again in the same page. */
  startsAgain?: StartsAgain;
}

export function matchesUrl(pattern: string, url: string): boolean {
  const re = pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + re + '$').test(url);
}

export function findProfile(profiles: readonly Profile[], url: string): Profile | null {
  return profiles.find((p) => p.match.some((m) => matchesUrl(m, url))) ?? null;
}
