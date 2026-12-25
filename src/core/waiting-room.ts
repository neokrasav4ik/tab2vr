// What the player sees while a game has thrown its 3D view away and has not made the next one yet: a dark room with a line of text.
// It draws with a small WebGL context of its own, because the page has none to lend; a session for WebGPU takes only pictures of a WebGPU device.
import { GpuEyes } from './gpu-eyes';
import { multiply, type GpuOver } from './gpu-screen';

const TEXT = ['The game is loading…', 'To leave VR, hold Y'];
const DISTANCE = 2, WIDTH = 1.4, HEIGHT = 0.35; // meters
const LINGER = 1000; // ms: the headset shows the last picture of the room until the page's first one is there

const VERTEX = `#version 300 es
uniform mat4 projection, view;
uniform vec3 middle, right;
out vec2 st;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  st = vec2(p.x, 1.0 - p.y);
  gl_Position = projection * view * vec4(middle + right * (p.x - 0.5) * ${WIDTH.toFixed(2)} + vec3(0.0, (p.y - 0.5) * ${HEIGHT.toFixed(2)}, 0.0), 1.0);
}`;
const FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D map;
in vec2 st;
out vec4 color;
void main() { color = texture(map, st); }`;

/** Straight ahead of a head with this pose (a column-major matrix), on its level: the middle of the text, and its right side. */
export function textPlace(m: ArrayLike<number>): { middle: [number, number, number]; right: [number, number, number] } {
  const yaw = Math.atan2(m[8]!, m[10]!), s = Math.sin(yaw), c = Math.cos(yaw);
  return { middle: [m[12]! - s * DISTANCE, m[13]!, m[14]! - c * DISTANCE], right: [c, 0, -s] };
}

export class WaitingRoom {
  private closed = false;
  private place: ReturnType<typeof textPlace> | null = null;

  /** `onFrame`: once per headset frame, so that the controllers go on working. */
  static async open(win: Window & typeof globalThis, session: XRSession, onFrame: () => void): Promise<{ close(): void }> {
    if (session.enabledFeatures?.includes('webgpu')) return GpuRoom.make(win, session, onFrame);
    const canvas = win.document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const gl = canvas.getContext('webgl2', { xrCompatible: true, depth: false });
    if (!gl) throw new Error('no WebGL context for it');
    const room = new WaitingRoom(win, session, gl, onFrame);
    try {
      await gl.makeXRCompatible?.();
      const space = await session.requestReferenceSpace('local');
      const layer = new XRWebGLLayer(session, gl, { antialias: false, depth: false, stencil: false, framebufferScaleFactor: 0.5 });
      await session.updateRenderState({ baseLayer: layer });
      room.show(layer, space);
    } catch (e) { room.close(); throw e; }
    return room;
  }

  private constructor(private readonly win: Window, private readonly session: XRSession, private readonly gl: WebGL2RenderingContext, private readonly onFrame: () => void) {}

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.win.setTimeout(() => {
      this.gl.getExtension('WEBGL_lose_context')?.loseContext(); // the memory is needed at once, not when the browser gets to it
      (this.gl.canvas as HTMLCanvasElement).remove();
    }, LINGER);
  }

  private show(layer: XRWebGLLayer, space: XRReferenceSpace): void {
    const { gl, session } = this;
    const at = this.prepare();
    const frame = (_: number, f: XRFrame) => {
      if (this.closed) return;
      session.requestAnimationFrame(frame);
      this.onFrame();
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
      gl.clearColor(0.02, 0.025, 0.035, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const pose = f.getViewerPose(space);
      if (!pose) return;
      this.place ??= textPlace(pose.transform.matrix);
      gl.uniform3fv(at.middle, this.place.middle);
      gl.uniform3fv(at.right, this.place.right);
      for (const view of pose.views) {
        const v = layer.getViewport(view);
        if (!v) continue;
        gl.viewport(v.x, v.y, v.width, v.height);
        gl.uniformMatrix4fv(at.projection, false, view.projectionMatrix);
        gl.uniformMatrix4fv(at.view, false, view.transform.inverse.matrix);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };
    session.requestAnimationFrame(frame);
  }

  private prepare(): Record<'projection' | 'view' | 'middle' | 'right', WebGLUniformLocation | null> {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('its shader: ' + gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawText(this.win.document));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    const at = (name: string) => gl.getUniformLocation(program, name);
    return { projection: at('projection'), view: at('view'), middle: at('middle'), right: at('right') };
  }
}

/** The same room, drawn with WebGPU. */
class GpuRoom {
  private closed = false;
  private place: number[] | null = null;
  private readonly over: GpuOver;

  static async make(win: Window & typeof globalThis, session: XRSession, onFrame: () => void): Promise<GpuRoom> {
    const adapter = await win.navigator.gpu.requestAdapter({ xrCompatible: true } as GPURequestAdapterOptions);
    if (!adapter) throw new Error('no graphics card for it');
    const device = await adapter.requestDevice();
    try {
      const space = await session.requestReferenceSpace('local');
      return new GpuRoom(win, session, device, new GpuEyes(win, session, device), space, onFrame);
    } catch (e) { device.destroy(); throw e; }
  }

  private constructor(private readonly win: Window, session: XRSession, private readonly device: GPUDevice, eyes: GpuEyes, space: XRReferenceSpace, onFrame: () => void) {
    const text = drawText(win.document), size: [number, number] = [text.width, text.height];
    const texture = device.createTexture({ size, format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    device.queue.copyExternalImageToTexture({ source: text }, { texture, premultipliedAlpha: true }, size);
    const places = new Map<XREye, GPUBuffer>();
    this.over = { draw: (pass, pipeline, sampler, view) => {
      let buffer = places.get(view.eye);
      if (!buffer) places.set(view.eye, buffer = device.createBuffer({ size: 4 * 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
      device.queue.writeBuffer(buffer, 0, new Float32Array(multiply(multiply(view.projectionMatrix, view.transform.inverse.matrix), this.place!)));
      pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView() }, { binding: 1, resource: sampler }] }));
      pass.setBindGroup(1, device.createBindGroup({ layout: pipeline.getBindGroupLayout(1), entries: [{ binding: 0, resource: { buffer } }] }));
      pass.draw(4);
    } };
    const frame = (_: number, f: XRFrame) => {
      if (this.closed) return;
      session.requestAnimationFrame(frame);
      onFrame();
      const pose = f.getViewerPose(space);
      if (!pose) return;
      if (!this.place) {
        const { middle, right } = textPlace(pose.transform.matrix);
        this.place = [...right.map((n) => n * WIDTH), 0, 0, HEIGHT, 0, 0, 0, 0, 1, 0, ...middle, 1];
      }
      for (const view of pose.views) eyes.show(null, view, [this.over]);
    };
    session.requestAnimationFrame(frame);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.win.setTimeout(() => this.device.destroy(), LINGER);
  }
}

function drawText(doc: Document): HTMLCanvasElement {
  const c = doc.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(5,6,9)';
  g.fillRect(0, 0, c.width, c.height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.font = '600 72px system-ui, sans-serif';
  g.fillText(TEXT[0]!, 512, 90);
  g.fillStyle = '#9aa4b8';
  g.font = '44px system-ui, sans-serif';
  g.fillText(TEXT[1]!, 512, 185);
  return c;
}
