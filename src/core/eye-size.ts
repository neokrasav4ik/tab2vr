// The size of an eye's picture that a page works with. A page that bends its picture gets a wider lens, and that has more pixels. Some games
// bend it for a few seconds only, while the car is shaken or something passes by: to make all their buffers anew for that, and again after it,
// is two hitches, and many begin their own search for the right quality again. So a wider picture that has just come has to last first. Until
// then the page draws as many pixels as before, for the wider lens.
const NEW = 300; // frames: the player has just come in, and the page is busy anyway
const LASTS = 1080; // frames: about 15 seconds

export type Size = readonly [number, number];
const same = (a: Size, b: Size): boolean => a[0] === b[0] && a[1] === b[1];

export class EyeSize {
  size: Size = [0, 0];
  private headset: Size = [0, 0];
  private frames = 0;
  private other = 0;

  /** Once a frame. `headset`: what an eye of it has, `lens`: what the eye's lens for the page has. True: the page has to hear of another size. */
  take(headset: Size, lens: Size): boolean {
    const early = this.frames++ < NEW || !same(headset, this.headset);
    this.headset = headset;
    this.other = same(lens, this.size) ? 0 : this.other + 1;
    if (!this.other || (!early && this.other < LASTS)) return false;
    this.size = lens;
    this.other = 0;
    return true;
  }
}
