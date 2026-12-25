// A page may give the canvas of its HUD a size when it is told that its window has changed, and lay the HUD out anew for its window in
// each frame. In VR it is told the shape of an eye, and later finds the shape of its window. Then the HUD fills only the top left part of
// that canvas. Which part that is shows in what the page clears before it draws.
interface Size { width: number; height: number }

const LEAST = 0.3; // of each side: less is a part of a HUD that the page draws anew
const SAME = 0.02; // it has the shape of the window
const parts = new WeakMap<HTMLCanvasElement, Size>();

/** What the page uses of this canvas, pixels, from its top left corner. */
export function usedOf(canvas: HTMLCanvasElement): Size {
  const { width, height } = canvas, part = parts.get(canvas);
  return { width: Math.min(width, part?.width ?? width), height: Math.min(height, part?.height ?? height) };
}

/** Notes it from now on. Call before anything else changes how the page draws on it. Returns what undoes it. */
export function noteUsed(canvas: HTMLCanvasElement, win: Pick<Window, 'innerWidth' | 'innerHeight'>): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const { clearRect } = ctx, own = Object.hasOwn(ctx, 'clearRect');
  const noting: typeof clearRect = function (this: CanvasRenderingContext2D, x, y, w, h) {
    const { a, b, c, d, e, f } = this.getTransform(), { width, height } = canvas, right = a * (x + w) + e, bottom = d * (y + h) + f, { innerWidth, innerHeight } = win;
    const all = right > width - 2 && bottom > height - 2, window = Math.abs((right * innerHeight) / (bottom * innerWidth) - 1) < SAME;
    if (!b && !c && a * x + e < 1 && d * y + f < 1 && (all || (window && right > width * LEAST && bottom > height * LEAST))) {
      if (all) parts.delete(canvas);
      else parts.set(canvas, { width: Math.min(width, Math.round(right)), height: Math.min(height, Math.round(bottom)) });
    }
    clearRect.call(this, x, y, w, h);
  };
  ctx.clearRect = noting;
  return () => {
    parts.delete(canvas);
    if (ctx.clearRect !== noting) return;
    if (own) ctx.clearRect = clearRect; else delete (ctx as Partial<CanvasRenderingContext2D>).clearRect;
  };
}
