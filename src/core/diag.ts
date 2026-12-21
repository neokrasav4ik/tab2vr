// Frame statistics and the diagnostic report.

export class FrameStats {
  frames = 0;
  /** frame interval / all our and the page's JS in it, ms (smoothed) */
  interval = 0;
  js = 0;
  private last = 0;

  begin(now: number): void {
    const dt = now - this.last;
    if (this.last && dt < 250) this.interval = this.interval ? this.interval * 0.95 + dt * 0.05 : dt;
    this.last = now;
    this.frames++;
  }
  end(now: number): void {
    const ms = now - this.last;
    this.js = this.js ? this.js * 0.95 + ms * 0.05 : ms;
  }
}

/** Known problems that can be recognised from the numbers. */
export function hints(s: { frames: number; interval: number; js: number }, headsetHz: number | null): string[] {
  const out: string[] = [];
  // Coarse Windows timer: frames arrive every ~15.6 ms although there is little work and the headset is faster.
  if (s.frames > 300 && s.interval > 14.8 && s.interval < 16.4 && s.js < 7 && (headsetHz ?? 0) > 70) {
    out.push('Stuck at ~65 fps with little work per frame: looks like the coarse Windows system timer, not this site.');
  }
  return out;
}

export function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}
