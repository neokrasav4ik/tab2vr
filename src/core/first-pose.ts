// When the head's place can be trusted to say what is straight ahead. A session starts hidden, and a big world may take seconds
// for its first frame: until the headset really shows the page, its poses may be old or made up.
const STEADY = 8; // good frames in a row
const GAP = 250; // ms between frames: the page has held up the headset, what comes next may be old
const PATIENCE = 180; // frames: some headsets never know their position for sure

export class FirstPose {
  private good = 0;
  private seen = 0;
  private last = -Infinity;

  /** Call once a frame. True once the pose is good. */
  step(now: number, visibility: string, pose: { emulatedPosition: boolean } | null | undefined): boolean {
    const late = now - this.last > GAP;
    this.last = now;
    if (visibility !== 'visible' || !pose) { this.good = 0; return false; }
    this.seen++;
    this.good = pose.emulatedPosition || late ? 0 : this.good + 1;
    return this.good >= STEADY || this.seen >= PATIENCE;
  }
}
