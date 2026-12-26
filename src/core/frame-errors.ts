/** Numbers differ from frame to frame: "the radius (-0.31) is negative". */
const nameOf = (e: unknown) => String((e as Error)?.message ?? e).replace(/\d+/g, '0').slice(0, 200);

const GO_ON = 60; // frames: many pages wait until their window has come to rest

/** Which errors in the frames of a page are its own, whatever size it has been told, and which one came with a new size. */
export class FrameErrors {
  private readonly own = new Set<string>();
  private blamed: string | null = null;

  private from = 0;
  private last = -Infinity;

  /**
   * In headset frame `n` the page has failed and would stand still for good. 'first': it has been fine until now. 'more': it is still getting over that.
   * null: it doesn't.
   */
  again(n: number): 'first' | 'more' | null {
    const first = n < this.last || n > this.last + 1;
    if (first) this.from = n;
    this.last = n;
    return first ? 'first' : n - this.from < GO_ON ? 'more' : null;
  }

  /** The page fails like this at a size that it can live with, too. */
  knows(e: unknown): boolean { return this.own.has(nameOf(e)); }

  /** The new size is taken for the cause. */
  blame(e: unknown): void { this.blamed = this.knows(e) ? null : nameOf(e); }

  /** It has failed at a size that it is used to. True: just like it did when the size was blamed, so the size wasn't the cause. */
  usual(e: unknown): boolean {
    const name = nameOf(e), wrong = name === this.blamed;
    if (this.own.size < 100) this.own.add(name);
    if (wrong) this.blamed = null;
    return wrong;
  }
}
