// Pages read numbers back from the graphics card (the brightness of the picture) a few frames late, when they are surely there.
// With two runs of the page a frame that is half as long: the card has not finished, and the page stands still until it has.
const PACK_BUFFER = 0x88eb, PACK_BINDING = 0x88ed, COMPLETE = 0x9117, UNSIGNALED = 0x9118, STATUS = 0x9114;
type Gl = WebGL2RenderingContext;

/** A read that isn't ready is left out: the page keeps the numbers it has, and gets the new ones the next time it asks. */
export class LateReads {
  private readonly waiting = new Map<WebGLBuffer, WebGLSync>();

  constructor(private readonly gl: Gl) {
    const { readPixels, getBufferSubData } = gl;
    gl.readPixels = ((...args: unknown[]) => {
      const buffer = typeof args[6] === 'number' ? (gl.getParameter(PACK_BINDING) as WebGLBuffer | null) : null;
      if (buffer && this.busy(buffer)) return; // the numbers on their way would be lost, and on a slow card none would ever arrive
      readPixels.apply(gl, args as unknown as Parameters<Gl['readPixels']>);
      if (!buffer) return;
      this.forget(buffer);
      const sync = gl.fenceSync(COMPLETE, 0);
      if (sync) this.waiting.set(buffer, sync);
    }) as Gl['readPixels'];
    gl.getBufferSubData = ((...args: Parameters<Gl['getBufferSubData']>) => {
      const buffer = args[0] === PACK_BUFFER ? (gl.getParameter(PACK_BINDING) as WebGLBuffer | null) : null;
      if (buffer && this.busy(buffer)) return;
      getBufferSubData.apply(gl, args);
      if (buffer) this.forget(buffer);
    }) as Gl['getBufferSubData'];
  }

  dispose(): void {
    // What was there before are methods of the class.
    delete (this.gl as Partial<Gl>).readPixels;
    delete (this.gl as Partial<Gl>).getBufferSubData;
    for (const buffer of [...this.waiting.keys()]) this.forget(buffer);
  }

  private busy(buffer: WebGLBuffer): boolean {
    const sync = this.waiting.get(buffer);
    return !!sync && this.gl.getSyncParameter(sync, STATUS) === UNSIGNALED;
  }

  private forget(buffer: WebGLBuffer): void {
    this.gl.deleteSync(this.waiting.get(buffer) ?? null);
    this.waiting.delete(buffer);
  }
}
