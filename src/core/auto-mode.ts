// Pages without a profile: how to get their picture into the headset is decided from the way they draw it. Only from facts about
// their frames, never from who they are.
import type { Profile } from './profile';

/** How the page draws its world. */
export interface PictureFacts {
  gpu: boolean;
  /** into a picture of its own, which it then finishes: colours, glow, haze */
  buffered: boolean;
  /** from inside of a full-screen draw: a pipeline of WebGPURenderer */
  inside: boolean;
  /** WebGL: the page copies its picture to another canvas and changes its colours there */
  recolored?: boolean;
  /** WebGL: several worlds, one over the other: what the player holds, a cockpit, a sky */
  apart?: boolean;
  /** WebGL: the page copies what the screen shows so far, in the middle of its world or after it: a wet road, glass, water that show the rest. It takes the
   *  screen for one picture, but in the simple way both eyes are on it side by side. */
  copied?: boolean;
}
export interface Choice { profile: Profile | null; mode: 'full' | 'simple'; why: string }

const auto = (rest: Partial<Profile>): Profile => ({ id: 'auto', match: [], ...rest });
const EYES = auto({ eyeFrames: true, eyeOnce: true, eyeLens: true, handCamera: true });
const PIPELINE = auto({ eyePipeline: true, headCamera: true });
const STEPS = auto({ frameSteps: true });

/** `trouble`: what went wrong with the full picture on this page before. */
export function choosePicture(f: PictureFacts, wanted: boolean, trouble: string | null): Choice {
  const simple = (why: string): Choice => ({ profile: null, mode: 'simple', why });
  if (!wanted) return simple('chosen in the settings');
  if (trouble) return simple(trouble);
  if (f.gpu && f.inside) return { profile: PIPELINE, mode: 'full', why: 'the page has a pipeline' };
  if (f.recolored && !f.gpu) return { profile: EYES, mode: 'full', why: 'the page finishes its picture on another canvas' };
  if (f.apart && !f.gpu && !f.buffered) return { profile: EYES, mode: 'full', why: 'the page draws several scenes over each other' };
  if (f.copied && !f.gpu && !f.buffered) return { profile: EYES, mode: 'full', why: 'the page shows a copy of its own picture in its world' };
  if (!f.buffered) return simple('the page draws its world straight to the screen');
  return { profile: f.gpu ? STEPS : EYES, mode: 'full', why: 'the page finishes its picture itself' };
}

const PATIENCE = 90; // frames without a picture, though the page draws
const WAIT = 3000; // ms of such frames: a fast headset shows 90 of them before a page has even begun
const HITCH = 100; // ms: one frame that took long is no reason to give up sooner
const ERRORS = 20;

/** Watches whether the full picture works on this page. */
export class AutoWatch {
  private empty = 0;
  private waited = 0;
  private last = 0;
  private errors = 0;
  private shown = false;

  /** After each frame of the headset. `drew`: the page has drawn something in it; `shown`: some of that is its picture; `now`: ms. Returns what is wrong, once it is sure. */
  frame(drew: boolean, shown: boolean, failed: boolean, now: number): string | null {
    const took = Math.min(now - this.last, HITCH);
    this.last = now;
    if (shown) this.shown = true; else if (drew) { this.empty++; this.waited += took; }
    if (failed) this.errors++; else if (shown) this.errors = Math.max(0, this.errors - 0.1);
    if (this.errors >= ERRORS) return 'the full picture gave errors';
    return !this.shown && this.empty >= PATIENCE && this.waited >= WAIT ? 'the full picture stayed empty' : null;
  }
}
