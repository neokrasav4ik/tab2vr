import { CameraCopies } from './camera-copies';
import { installCapture } from './capture';
import { FrameStats, gpuName, hints } from './diag';
import { EyeFrames } from './eye-frames';
import { EyePipeline } from './eye-pipeline';
import { Film, findUniform, needsFilm, type PageQuad } from './film';
import { Graphics } from './graphics';
import { HeadCamera } from './head-camera';
import { HoldButton, readHands, VirtualGamepad, type Hand } from './input';
import { KeySender } from './keys';
import { LaserPointer, rayOf, type Laser, type LaserMode } from './laser';
import { LayerParts, withEyeLayers } from './layers';
import { capturePageErrors, Log } from './log';
import { FrameQueue } from './loop';
import { applyPageSettings } from './page-settings';
import { Panel } from './panel';
import { CameraSelector, classifyPass, isViewSized, SceneSelector, type PassKind } from './passes';
import type { Profile } from './profile';
import { findProfile } from './profile';
import { Rig } from './rig';
import { bindSession, sessionOptions, takeXrLoop, type XrInfo } from './session';
import { clearSettings, loadSettings, saveSettings, type Settings } from './settings';
import { ShaderPatches } from './shader-patches';
import { SolidPicture } from './solid-picture';
import { threeRevision, type PerspectiveCamera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from './three';
import { UiMirror } from './ui-mirror';
import type { Ray } from './vr-screen';
import { asGpu, gpuDescription, GpuDevices, gpuProblem, hasGpuBinding, keepPicture, ScenePasses, withOnePicture, withoutHeadset, type GpuRenderer } from './webgpu';

// By now the page and the browser are known to be fine: whatever is missing is on the headset's side.
const NO_SESSION = 'the headset did not let the page in: check that it is on and connected to the PC, wait a few seconds and press Enter VR again. If it keeps failing, restart the browser and the headset\'s link';
const PATCH_EVERY = 45; // frames between looks for new materials of the page

type RenderFn = WebGLRenderer['render'];
type Win = Window & typeof globalThis;

/** Everything we know about one renderer of the page. */
interface View {
  renderer: WebGLRenderer;
  /** the same renderer, if it is a WebGPURenderer */
  gpu: GpuRenderer | null;
  render: RenderFn;
  setAnimationLoop: WebGLRenderer['setAnimationLoop'];
  /** the page's own setAnimationLoop callback */
  pageLoop: XRFrameRequestCallback | null;
  /** the loop that the page wants to run in VR instead of its usual one */
  xrLoop: XRFrameRequestCallback | null;
  selector: SceneSelector<Scene>;
  cameras: CameraSelector<PerspectiveCamera>;
  camera: PerspectiveCamera | null;
  /** canvas width outside VR (three.js resizes the canvas during a session) */
  canvasWidth: number;
  warmedUp: Scene | null;
  /** render() calls we are inside of, and how many of them draw scenes */
  depth: number;
  scenes: number;
  device: object | null;
  /** WebGPU: the device is gone, and three.js can't draw until the page is loaded again */
  lost: boolean;
  graphics: Graphics;
}

export class Tab2VR {
  readonly log: Log;
  readonly settings: Settings;
  readonly profile: Profile | null;
  readonly stats = { main: 0, aux: 0, post: 0, repeated: 0 };
  frameStats = new FrameStats();
  session: XRSession | null = null;
  xrInfo: XrInfo | null = null;

  private views: View[] = [];
  private active: View | null = null;
  private frames: FrameQueue;
  private gamepad: VirtualGamepad;
  private keys: KeySender;
  private film: Film | null = null;
  private filmFailed = false;
  /** the page's own final shader, if the profile names its exposure */
  private pageQuad: PageQuad | null = null;
  /** where the page itself draws the main scene */
  private pageTarget: WebGLRenderTarget | null = null;
  private panel: Panel;
  private ui: UiMirror;
  private pointer: LaserPointer;
  private laser: Laser | null = null;
  private rig: Rig | null = null;
  private headCamera: HeadCamera | null = null;
  private patches: ShaderPatches | null = null;
  private readonly parts = new LayerParts();
  /** WebGPU, when the bare scene goes to the headset */
  private solid: SolidPicture | null = null;
  private eyePipeline: EyePipeline | null = null;
  private copies: CameraCopies | null = null;
  /** the headset's buffer that the page's pipeline draws to */
  private eyeSize: WebGLRenderTarget | null = null;
  private eyeFrames: EyeFrames | null = null;
  private readonly scenePasses = new ScenePasses();
  private readonly devices: GpuDevices;
  /** WebGPU: layers of the main scene, which the page draws through a pipeline that can't run in VR */
  private pipelineLayers = 0;
  private drawingEyes = false;
  private restoreXrLoop: (() => void) | null = null;
  private entering = false;
  private restarting = false;
  private recenterPending = false;
  private xrTarget: WebGLRenderTarget | null = null;
  /** Distance between the eyes as the headset reports it, mm. */
  eyeDistance: number | null = null;
  private inXrFrame = false;
  private mainDrawn = false;
  private idleFrames = 0;
  private holds: HoldButton[];

  constructor(private readonly win: Win, profiles: readonly Profile[], readonly version: string) {
    this.log = new Log('tab2vr.log');
    capturePageErrors(win, this.log);
    this.profile = findProfile(profiles, win.location.href);
    this.settings = loadSettings(this.profile?.settings);
    this.log.info('tab2vr ' + version + ', profile: ' + (this.profile?.id ?? 'auto') + ', page state: ' + win.document.readyState);
    if (this.profile?.pageSettings) applyPageSettings(win.localStorage, this.profile.pageSettings, this.log);
    this.frames = new FrameQueue(win, (e) => this.log.error('page frame error', e));
    this.gamepad = new VirtualGamepad(win, () => this.session, this.profile?.buttons);
    this.keys = new KeySender(win, this.profile?.keys);
    this.holds = [
      new HoldButton('left', 3, 800, () => this.recenter()),
      new HoldButton('left', 5, 1500, () => this.exit()),
      new HoldButton('right', 3, 800, () => this.panel.toggleSettings()),
    ];
    this.devices = new GpuDevices(win, this.log);
    installCapture({ win, antialias: this.settings.antialias, onRenderer: (r, how) => this.attach(r, how) });
    this.panel = new Panel(win, this);
    this.ui = new UiMirror(win, this.log, this.settings, this.panel, () => this.pointer.adjusting, this.profile ?? undefined);
    this.pointer = new LaserPointer(win, this.gamepad.gate, { close: () => this.closeScreen(), changed: () => this.ui.refreshSoon(), barShift: () => this.ui.barShift });
    this.log.onLine(() => this.panel.refresh());
    win.navigator.xr?.isSessionSupported('immersive-vr').then(
      (ok) => this.log.info('headset: ' + (ok ? 'available' : 'not found')),
      (e) => this.log.info('headset check failed: ' + (e as Error).message),
    );
  }

  get presenting(): boolean { return this.session !== null; }
  /** On WebGPU pages the headset's buffer has a fixed size: only pages that run their own pipeline can draw at another one. */
  get scaling(): 'restart' | 'live' | 'none' { return !this.usesWebGpu ? 'restart' : this.profile?.eyePipeline ? 'live' : 'none'; }
  get usesWebGpu(): boolean { return !!(this.active ?? this.pickView() ?? this.views[0])?.gpu; }
  /** Is there a 3D view to go into? */
  get ready(): boolean { return this.pickView() !== null; }

  // ------------------------------------------------------------- the page's renderer

  private attach(renderer: WebGLRenderer, how: string): void {
    if (this.views.some((v) => v.renderer === renderer)) return;
    const gpu = asGpu(renderer);
    const v: View = {
      renderer, gpu, render: renderer.render, setAnimationLoop: renderer.setAnimationLoop,
      pageLoop: null, xrLoop: null, selector: new SceneSelector(), cameras: new CameraSelector(), camera: null,
      canvasWidth: renderer.domElement.width, warmedUp: null, depth: 0, scenes: 0, device: null, lost: false, graphics: new Graphics(renderer),
    };
    this.views.push(v);
    this.log.info('renderer #' + this.views.length + ' found (' + how + '), ' + (gpu ? 'WebGPU, ' : '') + 'three r' + threeRevision(this.win));
    // A WebGPURenderer has no device yet; its context must not be touched before the page does.
    if (gpu) this.log.info('WebGPU in VR (XRGPUBinding): ' + (hasGpuBinding(this.win) ? 'available' : 'off in this browser'));
    else try {
      const gl = renderer.getContext();
      this.log.info('GPU: ' + gpuName(gl) + ', xrCompatible=' + gl.getContextAttributes()?.xrCompatible);
    } catch (e) { this.log.error('GPU info', e); }
    renderer.domElement.addEventListener('webglcontextlost', () => {
      this.log.info('WebGL context lost (out of GPU memory?): reload the page');
      if (this.active === v) this.exit();
    });

    const self = this;
    renderer.render = function (this: WebGLRenderer, ...args: Parameters<RenderFn>) {
      const scenes = (args[0] as Scene)?.isScene ? 1 : 0;
      v.depth++;
      v.scenes += scenes;
      try { self.onRender(v, args); } finally { v.depth--; v.scenes -= scenes; }
    };
    renderer.setAnimationLoop = (cb) => {
      v.pageLoop = cb;
      if (this.active !== v) return v.setAnimationLoop.call(renderer, cb);
      return (gpu ? Promise.resolve() : undefined) as void; // WebGPURenderer: a page may wait for it
    };
  }

  /** The device exists from the page's first draw on. */
  private watchDevice(v: View): void {
    const device = v.gpu?.backend.device;
    if (!device || v.device) return;
    v.device = device;
    this.log.info('GPU: ' + gpuDescription(v.gpu!) + ', ready for a headset: ' + this.devices.ready(v.gpu!));
    let errors = 0;
    device.addEventListener('uncapturederror', (e) => {
      if (++errors <= 5) this.log.error('WebGPU error', (e as Event & { error?: Error }).error?.message);
    });
    void device.lost.then(({ message }) => {
      v.lost = true;
      this.log.info('WebGPU device lost: reload the page. ' + message);
      if (this.active === v) this.exit();
    });
  }

  private onRender(v: View, args: Parameters<RenderFn>): void {
    if (this.drawingEyes) { v.render.apply(v.renderer, args); return; }
    const [scene, camera] = args as [Scene, PerspectiveCamera];
    const r = v.renderer;
    const target = r.getRenderTarget() as WebGLRenderTarget | null;
    const inVr = this.active === v;
    if (!inVr) v.canvasWidth = r.domElement.width;
    this.watchDevice(v);

    const info = {
      isScene: !!scene?.isScene, isPerspective: !!camera?.isPerspectiveCamera, isMainScene: false,
      // A WebGPU pipeline draws the world from inside its full-screen quad.
      nested: v.gpu && !inVr ? v.scenes > 1 : v.depth > 1, toScreen: target === null || target === this.xrTarget,
      viewSized: isViewSized(target, v.canvasWidth), afterMain: this.mainDrawn,
    };
    const candidate = info.isScene && info.isPerspective && !info.nested && info.viewSized;
    const width = target && target !== this.xrTarget ? target.width : v.canvasWidth;
    const name = this.profile?.exposureUniform;
    if (name && !this.pageQuad && !info.isPerspective) {
      const exposure = findUniform(scene, name);
      if (exposure) this.pageQuad = { object: scene, camera, exposure };
    }

    if (!inVr) {
      const before = r.info.autoReset && !v.gpu ? 0 : // WebGPURenderer resets the counters once a frame
        r.info.render.triangles;
      v.render.apply(r, args);
      if (candidate) this.noteCandidate(v, scene, camera, width, r.info.render.triangles - before);
      return;
    }

    if (this.eyePipeline && !this.inXrFrame && this.eyeSize) {
      this.eyePipeline.prepare(this.eyeSize, info.toScreen, () => { v.render.apply(r, args); });
      return;
    }
    if (candidate) info.isMainScene = this.noteCandidate(v, scene, camera, width, null);
    if (this.eyeFrames?.target) { this.drawEyeFrame(v, args, target, info.isMainScene); return; }
    // With the pipeline for each eye, the world comes from the pipeline: other draws of it are the page's preparations.
    if (this.eyePipeline && !info.toScreen) info.isMainScene = false;
    if (this.profile?.depthPrepass && target?.depthTexture) info.isMainScene = false;
    const kind: PassKind = classifyPass(info);
    this.stats[kind]++;
    if (kind === 'main') {
      const layers = this.parts.next(camera.layers.mask);
      if (layers === null) return;
      this.pageTarget = target === this.xrTarget ? null : target;
      this.drawXr(v, scene, camera, layers);
    }
    else if (kind === 'aux') {
      if (this.profile?.skipHelpers && !info.nested) return;
      const enabled = r.xr.enabled;
      const draw = () => { v.render.apply(r, args); };
      r.xr.enabled = false;
      try { if (v.gpu) withoutHeadset(v.gpu, draw); else draw(); } finally { r.xr.enabled = enabled; }
    }
    else if (v.gpu && info.toScreen && !info.isScene) {
      if (this.eyePipeline?.takes(scene)) { this.stats.post--; this.stats.main++; this.drawEyes(v, (p, cam, eyes, to) => { p.draw(scene, camera, cam, eyes, to); return true; }); }
      else this.notePipeline(v, scene);
    }
  }

  /**
   * The pipeline is skipped in VR, and the scene it would have drawn goes straight to the headset. That happens after
   * the page's frame: right now the renderer has the pipeline's colour settings, not the page's.
   */
  private notePipeline(v: View, quad: Scene): void {
    for (const p of this.scenePasses.of(quad)) {
      if (this.noteCandidate(v, p.scene, p.camera, v.canvasWidth, null)) this.pipelineLayers |= p.mask;
    }
  }

  /** Everything the page draws for one eye. Its canvas is that eye's part of the headset's picture. */
  private drawEyeFrame(v: View, args: Parameters<RenderFn>, target: WebGLRenderTarget | null, main: boolean): void {
    const r = v.renderer;
    const toScreen = target === null || target === this.xrTarget;
    const draw = () => { v.render.apply(r, args); };
    this.stats[main ? 'main' : toScreen ? 'post' : 'aux']++;
    if (this.patches && !(args[1] as PerspectiveCamera).isPerspectiveCamera) this.patches.apply(args[0] as Scene); // the page's full-screen shaders
    if (toScreen) { r.setRenderTarget(this.eyeFrames!.target); this.mainDrawn = true; }
    try { if (main) v.graphics.draw(this.frameStats.frames, this.settings, draw); else draw(); } finally { if (toScreen) r.setRenderTarget(target); }
  }

  /** The page's own pipeline, once for each eye. */
  private drawEyes(v: View, draw: (p: EyePipeline, camera: PerspectiveCamera, eyes: PerspectiveCamera[], target: WebGLRenderTarget) => boolean): void {
    const target = v.gpu?.getOutputRenderTarget();
    if (!this.inXrFrame || !this.rig || !this.eyePipeline || !v.camera || !target) return;
    this.eyeSize = target;
    this.recenterIfAsked();
    this.followPage(v.camera);
    v.renderer.xr.updateCamera(this.rig.eye);
    this.drawingEyes = true;
    try {
      if (draw(this.eyePipeline, v.camera, v.renderer.xr.getCamera().cameras, target)) this.mainDrawn = true;
    } finally { this.drawingEyes = false; }
  }

  /** A camera that already follows the head has moved the rig itself. */
  private followPage(camera: PerspectiveCamera): void {
    if (!this.headCamera?.applied || this.headCamera.camera !== camera) this.rig!.follow(camera, this.settings);
  }

  private noteCandidate(v: View, scene: Scene, camera: PerspectiveCamera, width: number, triangles: number | null): boolean {
    const prev = v.selector.main;
    const isMain = v.selector.seen(scene, this.win.performance.now(), triangles);
    if (!isMain) return false;
    if (prev !== scene) v.cameras.reset();
    if (!v.cameras.seen(camera, width, this.win.performance.now())) return false;
    v.camera = camera;
    if (prev !== scene) {
      this.log.info(prev ? 'main scene switched' : 'main scene found');
      if (this.active === v) { v.graphics.apply(scene, this.settings); this.patchShaders(scene); }
      this.win.setTimeout(() => void this.warmUp(v), 1500);
    }
    return true;
  }

  /** Drawing straight to the headset needs other shader variants than the page's own targets: compile them early. */
  private async warmUp(v: View): Promise<void> {
    const scene = v.selector.main;
    if (v.gpu) return; // it compiles for a pair of eyes only during a session
    if (this.presenting || this.entering || !scene || !v.camera || v.warmedUp === scene) return;
    v.warmedUp = scene;
    const r = v.renderer;
    const prev = r.getRenderTarget();
    try {
      r.setRenderTarget(null);
      // compileAsync picks the programs synchronously and only then waits for the GPU driver.
      const done = r.compileAsync ? r.compileAsync(scene, v.camera) : r.compile(scene, v.camera);
      r.setRenderTarget(prev);
      await done;
      this.log.info('shaders warmed up');
    } catch (e) {
      r.setRenderTarget(prev);
      this.log.error('shader warm-up', e);
    }
  }

  private pickView(): View | null {
    let best: View | null = null;
    for (const v of this.views) {
      if (v.selector.main && v.camera && (!best || v.canvasWidth > best.canvasWidth)) best = v;
    }
    return best;
  }

  // ------------------------------------------------------------- VR session

  /** Must be called from a user gesture. */
  async enter(): Promise<void> {
    if (this.entering || this.session) return;
    const v = this.pickView();
    if (!v) return this.log.info(this.views.length ? 'no 3D scene yet: start the game first' : 'no three.js renderer on this page yet');
    if (!this.win.navigator.xr) return this.log.info('this browser has no WebXR');
    if (v.renderer.xr.isPresenting) return this.log.info('the page is already in VR on its own');
    const problem = v.gpu && gpuProblem({
      revision: threeRevision(this.win), webgpu: !!v.gpu.backend.isWebGPUBackend, binding: hasGpuBinding(this.win), deviceReady: this.devices.ready(v.gpu), lost: v.lost,
    });
    if (problem) return this.log.info(problem);
    if (!v.gpu && v.renderer.getContext().isContextLost()) return this.log.info('WebGL context is lost: reload the page');
    this.entering = true;
    let session: XRSession | null = null;
    let ended = false;
    try {
      this.log.info('step 1/4: asking for a VR session');
      session = await this.win.navigator.xr.requestSession('immersive-vr', sessionOptions(!!v.gpu));
      session.addEventListener('end', () => { ended = true; });
      session.addEventListener('visibilitychange', () => this.log.info('session visibility: ' + session?.visibilityState));
      this.log.info('step 2/4: session granted, connecting three.js');
      this.rig = new Rig(v.camera!, this.profile?.followPitch);
      this.frameStats = new FrameStats();
      this.idleFrames = 0;
      this.active = v;
      v.graphics.apply(v.selector.main!, this.settings);
      if (v.gpu && this.profile?.eyePipeline) {
        this.copies = new CameraCopies(v.camera!);
        this.eyePipeline = new EyePipeline(v.renderer, v.gpu, v.render, () => v.selector.main, this.copies, () => this.settings.framebufferScale);
      }
      if (this.profile?.headCamera) this.followHead(v, v.camera!);
      if (this.profile?.eyeFrames && !v.gpu) this.eyeFrames = new EyeFrames(this.win, v.renderer, v.camera!, this.rig, this.settings, this.profile.marks ?? []);
      const view = this.headCamera?.viewProjection ?? (this.eyeFrames ? v.camera!.matrixWorldInverse : undefined);
      if (this.profile?.shaders && view && !v.gpu) this.patches = new ShaderPatches(this.profile.shaders, view);
      this.patchShaders(v.selector.main!);
      v.setAnimationLoop.call(v.renderer, (t, f) => this.onFrame(v, t, f));
      this.restoreXrLoop = takeXrLoop(v.renderer, (cb) => { v.xrLoop = cb; });
      this.xrInfo = await bindSession(this.win, v.renderer, session, this.settings, this.log);
      if (ended) throw new Error('the session ended while starting');
      session.addEventListener('end', () => this.onEnd(v));
      this.log.info('step 3/4: connected, ' + (v.gpu ? 'WebGPU ' : '') + this.xrInfo.layer + ' ' + this.xrInfo.width + 'x' + this.xrInfo.height);
      this.session = session;
      this.frames.redirect = true;
      this.recenterPending = true;
      this.gamepad.announce(true);
      this.watchdog(session);
      this.applyFrameRate();
      this.ui.start();
      this.ui.say('Hold the right stick to open the tab2vr menu', 6000);
    } catch (e) {
      this.log.error('could not enter VR', e);
      if (!session) this.log.info(NO_SESSION);
      if (session && !ended) await session.end().catch(() => {});
      if (this.active) this.onEnd(v);
    } finally {
      this.entering = false;
      this.panel.refresh();
    }
  }

  private followHead(v: View, camera: PerspectiveCamera): void {
    this.headCamera = new HeadCamera(camera, this.rig!, this.settings, () => v.renderer.xr.getCamera().cameras.map((c) => c.projectionMatrix));
  }

  private patchShaders(scene: Scene): void {
    for (const p of this.patches?.apply(scene) ?? []) this.log.info('the page has changed, a shader patch does not fit: ' + p.find.slice(0, 60));
  }

  exit(): void {
    this.session?.end().catch((e) => this.log.error('exit', e));
  }

  /** Some settings only take effect in a new session. Must be called from a user gesture. */
  restart(): void {
    if (!this.session) return void this.enter();
    this.restarting = true;
    this.exit();
  }

  change(changed: Partial<Settings>): void {
    Object.assign(this.settings, changed);
    saveSettings(changed);
    this.settingsChanged(Object.keys(changed));
  }

  resetSettings(): void {
    clearSettings();
    Object.assign(this.settings, loadSettings(this.profile?.settings));
    this.settingsChanged(Object.keys(this.settings));
  }

  private settingsChanged(keys: string[]): void {
    const v = this.active;
    if (v?.selector.main && keys.some((k) => /shadow/i.test(k))) v.graphics.apply(v.selector.main, this.settings);
    if (keys.includes('frameRate')) this.applyFrameRate();
    this.panel.refresh();
  }

  /** Moves the view, meters. */
  moveView(forward: number, up: number): void {
    const round = (n: number) => Math.round(n * 100) / 100;
    this.change({ forward: round(this.settings.forward + forward), up: round(this.settings.up + up) });
    this.sayView();
  }
  resetView(): void {
    this.change({ forward: 0, up: 0, chase: false, worldScale: this.profile?.settings?.worldScale ?? 1 });
    this.sayView();
  }
  toggleChase(): void {
    this.change({ chase: !this.settings.chase });
    this.sayView();
  }
  private sayView(): void {
    const { chase, forward, up } = this.settings;
    this.ui.say(`View: ${chase ? 'behind, ' : ''}forward ${forward.toFixed(2)} m, up ${up.toFixed(2)} m`);
  }

  say(text: string): void { this.ui.say(text); }

  /** Until B is pressed, the controller is a mouse for the page. */
  pointAtPage(): void {
    if (!this.session) return;
    if (this.panel.settingsOpen) this.panel.toggleSettings();
    this.ui.pointing = true;
    this.ui.say('Trigger: click, stick: scroll, B: back to the game', 4000);
  }

  private closeScreen(): void {
    if (this.panel.settingsOpen) this.panel.toggleSettings();
    else this.ui.pointing = false;
    this.ui.refreshSoon();
  }

  private laserMode(): LaserMode {
    if (this.panel.settingsOpen) return 'settings';
    if (this.ui.pointing) return 'page';
    return this.ui.state === 'menu' ? 'menu' : 'off';
  }

  private pollLaser(v: View, frame: XRFrame): void {
    const space = v.renderer.xr.getReferenceSpace();
    const sources = this.session?.inputSources ?? [];
    const pads = readHands(sources);
    this.gamepad.gate.update(pads);
    const rays: Partial<Record<Hand, Ray>> = {};
    if (space) for (const s of sources) {
      const ray = s.handedness !== 'none' && rayOf(frame, s, space);
      if (ray) rays[s.handedness as Hand] = ray;
    }
    this.laser = this.pointer.poll(this.laserMode(), this.ui.visible, rays, pads, this.win.performance.now());
  }

  get frameRates(): number[] { return [...(this.session?.supportedFrameRates ?? [])]; }

  private applyFrameRate(): void {
    const s = this.session, hz = this.settings.frameRate;
    if (!s || !hz || !s.updateTargetFrameRate) return;
    if (!this.frameRates.includes(hz)) return this.log.info('the headset does not support ' + hz + ' Hz');
    s.updateTargetFrameRate(hz).then(
      () => this.log.info('headset frame rate: ' + hz + ' Hz'),
      (e) => this.log.error('headset frame rate', e),
    );
  }

  recenter(): void {
    this.recenterPending = true;
    this.log.info('recenter');
    this.ui.say('Recentered');
  }

  private onEnd(v: View): void {
    this.pointer.reset();
    this.keys.release();
    this.film?.dispose();
    this.film = this.pageTarget = null;
    this.filmFailed = false;
    this.laser = null;
    if (this.session) this.gamepad.announce(false);
    this.session = null;
    this.active = null;
    this.xrTarget = null;
    this.rig = null;
    this.headCamera?.dispose();
    const { eyeFrames } = this;
    eyeFrames?.dispose();
    this.eyeFrames = null;
    this.patches?.restore();
    this.solid?.dispose();
    this.solid = null;
    this.eyePipeline?.dispose();
    this.copies?.dispose();
    this.headCamera = this.patches = this.eyePipeline = this.copies = this.eyeSize = null;
    this.parts.reset();
    this.ui.stop();
    v.graphics.restore();
    v.renderer.xr.enabled = false;
    this.restoreXrLoop?.();
    this.restoreXrLoop = v.xrLoop = null;
    v.setAnimationLoop.call(v.renderer, v.pageLoop);
    if (eyeFrames) this.win.setTimeout(() => eyeFrames.leave()); // three.js gives the canvas its size back in its own handler
    this.frames.release();
    this.log.info('VR off, frames shown: ' + this.frameStats.frames);
    this.panel.refresh();
    if (this.restarting) this.win.setTimeout(() => void this.enter(), 400);
    this.restarting = false;
  }

  private watchdog(session: XRSession): void {
    this.win.setTimeout(() => {
      if (this.session === session && this.frameStats.frames === 0) {
        this.log.info('no frames from the headset in 3 s (visibility: ' + session.visibilityState + ')');
      }
    }, 3000);
  }

  private onFrame(v: View, time: number, frame?: XRFrame): void {
    if (!frame || !this.session) {
      // When a session ends, WebGPURenderer calls the loop once without a time, and pages count their next positions from it.
      if (typeof time === 'number') v.pageLoop?.(time, undefined as unknown as XRFrame);
      return;
    }
    const now = () => this.win.performance.now();
    this.frameStats.begin(now());
    if (this.frameStats.frames === 1) this.log.info('step 4/4: first headset frame');
    this.xrTarget = v.renderer.getRenderTarget() as WebGLRenderTarget | null;
    this.inXrFrame = true;
    this.mainDrawn = false;
    this.pipelineLayers = 0;
    if (v.gpu) keepPicture(v.gpu);
    try {
      const hands = readHands(this.session.inputSources);
      for (const h of this.holds) h.poll(hands, now());
      this.placeEyes(v, frame);
      try { this.pollLaser(v, frame); } catch (e) { this.log.error('controller pointer', e); }
      this.keys.poll(hands, this.gamepad.gate);
      if (this.patches && v.selector.main && this.frameStats.frames % PATCH_EVERY === 0) this.patches.apply(v.selector.main);
      this.headCamera?.beginFrame();
      if (v.camera) this.copies?.watch(v.camera);
      if (this.eyeFrames) this.recenterIfAsked();
      const ran = this.eyeFrames && this.xrTarget ? this.eyeFrames.run(this.xrTarget, () => this.runPage(v, time)) : this.runPage(v, time);
      this.copies?.pause();
      this.idleFrames = ran ? 0 : this.idleFrames + 1;
      if (this.idleFrames === 120) this.log.info('the page has stopped drawing frames: it is loading, or it started before tab2vr');
      this.headCamera?.endFrame();
      // The page skipped this frame (e.g. a menu drawn now and then): repeat the view, or the headset goes black.
      if (!this.mainDrawn && this.eyePipeline) this.drawEyes(v, (p, cam, eyes, to) => { this.stats.repeated++; return p.repeat(cam, eyes, to); });
      else if (!this.mainDrawn && v.selector.main && v.camera) {
        this.stats[this.pipelineLayers ? 'main' : 'repeated']++;
        const { autoClear } = v.renderer;
        if (this.pipelineLayers) v.renderer.autoClear = true; // as in the pipeline, whatever the page set for its own draws
        try { this.drawXr(v, v.selector.main, v.camera, this.pipelineLayers || this.parts.all(v.camera.layers.mask)); } finally { v.renderer.autoClear = autoClear; }
      }
      if (this.mainDrawn) this.drawScreen(v);
      if (this.frameStats.frames === 1) this.log.info('first frame drawn' + (v.gpu ? '' : ', GL error: ' + v.renderer.getContext().getError()));
    } catch (e) {
      this.log.error('VR frame error', e);
    } finally {
      this.inXrFrame = false;
      this.headCamera?.endFrame();
      this.parts.endFrame();
      this.frameStats.end(now());
    }
  }

  /** The page's own frame. Returns how many of its callbacks ran. */
  private runPage(v: View, time: number): number {
    let ran = this.frames.flush(time);
    if (v.pageLoop) {
      ran++;
      try { v.pageLoop(time, undefined as unknown as XRFrame); } catch (e) { this.log.error('page frame error', e); }
    }
    // Some versions of React Three Fiber keep their usual loop running as well: one drawing a frame is enough.
    if (v.xrLoop && !this.mainDrawn && !this.pipelineLayers) {
      ran++;
      try { v.xrLoop(time, undefined as unknown as XRFrame); } catch (e) { this.log.error('page frame error', e); }
    }
    return ran;
  }

  private placeEyes(v: View, frame: XRFrame): void {
    const space = v.renderer.xr.getReferenceSpace();
    const views = space && frame.getViewerPose(space)?.views;
    if (!views || !this.rig) return;
    const [a, b] = views.map((e) => e.transform.position);
    if (a && b) this.eyeDistance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * 1000;
    // The world jumping around while its slider is being dragged would be hard on the eyes: wait until it is let go.
    if (!this.pointer.adjusting) this.rig.meter = 1 / this.settings.worldScale;
    this.rig.scaleEyes(v.renderer.xr.getCamera(), views);
  }

  private drawXr(v: View, scene: Scene, camera: PerspectiveCamera, layers: number): void {
    if (!this.inXrFrame || !this.rig) return;
    this.recenterIfAsked();
    const { rig, settings } = this;
    this.followPage(camera);
    rig.eye.layers.mask = layers;
    const r = v.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.xrTarget);
    v.depth++; // whatever the scene renders from inside (mirrors) is a helper pass
    const film = this.filmFor(v, scene);
    try {
      const world = () => v.graphics.draw(this.frameStats.frames, settings, () => withEyeLayers(scene, layers, () => {
        const draw = () => { v.render.call(r, scene, rig.eye); };
        if (!v.gpu) return draw();
        this.solid ??= SolidPicture.for(scene);
        withOnePicture(v.gpu, () => { if (this.solid) this.solid.draw(scene, rig.eye, layers, rig.meter, draw); else draw(); });
      }));
      if (film) {
        const page = this.pageQuad?.exposure.value;
        film.draw(v.render, rig.eye, this.xrTarget, settings.exposure * (typeof page === 'number' ? page : 1), world, this.pageQuad);
      } else world();
    } finally {
      v.depth--;
      r.setRenderTarget(prev);
    }
    this.mainDrawn = true;
  }

  /** The head pose is known only after the first draw, hence recentering from the second frame on. */
  private recenterIfAsked(): void {
    if (!this.recenterPending || this.frameStats.frames <= 2) return;
    this.rig!.recenter();
    this.ui.snap();
    this.recenterPending = false;
  }

  private filmFor(v: View, scene: Scene): Film | null {
    if (v.gpu || !this.settings.filmColors || this.filmFailed || !this.xrInfo?.width || !needsFilm(this.pageTarget, v.renderer.toneMapping)) return null;
    try {
      return (this.film ??= new Film(v.renderer, scene, this.pageTarget, this.xrTarget, this.xrInfo.width, this.xrInfo.height, this.profile?.film));
    } catch (e) {
      this.filmFailed = true;
      this.log.error('no film colours', e);
      return null;
    }
  }

  /** The page's menus and HUD, over the finished picture. */
  private drawScreen(v: View): void {
    if (!this.rig || !v.selector.main) return;
    const r = v.renderer;
    const prev = r.getRenderTarget();
    const target = v.gpu?.getOutputRenderTarget() ?? this.xrTarget;
    r.setRenderTarget(target);
    v.depth++;
    try { this.ui.draw(r, v.render, v.selector.main, target, this.rig, this.laser); } finally {
      v.depth--;
      r.setRenderTarget(prev);
    }
  }

  // ------------------------------------------------------------- diagnostics

  report(): object {
    const f = this.frameStats;
    const hz = this.session?.frameRate ?? this.xrInfo?.frameRate ?? null;
    let gpu = '?';
    try { const v = this.active ?? this.views[0]; if (v) gpu = v.gpu ? gpuDescription(v.gpu) : gpuName(v.renderer.getContext()); } catch { /* lost context */ }
    const { origin, pathname } = this.win.location;
    return {
      version: this.version, url: origin + pathname, browser: this.win.navigator.userAgent,
      three: threeRevision(this.win), api: this.usesWebGpu ? 'WebGPU' : 'WebGL', xrGpuBinding: hasGpuBinding(this.win),
      webGpuSession: !!this.session?.enabledFeatures?.includes('webgpu'), gpu, renderers: this.views.length, sceneFound: this.ready, inVr: this.presenting,
      profile: this.profile?.id ?? null, settings: this.settings, xr: this.xrInfo,
      eyeDistanceMm: this.eyeDistance && +this.eyeDistance.toFixed(1),
      frames: { count: f.frames, intervalMs: +f.interval.toFixed(2), jsMs: +f.js.toFixed(2), headsetHz: hz },
      menuScreen: { state: this.ui.state, texts: this.ui.texts, updateMs: +this.ui.cost.toFixed(1) },
      controllers: [...(this.session?.inputSources ?? [])].map((s) => s.handedness + ' ' + (s.profiles[0] ?? '?')),
      pointer: { mode: this.pointer.mode, clicks: this.pointer.clicks },
      passes: this.stats, hints: hints(f, hz), log: this.log.lines, previousLog: this.log.previous,
    };
  }
}

/** Starts once per page, however many copies are injected. */
export function start(win: Win, profiles: readonly Profile[], version: string): Tab2VR {
  const w = win as unknown as { __tab2vr?: Tab2VR };
  return (w.__tab2vr ??= new Tab2VR(win, profiles, version));
}
