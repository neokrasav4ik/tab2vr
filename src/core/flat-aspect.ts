// Told that its window is one eye, a page gives its camera the shape of that, nearly a square. It is right for the picture. But games also ask their camera
// for it to decide how the world is shown: "this is a phone held upright", so the camera stands further away and the fighters are small, or the view gets
// wider. So the page reads the shape of its own window from its camera, as on the monitor, until it starts to draw. From then on it is the eye's.
import type { PerspectiveCamera } from './three';

const SAME = 0.02;
const ofCamera = new WeakMap<PerspectiveCamera, FlatAspect>();
/** What a camera had on the monitor: kept from one session to the next, and when the page's pipeline is watched anew. */
const onMonitor = new WeakMap<PerspectiveCamera, number>();
const like = (a: number, b: number) => Math.abs(a / b - 1) < SAME;

/** What the page itself reads from this camera before it draws. */
export const pageAspect = (camera: PerspectiveCamera): number => ofCamera.get(camera)?.flat ?? camera.aspect;

/** What its picture is drawn with. */
export const realAspect = (camera: PerspectiveCamera): number => ofCamera.get(camera)?.whole(() => camera.aspect) ?? camera.aspect;
/** The shape that the page has been told last: what watches its pipeline may have been made anew since. */
let told = NaN;

export class FlatAspect {
  /** The page draws, or takes its new size: the camera says what it has. */
  drawing = false;
  private own: number;
  private readonly on: boolean;

  /** `eye`: the shape that the page has been told, NaN: it has not been told any. `lens`: of the eye itself, where that is another one. */
  constructor(private readonly camera: PerspectiveCamera, private readonly win: Pick<Window, 'innerWidth' | 'innerHeight'>, private readonly eye: () => number, private readonly lens: () => number = () => NaN) {
    this.own = camera.aspect;
    const d = Object.getOwnPropertyDescriptor(camera, 'aspect');
    this.on = !!d && 'value' in d && !!d.configurable && !ofCamera.has(camera);
    if (!this.on) return;
    if (!onMonitor.has(camera) && !this.isEyes) onMonitor.set(camera, this.own);
    ofCamera.set(camera, this);
    const self = this;
    Object.defineProperty(camera, 'aspect', {
      configurable: true, enumerable: true,
      get: () => (self.drawing ? self.own : self.flat),
      set: (value: number) => {
        self.own = value;
        if (!self.drawing && !self.isEyes) onMonitor.set(camera, value);
      },
    });
  }

  private get isEyes(): boolean { told = this.eye() || told; return like(this.own, told) || like(this.own, this.lens()); }

  /** The page's own shape, if what it has now is only that of an eye. */
  get flat(): number { return this.isEyes ? onMonitor.get(this.camera) ?? this.win.innerWidth / this.win.innerHeight : this.own; }

  /** `run` sees what the camera really has. */
  whole<T>(run: () => T): T {
    const { drawing } = this;
    this.drawing = true;
    try { return run(); } finally { this.drawing = drawing; }
  }

  dispose(): void {
    if (!this.on || ofCamera.get(this.camera) !== this) return;
    ofCamera.delete(this.camera);
    Object.defineProperty(this.camera, 'aspect', { value: this.own, configurable: true, enumerable: true, writable: true });
  }
}
