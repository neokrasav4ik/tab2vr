// A canvas with the page's HUD reaches the screen in VR a few times a second, while the page draws it anew for each eye of each frame.
// On a page that always starts from an empty canvas, the drawings nobody will see can be left out.
type Ctx = CanvasRenderingContext2D;
const DRAWS = ['fillRect', 'clearRect', 'strokeRect', 'fill', 'stroke', 'fillText', 'strokeText', 'drawImage', 'putImageData'] as const;

export class PictureGate {
  /** null: this frame's drawings are left out */
  private state: 'asked' | 'drawing' | 'drawn' | null = null;
  private readonly undo = new Map<HTMLCanvasElement, () => void>();

  /** The next frame is to be drawn. */
  ask(): void { this.state = 'asked'; }
  /** The frame that was asked for is in the canvas, or there is nothing to wait for. */
  get ready(): boolean { return !this.undo.size || this.state === 'drawn'; }

  /** The page is about to run its frame, for all eyes. */
  begin(): void { this.state = this.state === 'asked' ? 'drawing' : this.state === 'drawing' ? 'drawn' : this.state; }
  /** What the page has put off until its frame is over still gets through. */
  end(later: (f: () => void) => void = (f) => void setTimeout(f)): void {
    if (this.state === 'drawing') later(() => { if (this.state === 'drawing') this.state = 'drawn'; });
  }

  hold(canvas: HTMLCanvasElement): void {
    const ctx = !this.undo.has(canvas) && canvas.getContext('2d');
    if (!ctx) return;
    const own = DRAWS.map((k) => [k, Object.getOwnPropertyDescriptor(ctx, k)] as const);
    for (const k of DRAWS) {
      const draw = ctx[k] as (...args: unknown[]) => void;
      (ctx as unknown as Record<string, unknown>)[k] = (...args: unknown[]) => { if (this.state === 'drawing') draw.apply(ctx, args); };
    }
    this.undo.set(canvas, () => {
      for (const [k, d] of own) if (d) Object.defineProperty(ctx, k, d); else delete (ctx as Partial<Ctx>)[k];
    });
  }

  release(): void {
    for (const undo of this.undo.values()) undo();
    this.undo.clear();
    this.state = null;
  }
}
