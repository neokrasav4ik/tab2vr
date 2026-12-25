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

/** What a canvas forgets when it gets another size. */
const STATE = ['fillStyle', 'strokeStyle', 'font', 'textAlign', 'textBaseline', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'globalAlpha', 'globalCompositeOperation', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'imageSmoothingEnabled'] as const;

function enlarge(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, width: number, height: number): void {
  const at = ctx.getTransform(), was = STATE.map((k) => ctx[k]);
  canvas.width = Math.max(canvas.width, width);
  canvas.height = Math.max(canvas.height, height);
  STATE.forEach((k, i) => { (ctx as unknown as Record<string, unknown>)[k] = was[i]; });
  ctx.setTransform(at);
}

/**
 * Notes it from now on. A window may also be larger than the picture of an eye: what the page draws beyond the canvas then would be lost,
 * so it gets a larger one. Call before anything else changes how the page draws on it. Returns what undoes it.
 */
export function noteUsed(canvas: HTMLCanvasElement, win: Pick<Window, 'innerWidth' | 'innerHeight'>): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const page = { clearRect: ctx.clearRect, fillRect: ctx.fillRect, fillText: ctx.fillText }, own = Object.keys(page).filter((k) => Object.hasOwn(ctx, k));
  let short = false, lost = false; // the page has cleared more than there is, and drawn there
  const look = (x: number, y: number): void => {
    if (!short || lost) return;
    const { a, b, c, d, e, f } = ctx.getTransform();
    lost = a * x + c * y + e > canvas.width || b * x + d * y + f > canvas.height;
  };
  const noting: typeof page = {
    clearRect(x, y, w, h) {
      const { a, b, c, d, e, f } = ctx.getTransform(), { innerWidth, innerHeight } = win, right = a * (x + w) + e, bottom = d * (y + h) + f;
      if (!b && !c && a * x + e < 1 && d * y + f < 1) {
        const window = Math.abs((right * innerHeight) / (bottom * innerWidth) - 1) < SAME;
        if (window && lost) enlarge(ctx, canvas, Math.round(right), Math.round(bottom));
        const { width, height } = canvas;
        lost = false;
        short = window && (right > width + 2 || bottom > height + 2);
        if (right > width - 2 && bottom > height - 2) parts.delete(canvas);
        else if (window && right > width * LEAST && bottom > height * LEAST) parts.set(canvas, { width: Math.min(width, Math.round(right)), height: Math.min(height, Math.round(bottom)) });
      }
      page.clearRect.call(ctx, x, y, w, h);
    },
    fillRect(x, y, w, h) { look(x, y); page.fillRect.call(ctx, x, y, w, h); },
    fillText(text, x, y, ...most) { look(x, y); page.fillText.call(ctx, text, x, y, ...most); },
  };
  Object.assign(ctx, noting);
  return () => {
    parts.delete(canvas);
    for (const k of Object.keys(page) as Array<keyof typeof page>) {
      if (ctx[k] !== noting[k]) continue;
      if (own.includes(k)) Object.assign(ctx, { [k]: page[k] }); else delete (ctx as Partial<CanvasRenderingContext2D>)[k];
    }
  };
}
