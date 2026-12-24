// How long the reading of the page may hold it up at a time. A busy page serves a timer only once in a frame: a piece of 1 ms each
// makes a second and more out of 40 ms of work. During play that does no harm, and every ms more would cost frames. But when the player has just
// pressed something in a menu, or the page has let go of the mouse, he waits for our screen: then a piece grows with the time that we have waited for it.

const PIECE = 1, LONGEST = 5; // ms
const SHARE = 0.2; // of the time: what we take as well when all timers come at once
const HURRY = 2500; // ms: a menu fades out, and is read twice after that

export class ReadingPace {
  private until = -Infinity;
  private left = 0;

  /** The page is about to look different, and the player waits for it. */
  hurry(now: number): void { this.until = now + HURRY; }

  /** ms for the piece that begins now. */
  piece(now: number): number {
    return now < this.until ? Math.min(LONGEST, Math.max(PIECE, (now - this.left) * SHARE)) : PIECE;
  }

  /** A piece has ended, or a reading begins. */
  ends(now: number): void { this.left = now; }

  reset(): void { this.until = -Infinity; }
}
