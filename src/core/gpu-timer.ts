// How long the graphics card works on a frame. The script and the card work side by side, and the slower of them sets the pace:
// without this number a slow card and a slow script look the same in the report.
type Gl = WebGL2RenderingContext;
const TIME_ELAPSED = 0x88bf, DISJOINT = 0x8fbb, CURRENT = 0x8865, RESULT = 0x8866, AVAILABLE = 0x8867;
const EVERY = 8, OFTEN = 3; // frames: a sample now and then is enough

export class GpuTimer {
  private readonly on: boolean;
  private query: WebGLQuery | null = null;
  private running = false;
  private menu = false;
  private frame = 0;
  private asked = 0;

  /** `note`: gets the ms of a frame, whether it showed a menu, and how many ms after the start of that frame the card was done with it. */
  constructor(private readonly gl: Gl, private readonly note: (ms: number, menu: boolean, after: number) => void) {
    // Browsers that hide the card may not have it.
    this.on = typeof gl.createQuery === 'function' && !!gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  /** `eager`: somebody is waiting for the number. */
  begin(menu: boolean, eager = false): void {
    if (!this.on) return;
    this.read();
    // Only one can run at a time, and the page's own comes first.
    if (this.query || ++this.frame % (eager ? OFTEN : EVERY) || this.gl.getQuery(TIME_ELAPSED, CURRENT)) return;
    this.query = this.gl.createQuery();
    if (!this.query) return;
    this.menu = menu;
    this.asked = performance.now();
    this.gl.beginQuery(TIME_ELAPSED, this.query);
    this.running = true;
  }

  end(): void {
    if (!this.running) return;
    this.running = false;
    this.gl.endQuery(TIME_ELAPSED);
  }

  dispose(): void {
    this.end();
    if (this.query) this.gl.deleteQuery(this.query);
    this.query = null;
  }

  private read(): void {
    const { gl, query } = this;
    if (!query || !gl.getQueryParameter(query, AVAILABLE)) return;
    // The card has changed its pace meanwhile: the number means nothing.
    if (!gl.getParameter(DISJOINT)) this.note((gl.getQueryParameter(query, RESULT) as number) / 1e6, this.menu, performance.now() - this.asked);
    gl.deleteQuery(query);
    this.query = null;
  }
}
