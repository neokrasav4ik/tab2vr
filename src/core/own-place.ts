// Pages keep some things relative to where their camera stands: a map of the sun's shadows, a fog, a far city. They work out where those are
// once a frame, and tell the shader in every draw how the view lies to their camera. For an eye the camera is somewhere else, and with it
// the shadows would be shifted by the way from the camera to the eye: a place in the sun for one eye, in the shade for the other.
// Who asks both for the camera that is drawn with and for its own one tells the two apart: its own one is where the page has left it then.
import type { PerspectiveCamera } from './three';

const VIEW = ['matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse'] as const;
const ALL = ['matrixWorld', ...VIEW] as const;
const TRIES = 3; // calls until it is known what a function of the page asks for

/** What three.js tells a function that sets a number of a shader. */
interface Frame { camera?: unknown }
type Update = (this: unknown, frame: Frame, ...rest: unknown[]) => unknown;
/** A number of a shader that is set anew for a draw. */
export interface Updated { update?: Update; getUpdateType?(): string }

/** What three.js draws with, and what it has bound for a draw. */
export interface Drawing { draw(object: { getBindings(): ReadonlyArray<{ bindings: ReadonlyArray<{ uniforms?: Array<{ nodeUniform?: { node?: Updated } }> }> }> }, info: unknown): void }

/** The camera as the eye that it looks through. The page's own one can stand somewhere else meanwhile. */
function eyeOf(camera: PerspectiveCamera, asked: () => void): PerspectiveCamera {
  const eye = Object.create(camera) as PerspectiveCamera, still = { value: () => {}, configurable: true };
  Object.defineProperties(eye, { updateMatrixWorld: still, updateWorldMatrix: still });
  for (const k of ALL) {
    const m = camera[k].clone();
    Object.defineProperty(eye, k, { configurable: true, get: () => { asked(); return m; } });
  }
  return eye;
}

export class OwnPlace {
  private readonly known = new WeakSet<Updated>();
  private readonly restore: Array<() => void> = [];
  /** The camera that is an eye at the moment, and where the page has left it. */
  private now: { camera: PerspectiveCamera; home: ArrayLike<number> } | null = null;

  /** Draws with the camera at an eye. */
  during(camera: PerspectiveCamera, home: ArrayLike<number>, draw: () => void): void {
    const outer = this.now;
    this.now = { camera, home };
    try { draw(); } finally { this.now = outer; }
  }

  /** A shader reads this number. */
  watch(node: Updated): void {
    if (this.known.has(node)) return;
    this.known.add(node);
    const own = Object.getOwnPropertyDescriptor(node, 'update'), { update } = node; // the page's functions are set on the number itself
    if (!own?.writable || !update || (node.getUpdateType?.() ?? 'none') === 'none') return;
    const self = this;
    let tries = 0, both = false;
    const back = (): void => { if (node.update === mine) node.update = update; };
    const mine: Update = function (frame, ...rest) {
      const { now } = self, run = (): unknown => update.call(this, frame, ...rest);
      if (!now || frame?.camera !== now.camera) return run();
      if (both) return self.apart(now.camera, now.home, frame, run);
      const asked = self.asks(now.camera, frame, run);
      both = asked.both;
      if (both) return self.apart(now.camera, now.home, frame, run);
      if (++tries >= TRIES) back();
      return asked.result;
    };
    node.update = mine;
    this.restore.push(back);
  }

  /** Everything that is drawn passes here, with the numbers that its shader reads. */
  listen(backend: Drawing): void {
    const { draw } = backend, seen = new WeakSet<object>(), self = this;
    let over = false;
    const mine: Drawing['draw'] = function (this: Drawing, object, info) {
      if (!over && self.now && !seen.has(object)) {
        seen.add(object);
        for (const { bindings } of object.getBindings()) for (const { uniforms } of bindings) for (const { nodeUniform } of uniforms ?? []) if (nodeUniform?.node) self.watch(nodeUniform.node);
      }
      draw.call(this, object, info);
    };
    backend.draw = mine;
    this.restore.push(() => { over = true; if (backend.draw === mine) backend.draw = draw; });
  }

  dispose(): void { for (const f of this.restore.splice(0)) f(); }

  /** Which of the two the page looks at. Who wants more of its own camera than where it stands works on the picture, and that is the eye's. */
  private asks(camera: PerspectiveCamera, frame: Frame, run: () => unknown): { both: boolean; result: unknown } {
    let eye = false, place = false, view = false;
    const own = ALL.map((k) => Object.getOwnPropertyDescriptor(camera, k));
    if (own.some((d) => !d?.configurable || !('value' in d))) return { both: false, result: run() };
    frame.camera = eyeOf(camera, () => { eye = true; });
    ALL.forEach((k, i) => {
      const { value } = own[i]!;
      Object.defineProperty(camera, k, { configurable: true, enumerable: true, get: () => { if (i) view = true; else place = true; return value; } });
    });
    try {
      const result = run();
      return { both: eye && place && !view, result };
    } finally {
      ALL.forEach((k, i) => Object.defineProperty(camera, k, own[i]!));
      frame.camera = camera;
    }
  }

  private apart(camera: PerspectiveCamera, home: ArrayLike<number>, frame: Frame, run: () => unknown): unknown {
    const { elements } = camera.matrixWorld, at = elements.slice(), set = (from: ArrayLike<number>): void => { for (let k = 0; k < 16; k++) elements[k] = from[k]!; };
    frame.camera = eyeOf(camera, () => {});
    set(home);
    try { return run(); } finally { set(at); frame.camera = camera; }
  }
}
