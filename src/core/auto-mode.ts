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
  if (!f.buffered) return simple('the page draws its world straight to the screen');
  return { profile: f.gpu ? STEPS : EYES, mode: 'full', why: 'the page finishes its picture itself' };
}

const PATIENCE = 90; // frames without a picture, though the page draws
const ERRORS = 20;

/** Watches whether the full picture works on this page. */
export class AutoWatch {
  private empty = 0;
  private errors = 0;
  private shown = false;

  /** After each frame of the headset. `ran`: the page has done something in it. Returns what is wrong, once it is sure. */
  frame(ran: boolean, drawn: boolean, failed: boolean): string | null {
    if (drawn) { this.empty = 0; this.shown = true; } else if (ran) this.empty++;
    if (failed) this.errors++; else if (drawn) this.errors = Math.max(0, this.errors - 0.1);
    if (this.errors >= ERRORS) return 'the full picture gave errors';
    return !this.shown && this.empty >= PATIENCE ? 'the full picture stayed empty' : null;
  }
}
