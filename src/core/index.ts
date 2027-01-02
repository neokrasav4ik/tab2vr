import { Detail, FREE, openMin } from './detail';
import { texturesOf } from './slanted';
import { CameraCopies } from './camera-copies';
import { installCapture } from './capture';
import { cardName, FrameStats, gpuName, hints, takeGlError } from './diag';
import { AIM_AT, cutsAway, EyeFrames, halfOf, standsWith, type Glass } from './eye-frames';
import { FrameErrors } from './frame-errors';
import { asScreen, LensCheck } from './lens-check';
import { glassSize, GlassWatch, hangGlass } from './looking-glass';
import { drawAim } from './marks';
import { onScreen, ViewChain } from './view-chain';
import { OPENS_AGAIN, WithoutGpu } from './without-gpu';
import { EyeNumbers, widerBy } from './eye-numbers';
import { EyePipeline } from './eye-pipeline';
import { CanvasPicture, type HeldPicture } from './held-picture';
import { FirstPose } from './first-pose';
import { OTHER_KIND, WayBack } from './way-back';
import { NextPage, lentTo, type Lent } from './next-page';
import { FreshStart } from './fresh-start';
import { FlatWorld, laidOnPage, openingOf } from './flat-world';
import { SlantWorlds } from './slant-world';
import { FrameSteps } from './frame-steps';
import { GameFrame } from './game-frame';
import { Film, findUniform, needsFilm, type PageQuad } from './film';
import { GpuClock, watchSubmits } from './gpu-clock';
import { GpuTimer } from './gpu-timer';
import { usualPlace } from './gpu-camera';
import { placeOf, WorldUp, type Place } from './world-up';
import { turnedMirrors } from './gpu-mirrors';
import { canLearn, eyeByEye, OldGpu } from './old-gpu';
import { GpuPage, type GpuPageInVr } from './gpu-page';
import { OverPicture } from './over-picture';
import { type GpuOver, GpuScreen } from './gpu-screen';
import { Graphics } from './graphics';
import { HeadBlur } from './head-blur';
import { LensReaders } from './lens-readers';
import { HeadCamera } from './head-camera';
import { CAREFUL_NAMES, pedalNames, HoldButton, MenuPresses, readHands, VirtualGamepad, type Hand } from './input';
import { ButtonHelp } from './button-help';
import { ControlChoice, type Vec } from './controls';
import { AimDepth } from './aim-depth';
import { endsBelow, FarSky } from './far-sky';
import { FromAbove, liftedBy } from './from-above';
import { FromBeside } from './from-beside';
import { FromBelow, type Pane } from './from-below';
import { WorldSize } from './world-size';
import { Orbit } from './orbit';
import { CullPlanes } from './cull-planes';
import { fillPositions } from './eye-position';
import { HandPick } from './hand-pick';
import { Stroll } from './stroll';
import { CursorHand, CursorRay, CursorSender, Stroke, type Area } from './cursor-stick';
import { DragSender } from './drag-turn';
import { dotsOf, lensPower } from './dots';
import { isWheel, KeySender } from './keys';
import { keepOver } from './kept-hooks';
import { LaserPointer, rayOf, type Laser, type LaserMode, pulse } from './laser';
import { forBoth, type GlTape } from './gl-tape';
import { LateReads } from './late-reads';
import { LateThings, type LateBuilder, type LateRenderer } from './late-things';
import { LayerParts, withEyeLayers } from './layers';
import { LastPicture } from './last-picture';
import { LeanWorld } from './lean-world';
import { Unseen } from './unseen';
import { UnseenShadows } from './unseen-shadows';
import { coversPicture } from './overlays';
import { keepPlaces } from './eye-place';
import { filled, insetOn, shareOfPicture, viewOf, watchClears, WorldSettings, type Four } from './inset';
import { ReadPlaces } from './read-places';
import { DrawnHud, hudPlace, hudSize, type HudEye } from './drawn-hud';
import { LaidHuds } from './laid-hud';
import { capturePageErrors, Log, readJson, safeLocalStorage } from './log';
import { hookMath } from './math-hooks';
import { FrameQueue, withClock, withLateClock } from './loop';
import { colorsPastShaders } from './past-shaders';
import { keepPicturesNear, patchPageScripts } from './page-scripts';
import { applyPageSettings } from './page-settings';
import { PagePointer, isOwn } from './page-pointer';
import { PANEL_TAG, guessMenu, saysGo, sightOf } from './page-ui';
import { FreedMouse, Walk } from './freed-mouse';
import { findStartAsk, isLeaving } from './start-ask';
import { stayAwake } from './stay-awake';
import { TouchScreen } from './touch-screen';
import { anglesOf, anglesOfRay, MouseAim, PointerLock, Probe, StickLook, type MouseLook } from './mouse-look';
import { AimTrace } from './aim-trace';
import { LensMask } from './lens-mask';
import { LensMiddle } from './lens-middle';
import { HeadsetLayer, onlyCovers } from './headset-layer';
import { Panel } from './panel';
import { isMirrored } from './mirror';
import { CameraSelector, classifyPass, isViewSized, isViewSizedIn, reflectsBelow, SceneSelector, type PassKind } from './passes';
import { GlobeWatch, LoopWatch, SteepRise, ThrownOver } from './aloft';
import { PlanetWatch } from './round-world';
import { SwingWatch } from './swing';
import { GpuGround, groundAlong } from './gpu-ground';
import { AutoWatch, choosePicture, type Choice } from './auto-mode';
import { FinishPass, PageFinish, type Finish } from './page-finish';
import { asideOf, MenuAside } from './menu-aside';
import { MenuButton, ResumeButton } from './menu-button';
import { HeldPage, OnlineWatch, PauseKey, PauseWays, type Shown, type Way } from './pause';
import type { Profile } from './profile';
import { findProfile } from './profile';
import { Rig } from './rig';
import { holdMoved, type Moved, SkippedFrame, withCameraAt } from './skipped-frame';
import { EvenSteps, updateWorld } from './even-steps';
import { OwnLimit, STEP } from './own-limit';
import { PageBehind } from './page-behind';
import { bindSession, EndListeners, Entry, ENTRY_LIMITS, keepSize, sessionOptions, stopLateStart, takeXrLoop, type XrInfo } from './session';
import { clearSettings, forgetOldRolls, loadSettings, saveSettings, type Settings } from './settings';
import { ShaderPatches } from './shader-patches';
import { SolidGlass } from './solid-glass';
import { SolidPicture } from './solid-picture';
import { CopyHabit, ScreenCopy, takesScreen } from './screen-copy';
import { BetweenFrames } from './between-frames';
import { ScreenReads, type Shown as OnScreen } from './screen-reads';
import { threeRevision, type Mesh, type PerspectiveCamera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from './three';
import type { OrthographicCamera } from 'three';
import { GRAPHICS_BACK, GRAPHICS_LOST, isOutOfMemory, OUT_OF_MEMORY } from './trouble';
import { placeEyesInWorld } from './eye-places';
import { lightsForLenses } from './gpu-lights';
import { reverseEyes } from './reversed-depth';
import { CanvasCopies } from './canvas-copies';
import { SmallDraws } from './small-draws';
import { QuietSession } from './quiet-session';
import { HeadsetTarget, modernXr, targetFor } from './old-three';
import { NO_WEBXR, OtherEngines, mayCome, refusal, startAdvice, watchWorkers, type StartState } from './start-advice';
import { UiMirror, type ScreenHost } from './ui-mirror';
import { DOWN, type Ray } from './flat-screen';
import { UnderPicture, VrScreen, type Fit, type World, type WorldPoint } from './vr-screen';
import { WorldLabels } from './world-labels';
import { FollowedThings } from './followed-things';
import { markPlace, MarkPlaces, type FarMark, type Sight } from './far-marks';
import { fewerWrites } from './fewer-writes';
import { pageBundles } from './page-bundles';
import { holdTexture } from './headset-texture';
import { WaitingRoom } from './waiting-room';
import { WorldMaps, type MapCamera } from './world-maps';
import { asGpu, deviceDescription, finishColors, gpuDescription, GpuDevices, gpuProblem, hasGpuBinding, isOld, keepPicture, ScenePasses, takesGpu, withOnePicture, withoutHeadset, type GpuRenderer } from './webgpu';

// By now the page and the browser are known to be fine: whatever is missing is on the headset's side.
const QUICK = 9; // measured frames
const HUD_FLAT = 10; // frames after the last one with something flat in the page's drawn HUD
const HUD_TALL = 1440; // pixels
const SHADERS_DUE = 3000; // ms: after that the picture matters more than a smooth start
const NOT_STARTED = 'VR did not start: check that the headset is on and connected to the PC, wait a few seconds and press Enter VR again. If it keeps failing, reload the page';
const NO_SESSION = 'the headset did not let the page in: check that it is on and connected to the PC, wait a few seconds and press Enter VR again. If it keeps failing, restart the browser and the headset\'s link';
/** Not one picture has come out: better the page on the monitor and a reason than a black headset. */
const CANT_DRAW = 'tab2vr can\'t draw this game in VR: please press Copy diagnostics and send us the text';
const CANT_DRAW_MS = 3000;
const STUCK = 'The headset does not let go of the page: press Exit VR again, or reload the page';
const CONTROLS_KEY = 'tab2vr.controls';
/** The middle of a HUD on a canvas, a fraction of its height: what the page has there to aim with. */
const AIM_HOLE = 0.1;
const PAUSED = 'Paused. Y: go on';
const WORDS_MS = 5000;
const AGAIN_MS = 3000; // a flight is kept for the page only when it is seen again so much later
const UPRIGHT = 0.3; // radians that the page's camera still leans to a side
const MANY_ELEMENTS = 2500; // no game: a page to read, where a press must not wait
const PADDED_MS = 500; // a page lets go of the mouse in the next frame, but that may be a slow one
const USED_MS = 2500; // the door of a car takes its time
const ASK_MS = 250; // a start screen that has heard the click is gone by then
const LOOK = 1.8; // radians a second: the stick, where it turns the page's view
const ADVICE = 'advice: '; // marks our own words in the log
const CAMERA_MS = 2000; // a page's own camera is found within a few pictures of its world
const LEFT_MS = 700; // ms: a page that has gone from one canvas to another draws the old one no more
const RECENT = 1000; // ms: a page that has drawn its scene this lately is still showing it
const QUIET = 2000; // ms: one that has drawn nothing for so long has finished, and waits for the player
const ASLEEP_MS = 1000; // ms
const ROOM_SHOWS = 1000; // ms: the headset takes another layer only with its next frame
const WARM_AFTER = 1500; // ms: the first scene a page draws isn't always the one it stays with
const WINDOW_AGE = 500; // ms since the page has drawn its flat world
const WORLD_GONE = 3000; // ms without the world that had a camera of its own: a slow computer may take one for a frame
const PATCH_EVERY = 45; // frames between looks for new materials of the page
const BEHIND_EVERY = 60; // frames between looks at what the page has behind its canvas
const BEHIND_LENS = 0.6; // half of the window's height a meter away, for a camera without perspective
const BEHIND_MOVES = 0.2; // radians: a camera that bobs or tilts a little does not move the sky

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
  /** the page has stopped its loop outside of VR: what its canvas shows until it goes on */
  still: CanvasPicture | HeldPicture | null;
  /** WebGPU: the full-screen draw that made its last picture outside of VR */
  finished: { args: Parameters<RenderFn>; colours: Pick<WebGLRenderer, 'toneMapping' | 'outputColorSpace'> } | null;
  /** the loop that the page wants to run in VR instead of its usual one */
  xrLoop: XRFrameRequestCallback | null;
  selector: SceneSelector<Scene>;
  /** scenes that the page draws with their own materials */
  plain: WeakSet<Scene>;
  cameras: CameraSelector<PerspectiveCamera>;
  /** cameras that draw what the water shows */
  slant: SlantWorlds;
  reflections: WeakSet<object>;
  camera: PerspectiveCamera | null;
  /** canvas width outside VR (three.js resizes the canvas during a session) */
  canvasWidth: number;
  /** … and its width to its height */
  shape: number;
  warmedUp: Scene | null;
  /** the page draws the main scene into a buffer of its own, not straight to the screen */
  buffered: boolean;
  /** … or draws it from inside of a full-screen draw */
  inside: boolean;
  /** WebGL: it copies the screen time after time, while it draws a scene there or after it */
  copied: boolean;
  /** WebGL: it draws by itself what its water shows */
  mirrored: boolean;
  /** which scenes the player's picture is made of; WebGL without a profile only */
  chain: ViewChain | null;
  /** what the page makes of its picture on another canvas; WebGL only */
  finish: PageFinish | null;
  /** the shaders of that scene are ready, or can't be */
  warm: boolean;
  /** when the page last drew its main scene */
  drawnAt: number;
  /** … and into which buffer */
  drawnInto: WebGLRenderTarget | null;
  /** when the page itself last drew anything with this renderer, ms: a last picture that we show again does not count */
  usedAt: number;
  /** `usedAt` when the page had gone on in another view: until it draws with this one again, there is nothing to go into. */
  leftAt: number | null;
  /** when that scene became the main one */
  foundAt: number;
  /** render() calls we are inside of, and how many of them draw scenes */
  depth: number;
  scenes: number;
  /** What the page draws now, with all that is drawn from inside it, goes to the screen. */
  toScreen: boolean;
  /** The world that the page has last drawn by itself in VR, and not from inside a pipeline. When it is gone, it is really gone. */
  open: Scene | null;
  device: object | null;
  /** any render target of the page */
  sample: WebGLRenderTarget | null;
  /** it has shown a scene without depth, see `startAdvice` */
  flat: boolean;
  /** WebGPU: its world as a flat camera shows it, over the one that `camera` sees, and when that was last drawn */
  window: { scene: Scene; /** null: its world lies on the page's window, under the page's buttons */ camera: OrthographicCamera | null; at: number } | null;
  /** WebGPU: the device is gone, and three.js can't draw until the page is loaded again */
  lost: boolean;
  /** WebGL: the page is done with it */
  dropped: boolean;
  /** WebGL: the browser is moving the context to the headset's graphics card, and may lose it on the way */
  adapting: boolean;
  graphics: Graphics;
}

const SMALLEST = 30; // meters: so far away the middle of a planet is at least that somebody stands on
export class Tab2VR {
  readonly log: Log;
  readonly settings: Settings;
  /** made for this site */
  private own: Profile | null;
  /** Without one: how the page gets its picture into the headset, while it is there. */
  private auto: Choice | null = null;
  private autoWatch = new AutoWatch();
  /** The graphics card has refused something since the last frame. One thing that is wrong with a new part of the world is told ten times over, a picture that fails does so in every frame. */
  private cardRefused = false;
  /** what the page had drawn by the end of its last frame */
  private drawnBefore = 0;
  /** why the full picture is not used on this page any more */
  private autoTrouble: string | null = null;
  readonly stats = { main: 0, aux: 0, post: 0, repeated: 0, movedOn: 0, evened: 0 };
  frameStats = new FrameStats();
  session: XRSession | null = null;
  xrInfo: XrInfo | null = null;

  private views: View[] = [];
  private found = 0;
  private active: View | null = null;
  private frames: FrameQueue;
  private gamepad: VirtualGamepad;
  private keys: KeySender;
  /** for pages that aim with the mouse */
  private readonly lock: PointerLock | null = null;
  private readonly touch: TouchScreen;
  private mouseAim: MouseAim | null = null;
  private stickLook: StickLook | null = null;
  /** pages without a profile: what plays them */
  private controls: ControlChoice | null = null;
  private help: ButtonHelp | null = null;
  private rays: Partial<Record<Hand, Ray>> = {};
  /** … and the right controller as the cursor, for those that go where it is */
  private cursor: CursorSender | null = null;
  private readonly cursorHand = new CursorHand();
  private readonly cursorRay = new CursorRay();
  private readonly stroke = new Stroke();
  /** … and the right stick as a drag of the picture, for those that turn with that */
  private dragger: DragSender | null = null;
  private readonly stroll = new Stroll();
  private readonly pick = new HandPick();
  private markPlaces: MarkPlaces | null = null;
  /** One goes by the px of the window, the other by those of an eye's picture: pages do either. */
  private followed: FollowedThings[] = [];
  private cursorArea: { area: Area; until: number } | null = null;
  private readonly pauseKey = new PauseKey();
  private readonly pauseWays = new PauseWays();
  private readonly heldPage = new HeldPage();
  private online: OnlineWatch | null = null;
  private menuButton: MenuButton | null = null;
  private resumeButton: ResumeButton | null = null;
  private wordsAt = -Infinity;
  private wasMenu = false;
  private film: Film | null = null;
  private hud: DrawnHud | null = null;
  private laid: LaidHuds | null = null;
  private hudFailed = false;
  private filmFailed = false;
  /** the page's own final shader, if the profile names its exposure */
  private pageQuad: PageQuad | null = null;
  /** where the page itself draws the main scene */
  private pageTarget: WebGLRenderTarget | null = null;
  private panel: Panel;
  private ui: UiMirror;
  private pointer: LaserPointer;
  private aimRay: Ray | null = null;
  /** pages without a profile: what their camera goes round, and how far away is what it aims at */
  private readonly orbit = new Orbit();
  private aimDepth: AimDepth | null = null;
  /** What a page that looks down on its world has left out. */
  private farSky: FarSky | null = null;
  /** The same for the line of the player's own hand: in the third person it is another one. */
  private handDepth: AimDepth | null = null;
  /** What is nearer than that on the hand's line may be the hero; 0: nobody asks. */
  private handPast = 0;
  private readonly aimTrace = new AimTrace();
  private readonly probe = new Probe();
  /** Pages without a profile whose world we draw ourselves: our crosshair is over it, where the page aims. */
  private aims = false;
  private laser: Laser | null = null;
  private rig: Rig | null = null;
  private above: FromAbove | null = null;
  private below: FromBelow | null = null;
  /** How many units of the page a meter is. */
  private size: WorldSize | null = null;
  /** The one of the last time in VR, and of what scene: who comes back to the same table may look at it from close up now, where nothing tells its size. */
  private sizeWas: { size: WorldSize; scene: unknown } | null = null;
  private readonly worldUp = new WorldUp();
  private headCamera: HeadCamera | null = null;
  private patches: ShaderPatches | null = null;
  private glass: SolidGlass | null = null;
  private reads: LateReads | null = null;
  private tape: GlTape | null = null;
  private timer: GpuTimer | GpuClock | null = null;
  private readonly parts = new LayerParts();
  /** WebGPU, when the bare scene goes to the headset */
  private solid: SolidPicture | null = null;
  /** What the page has behind a canvas that can be seen through. `up`: radians, how far above what is straight ahead the page's camera looks; null: not asked yet. */
  private behind: { page: PageBehind; under: UnderPicture | null; up: number | null; failed: boolean } | null = null;
  private readonly cullPlanes = new CullPlanes();
  private eyePipeline: EyePipeline | null = null;
  private copies: CameraCopies | null = null;
  /** the headset's buffer that the page's pipeline draws to */
  private eyeSize: WebGLRenderTarget | null = null;
  private eyeFrames: EyeFrames | null = null;
  /** WebGL, the full picture: how sharp it is */
  private detail: Detail | null = null;
  private finish: Finish | null = null;
  private maps: WorldMaps | null = null;
  private lean: LeanWorld | null = null;
  private unseenShadows: UnseenShadows | null = null;
  private frameSteps: FrameSteps | null = null;
  private late: LateThings | null = null;
  private readonly lensMiddle: LensMiddle;
  private readonly scenePasses = new ScenePasses();
  private readonly devices: GpuDevices;
  /** a page that draws with WebGPU itself, until three.js is found on it */
  private direct: GpuPage | null = null;
  private readonly withoutGpu: WithoutGpu;
  private directVr: GpuPageInVr | null = null;
  private watched: GPUDevice | null = null;
  private lostDevice: GPUDevice | null = null;
  /** WebGPU: layers of the main scene, which the page draws through a pipeline that can't run in VR */
  private pipelineLayers = 0;
  private drawingEyes = false;
  private restoreXrLoop: (() => void) | null = null;
  /** for old versions of three.js, see there */
  private headsetTarget: HeadsetTarget | null = null;
  private quiet: QuietSession | null = null;
  private screenReads: ScreenReads | null = null;
  private between: BetweenFrames | null = null;
  private pageRuns = false;
  /** What the page would see on its screen now, for whoever reads it past three.js. */
  private shownNow(v: View): OnScreen | null {
    const layer = this.pageRuns && this.active === v ? this.session?.renderState.baseLayer : null;
    const eye = layer ? v.renderer.xr.getCamera().cameras[this.eyeFrames?.eyeNow ?? 0] as (PerspectiveCamera & { viewport?: { x: number; y: number; z: number; w: number } }) | undefined : undefined;
    if (!layer || !eye?.viewport) return null;
    const { x, y, z: w, w: h } = eye.viewport, e = eye.projectionMatrix.elements;
    return { frame: layer.framebuffer ?? null, at: { x, y, w, h }, middle: [-e[8]!, -e[9]!] };
  }
  private canvasCopies: CanvasCopies | null = null;
  private smallDraws: SmallDraws | null = null;
  private oldTarget(v: View): WebGLRenderTarget | null {
    const layer = v.gpu ? null : this.session?.renderState.baseLayer;
    if (layer && !v.sample && this.eyeFrames && v.selector.main) { // the simple picture needs none
      const mesh = v.selector.main.getObjectByProperty('isMesh', true as never) as Mesh | undefined;
      v.sample = mesh ? targetFor(v.renderer, mesh) : null;
    }
    if (!layer || !v.sample) return null;
    this.headsetTarget ??= HeadsetTarget.for(v.renderer, v.sample);
    return this.headsetTarget?.begin(layer) ?? null;
  }
  private restoreOldXr: (() => void) | null = null;
  /** VR is being started */
  entering: Entry | null = null;
  readonly limits = { ...ENTRY_LIMITS };
  /** VR waits for the page's next renderer */
  private changing: Entry | null = null;
  /** what three.js does when a session ends */
  private threeEnd: EndListeners | null = null;
  /** What the player has to know until it is dealt with: it stays on the panel. */
  trouble: string | null = null;
  /** since when every frame in VR has failed. Infinity: one has not */
  private failing: number | null = null;
  /** why the session is ending, if it is us who end it */
  private exitReason: string | null = null;
  /** the game may be in a frame of this page, and this page in a frame of another */
  readonly framed: GameFrame;
  private restarting = false;
  private recenterPending = false;
  private menuAside = new MenuAside();
  private asideLook = 0;
  /** Where the middle of the canvas is on that menu, a meter away: what the page has behind its canvas goes there with the world. */
  private canvasAside = 0;
  /** until the headset has told for sure where the head is */
  private firstPose: FirstPose | null = null;
  private space: XRReferenceSpace | null = null;
  private xrTarget: WebGLRenderTarget | null = null;
  /** Distance between the eyes as the headset reports it, mm. */
  eyeDistance: number | null = null;
  private readonly lensMask: LensMask;
  /** the headset's buffer without samples, or null: it is as three.js makes it */
  private headsetLayer: HeadsetLayer | null = null;
  private inXrFrame = false;
  private mainDrawn = false;
  private overPicture: OverPicture | null = null;
  private readonly worldSettings = new WorldSettings();
  private unwatchClears: (() => void) | null = null;
  private wholeEye: { w: number; h: number } | null = null; // the page has filled this eye's picture, of that size: what comes in a corner is no part of a picture that it finishes in strips
  private readPlaces: ReadPlaces | null = null;
  private hudNow = { frame: -1, flat: -Infinity, shape: { w: 1, h: 1 } }; // the page's drawn HUD: how it is laid out in this frame, and when something flat was in it that goes by the size of the eye
  private readonly skippedFrame = new SkippedFrame();
  private readonly evenSteps = new EvenSteps();
  private readonly ownLimit = new OwnLimit((own, before, after) => {
    this.log.info(own ? `the page keeps to a limit of its own: ${before.toFixed(0)} new pictures a second before, ${after.toFixed(0)}${after < before * 1.1 ? ', and even ones,' : ''} with frames as from a screen with 60` : 'the page gets the frames of the headset again');
  });
  private lastTold = 0;
  private toldTime: number | null = 0; // what the page is told instead, if it keeps to a limit of its own; null: it gets no frame
  private evenBack: (() => void) | null = null; // the world is moved on in this frame of the headset
  private wentOn: readonly Moved[] = []; // what is, because the page has left the frame out
  private evenDone = new Set<Scene>();
  private frameTime = 0; // what the page gets as the time of this frame
  private idleFrames = 0;
  private holds: HoldButton[];
  private readonly menuPresses = new MenuPresses();

  constructor(private readonly win: Win, profiles: readonly Profile[], readonly version: string) {
    this.log = new Log('tab2vr.log');
    capturePageErrors(win, this.log);
    this.lensMask = new LensMask(win);
    this.own = findProfile(profiles, win.location.href);
    if (forgetOldRolls(CONTROLS_KEY)) this.log.note('controls: that this page rolls over was noted by an older version: it is watched again');
    this.settings = loadSettings(this.firstSettings);
    this.log.info('tab2vr ' + version + ', profile: ' + (this.own?.id ?? 'auto') + ', page state: ' + win.document.readyState);
    if (this.profile?.pageSettings) applyPageSettings(win.localStorage, this.profile.pageSettings, this.log, cardName, win);
    openMin(win.Math);
    this.frames = new FrameQueue(win, (e, stands) => this.frameFailed(e, stands));
    if (this.profile?.startsAgain) new FreshStart(win, this.profile.startsAgain, this.log, () => this.presenting, () => this.discardViews());
    this.gamepad = new VirtualGamepad(win, () => this.session, this.profile?.buttons);
    this.keys = new KeySender(win, this.profile?.keys);
    if (isWheel(this.profile?.keys ?? {})) this.keys.smooth = 'sides';
    this.touch = new TouchScreen(win);
    this.lock = new PointerLock(win, !this.own);
    if (!this.own) {
      this.controls = new ControlChoice(readJson(safeLocalStorage(), CONTROLS_KEY) ?? {});
      this.gamepad.careful = true;
      this.help = new ButtonHelp({ win, controls: this.controls, gamepad: this.gamepad, keys: this.keys, shows: () => this.settings.buttonHelp, asked: () => this.panel.settingsOpen, note: (t) => this.log.note(t), error: (w, e) => this.log.error(w, e) });
      this.gamepad.onPause = () => {
        if (this.controls?.channel !== 'gamepad') return false;
        if (this.resumeButton!.press() || this.holdPage()) return true;
        this.resumeButton!.sent(win.performance.now(), this.shown);
        const { way } = this.pauseWays, at = win.performance.now(), other = way ? way !== 'start' : this.help!.names.startIsOther(this.controls.words);
        if (!other) this.pauseWays.pressed(at, 'start', this.shown);
        if (other || (!way && this.pauseKey.ask(at, this.gamepad.start.settle(), this.shown))) this.pressPause();
        return other;
      };
      this.online = new OnlineWatch(win);
      this.menuButton = new MenuButton(win);
      this.resumeButton = new ResumeButton(win);
      this.keys.onTap = (control) => {
        if (control !== 'y-tap') return;
        if (this.holdPage()) return true;
        this.resumeButton!.sent(win.performance.now(), this.shown);
        if (this.menuButton!.known) return;
        this.pauseWays.pressed(win.performance.now(), this.pauseCodeWay, this.shown);
        this.menuButton!.sent(win.performance.now(), this.shown);
      };
      this.gamepad.onUnseen = () => { if (this.controls?.channel === 'gamepad' && this.gamepad.start.looks === 'own') this.pressPause(); };
      stayAwake(win, () => this.presenting || !!this.entering || !!this.lent);
      const page = new PagePointer(win), { lock, keys } = this;
      keys.unlock = () => !!lock?.letGo() || !!this.resumeButton?.press() || !!this.menuButton?.press();
      this.cursor = new CursorSender(win, (x, y) => page.pick(x, y, false));
      this.dragger = new DragSender(win);
      keys.around = (tell) => { const camera = this.active?.camera; if (camera) this.pick.during(camera, false, tell); else tell(); };
      keys.under = () => {
        if (this.pick.works && this.active && !this.pointer.target) return { el: this.active.renderer.domElement, ...this.middleOf(this.active) };
        const { x, y } = this.controls?.cursor.point ?? { x: win.innerWidth / 2, y: win.innerHeight / 2 }, el = page.pick(x, y, false);
        return this.pointer.target ?? (el && { el, x, y });
      };
    }
    const { pixelRatio } = this.profile ?? {};
    if (pixelRatio) Object.defineProperty(win, 'devicePixelRatio', { configurable: true, get: () => pixelRatio, set: () => {} });
    this.holds = [
      new HoldButton('left', 3, 800, () => this.recenter()),
      new HoldButton('left', 5, 1500, () => this.exit()),
      new HoldButton('right', 3, 800, () => this.panel.toggleSettings(), () => !!this.help?.ring.open, ({ right }) => {
        if (!this.panel.settingsOpen || !this.help?.late(right)) return false;
        this.panel.toggleSettings();
        return true;
      }),
    ];
    watchSubmits(win);
    this.devices = new GpuDevices(win, this.log);
    this.withoutGpu = new WithoutGpu(win, this.log);
    if (this.profile?.scripts) patchPageScripts(win, this.profile.scripts, this.log);
    if (this.profile?.picturesNear) keepPicturesNear(win, this.profile.picturesNear);
    if (GpuPage.supported(win)) this.direct = new GpuPage(win, this.log, this.profile?.gpuCamera, this.profile?.eyeHistory);
    this.lensMiddle = new LensMiddle(win);
    installCapture({ win, antialias: this.settings.antialias, onRenderer: (r, how) => this.attach(r, how), onScene: (scene) => { if (this.picksPicture) hookMath(scene); } });
    this.others = new OtherEngines(win);
    this.framed = new GameFrame(win, () => this.views.length > 0 || !!this.direct?.drawing, () => !!this.others.find());
    this.back = new WayBack(win, () => this.ready && !this.presenting && !this.entering, () => { this.log.info('into VR with a press on the page: asked for before'); void this.enter(); }, PANEL_TAG); // before the panel: on a page that is already there, it asks at once
    this.nextPage = new NextPage(win, this.log, {
      session: () => { const { session } = this; return session && !this.exitReason && !this.lent && !this.isDirect ? session : null; },
      pause: () => { void this.pausePage(); },
      resumed: () => { this.room?.close(); this.room = null; this.pausing?.cancel('the next page is there'); },
      end: (why) => this.exit(why),
    });
    this.panel = new Panel(win, this);
    if (this.withoutGpu.asked) this.askEarly();
    this.ui = new UiMirror(win, this.log, this.settings, this.panel, () => this.pointer.adjusting, this.profile ?? undefined);
    if (!this.own) {
      const freed = new FreedMouse();
      if (this.lock) this.lock.onLeave = () => {
        const { last } = this.keys;
        const ago = last ? win.performance.now() - last.at : Infinity;
        // Some let go of it as soon as somebody plays with a gamepad: that brings no menu either.
        const padded = this.controls?.channel === 'gamepad' && win.performance.now() - this.paddedAt < PADDED_MS;
        const used = this.usedCar = padded || (!!last && ago < USED_MS && !!this.controls?.uses(last.code));
        this.log.note(`controls: the page has let go of the mouse${padded ? ' for the gamepad' : last ? `, ${Math.round(ago)} ms after ${last.code}${used ? ', used' : ''}` : ''}`);
      };
      this.ui.guess = (l) => {
        const { lock } = this;
        if (lock?.element && this.ui.state === 'menu' && this.pointer.adjusting) return true; // first the press on it comes to its end
        if (lock?.element) { this.usedCar = false; freed.plays(sightOf(win, l)); return false; }
        const looks = guessMenu(win, l);
        if (lock?.had) {
          const sight = sightOf(win, l);
          if (this.walks === 'asks') freed.asked();
          if (this.walks === 'goes' && freed.walked(sight)) this.log.note('controls: the player walks without the mouse, the game goes on');
          this.walks = null;
          return freed.menu(sight, !!looks, win.performance.now(), this.usedCar);
        }
        freed.reset();
        return looks;
      };
    }
    if (this.picksHud) {
      this.ui.worldSeen = true;
      this.ui.labels = new WorldLabels(win, () => this.markPlaces?.last ?? [], () => this.eyeFrames?.pictureSize ?? null);
      this.ui.unreached = () => !!this.controls && !this.pressesHud;
      const by = (c: HTMLCanvasElement) => this.views.find((v) => v.renderer.domElement === c);
      this.ui.other = (c) => { const v = by(c); return !!v && !!this.active && v !== this.active; };
      this.ui.through = () => {
        const c = this.active?.camera, h = this.headCamera, readers = h?.applied && h.camera === c ? h.readers : null;
        return c ? { world: [...c.matrixWorld.elements], own: this.ownLens(c), ...(readers && !readers.failed ? readers.lens : { lens: [...c.projectionMatrix.elements] }) } : null;
      };
      this.ui.trials = () => {
        const h = this.headCamera;
        if (h && !h.readers && h.widened > 1.1) h.readers = new LensReaders(h.camera, win, (n) => { this.log.info(`menu screen: who places the marks has been found (${n}), they go by the lens of the monitor now`); });
        return h?.readers?.wanted ? h.readers : null;
      };
      this.ui.worldOn = () => this.canvasCopies?.shownOn ?? null;
      this.ui.gameCanvas = () => { const c = this.active?.renderer.domElement; return c?.isConnected ? c : win.document.querySelector('canvas'); }; // some show their finished picture on another one
      this.ui.solid = (c) => { const v = by(c); return !!v && (!seesThrough(v) || v.renderer.getContext?.()?.getContextAttributes?.()?.alpha === false || (v === this.active && !!this.behind?.page.shown)); };
      this.ui.game = (c) => { const v = by(c); return !!v && (!this.active || v === this.active); };
    }
    // A profile that doesn't say what the page's menus are: many texts during play are no menu, and with one the ray would take the triggers from a game
    // that has them for itself. Where the profile puts the sticks on keys the ray stays: the page's own buttons are pressed with it during play.
    if (this.own && !this.own.menus && !this.own.keys?.['left-stick-up']) this.ui.guess = (l) => guessMenu(win, l);
    this.pointer = new LaserPointer(win, this.gamepad.gate, { close: () => this.closeScreen(), changed: () => { if (this.ui.state === 'menu') this.ui.hurry(); else this.ui.refreshSoon(); }, barShift: () => this.ui.barShift, onBar: (x, y) => this.ui.onBar(x, y), sheet: (el) => this.ui.isSheet(el), shown: (x, y) => this.ui.shows(x, y), miss: (el) => this.pressAnywhere(el) });
    this.log.onLine((line) => {
      if (!line.startsWith(ADVICE) && isOutOfMemory(line)) this.setTrouble(OUT_OF_MEMORY);
      this.panel.refresh();
    });
    // The headset would go on waiting for a page that is no longer there, and the next page would not get in.
    win.addEventListener('pagehide', () => {
      if (this.nextPage.stopping) return; // for the page only
      if (this.lent) return this.giveBack();
      this.back.leaves(this.presenting);
      this.exit('the page is closed');
    });
    watchWorkers(win);
    this.lookForHeadset();
    if (!this.own) for (const type of ['pointerdown', 'keydown']) win.addEventListener(type, () => this.readBeforeStart(), true);
    win.navigator.xr?.addEventListener?.('devicechange', () => this.lookForHeadset());
    win.addEventListener('focus', () => { if (this.headset === false && !this.session) this.lookForHeadset(); }); // connected meanwhile
    this.lent = lentTo(win);
    if (this.lent) void this.goOn(this.lent);
  }

  /** null: not known yet */
  private headset: boolean | null = null;
  private readonly back: WayBack;
  /** What opens when the page wants to go to another one in VR. */
  readonly nextPage: NextPage;
  /** The session of the page around this one, which has opened it in VR. */
  private lent: Lent | null = null;
  private room: Awaited<ReturnType<typeof WaitingRoom.open>> | null = null;
  private pausing: Entry | null = null;
  private others!: OtherEngines;
  /** has the player pressed Enter VR? From then on the panel says how that went */
  private asked = false;
  /** why the last press did nothing: other lines of the log must not push it off the panel */
  private refused: string | null = null;
  /** The page has let go of the mouse because the player used something. */
  private usedCar = false;
  /** When the player last moved, turned or fired, and pressed nothing that could open a menu. */
  private paddedAt = -Infinity;
  private readonly walk = new Walk();
  /** What the player has done since the page was last looked at, while it did not have the mouse. */
  private walks: 'goes' | 'asks' | null = null;
  private refuse(why: string): void { this.refused = why; this.log.info(why); }

  private lookForHeadset(): void {
    this.win.navigator.xr?.isSessionSupported('immersive-vr').then(
      (ok) => { if (this.headset !== ok) { this.headset = ok; this.refused = null; this.log.info('headset: ' + (ok ? 'available' : 'not found')); } },
      (e) => this.log.info('headset check failed: ' + (e as Error).message),
    );
  }

  private get startState(): StartState {
    const { win } = this, views = this.views.length + (this.isDirect ? 1 : 0);
    return {
      secure: win.isSecureContext, webxr: !!win.navigator.xr, headset: this.headset, views, ready: this.ready,
      flat: this.views.some((v) => v.flat && !v.camera), other: views ? null : this.others.find(), gpu: this.gpuTrouble(),
    };
  }
  /** Why WebGPU can't go into VR here. Before the page has its graphics device, only what is already sure. */
  private gpuTrouble(v = this.pickView() ?? this.views[0] ?? null, device = this.isDirect ? this.direct!.device : null, early = !v?.gpu?.backend.device && !device): string | null {
    if (!device && !v?.gpu) return null;
    return gpuProblem(device ? {
      revision: null, webgpu: true, binding: hasGpuBinding(this.win), deviceReady: this.devices.has(device), lost: this.lostDevice === device,
    } : {
      revision: threeRevision(this.win), learns: canLearn(v!.gpu!), webgpu: !!v!.gpu!.backend.isWebGPUBackend, gl: !!v!.gpu!.backend.isWebGLBackend, binding: hasGpuBinding(this.win), deviceReady: early || this.devices.ready(v!.gpu!), lost: v!.lost,
    });
  }

  /** The page draws with a WebGPU renderer of its own whose camera nobody has found: without WebGPU it may draw with three.js. */
  private get opensAgain(): boolean { return !this.lent && this.isDirect && !this.direct!.ready && this.withoutGpu.helps(this.direct!.drawing); }

  /** There is no world yet, but one may come: the player can ask for VR now. */
  get canAsk(): boolean { return !this.session && !this.entering && !this.pickView(true) && (this.opensAgain || mayCome(this.startState)); }
  get asksEarly(): boolean { return this.back.asks; }
  private askEarly(): void {
    if (this.back.asks) return;
    this.asked = false; // not a try yet: what the panel says stays
    this.log.info('no 3D scene yet: VR opens when there is one');
    this.back.ask(() => { const s = this.startState; return s.ready || mayCome(s); });
    this.panel.refresh();
  }
  forgetAsked(): void { this.back.forget(); this.log.info('VR is not asked for any more'); this.panel.refresh(); }

  /** What the panel says until there is a try to enter VR. */
  get advice(): string | null { return this.session || this.entering ? null : this.opensAgain ? OPENS_AGAIN : this.refused ?? (this.asked && this.ready && !this.back.asks ? null : this.back.advice(startAdvice(this.startState))); }

  /** What the site's profile says, and how its picture is drawn. */
  private both: Profile | null = null;
  private choose(auto: Choice): void {
    this.auto = auto;
    this.both = this.own && auto.profile ? { ...auto.profile, ...this.own } : null;
  }
  private get firstSettings(): Partial<Settings> | undefined { return this.own?.settings; }
  private get mouse(): MouseLook | undefined { return this.own ? this.own.mouse : this.controls?.mouse; }
  get profile(): Profile | null { return this.both ?? this.own ?? this.auto?.profile ?? null; }
  set profile(p) { this.own = p; this.both = null; }
  /** What of the page's HUD is shown is found out here: no profile says it. */
  private get picksHud(): boolean { const { own } = this; return !own || !(own.pictures || own.bars || own.plates || own.marks || own.pinned); }
  /** How to get the page's picture into the headset is found out from the way it draws: no profile says it. */
  private get picksPicture(): boolean { return !this.own || !!this.own.autoPicture; }
  /** Its picture is chosen here, not by a profile. */
  get choosesPicture(): boolean { return this.picksPicture && !this.isDirect; }

  /** For scripts of a page that are changed by its profile, see `scripts` there. */
  readonly sees = (...box: Parameters<GpuPageInVr['sees']>): boolean | undefined => this.directVr?.sees(...box);

  get presenting(): boolean { return this.session !== null; }
  /** On WebGPU pages the headset's buffer has a fixed size: only pages that run their own pipeline can draw at another one. */
  get scaling(): 'restart' | 'live' | 'none' { return this.isDirect ? 'live' : !this.usesWebGpu ? 'restart' : this.profile?.eyePipeline || this.profile?.frameSteps ? 'live' : 'none'; }
  /** The page draws with WebGPU itself: there are no materials, lights or shadows that we know of. */
  get isDirect(): boolean { return !this.views.length && !!this.direct?.drawing; }
  get usesWebGpu(): boolean { return this.isDirect || !!(this.active ?? this.pickView() ?? this.views[0])?.gpu; }
  /** The right controller aims for a page that knows only the mouse. */
  get aimsByHand(): boolean { return !!this.mouse && !this.mouse.look; }
  get holdsWeapon(): boolean { return !!this.profile?.eyeFrames && !!this.profile.handCamera; }
  /** Is there a 3D view to go into? */
  get ready(): boolean { return this.pickView() !== null || !!this.direct?.ready; }

  // ------------------------------------------------------------- the page's renderer

  private attach(renderer: WebGLRenderer, how: string): void {
    if (this.views.some((v) => v.renderer === renderer)) return;
    const gpu = asGpu(renderer);
    if (!gpu && hasNoContext(renderer, this.win)) {
      this.log.info('a renderer of the page itself in the clothes of three.js (' + how + '): it draws with something else than WebGL');
      if (!this.direct?.drawing) return;
      this.withoutGpu.seen();
      // The player has asked for VR in the menu, and the world has only just come: nothing is lost yet.
      this.win.setTimeout(() => { if (this.asksEarly && this.opensAgain) this.withoutGpu.openAgain(); }, CAMERA_MS);
      return;
    }
    if (!gpu) this.withoutGpu.drawsWithGl();
    this.direct?.dispose();
    this.direct = null;
    const v: View = {
      renderer, gpu, render: gpu ? eyeByEye(turnedMirrors(renderer.render)) : renderer.render, setAnimationLoop: renderer.setAnimationLoop,
      pageLoop: (how === 'late' && gpu?.getAnimationLoop?.()) || null, still: null, finished: null, xrLoop: null, selector: new SceneSelector(), plain: new WeakSet(), cameras: new CameraSelector(), slant: new SlantWorlds(renderer), reflections: new WeakSet(), camera: null,
      canvasWidth: renderer.domElement.width, usedAt: 0, leftAt: null, drawnInto: null, shape: 1, warmedUp: null, buffered: false, inside: false, copied: false, mirrored: false, chain: gpu || !this.picksPicture ? null : new ViewChain(), finish: gpu ? null : new PageFinish(this.win, renderer.domElement), warm: false, sample: null, flat: false, window: null, drawnAt: -Infinity, foundAt: 0, depth: 0, scenes: 0, toScreen: false, open: null, device: null, lost: false, dropped: false, adapting: false, graphics: new Graphics(renderer),
    };
    this.views.push(v);
    this.log.info('renderer #' + ++this.found + ' found (' + how + '), ' + (gpu ? 'WebGPU, ' : '') + 'three r' + threeRevision(this.win));
    // A WebGPURenderer has no device yet; its context must not be touched before the page does.
    if (gpu?.backend.isWebGLBackend) this.log.info('it draws with WebGL in place of WebGPU');
    else if (gpu) this.log.info('WebGPU in VR (XRGPUBinding): ' + (hasGpuBinding(this.win) ? 'available' : 'off in this browser'));
    else try {
      const gl = renderer.getContext();
      this.log.info('GPU: ' + gpuName(gl) + ', xrCompatible=' + gl.getContextAttributes()?.xrCompatible);
    } catch (e) { this.log.error('GPU info', e); }
    renderer.domElement.addEventListener('webglcontextlost', () => {
      this.log.info('WebGL context lost' + (v.adapting ? ' for a moment: it moves to the graphics card of the headset' : ''));
      if (v.adapting) return;
      if (v.dropped || renderer.domElement.isConnected === false) return this.drop(v); // pages throw renderers away like this, too
      if (this.active === v || this.pickView(true) === v) this.setTrouble(GRAPHICS_LOST);
      if (this.active === v) this.exit('WebGL context lost');
    });
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.log.info('WebGL context restored');
      if (this.trouble === GRAPHICS_LOST) this.setTrouble(GRAPHICS_BACK);
      v.warmedUp = null; // its shaders are gone
      this.win.setTimeout(() => void this.warmUp(v), WARM_AFTER);
    });
    if (!gpu) for (const end of ['dispose', 'forceContextLoss'] as const) {
      const own = renderer[end];
      if (own) renderer[end] = () => {
        v.dropped = true;
        this.win.setTimeout(() => this.drop(v)); // the page may be in the middle of a frame
        own.call(renderer);
      };
    }

    const copy = renderer.copyFramebufferToTexture as ((...args: unknown[]) => void) | undefined;
    const habit = new CopyHabit();
    if (!gpu && copy && this.picksPicture) (renderer as { copyFramebufferToTexture: typeof copy }).copyFramebufferToTexture = function (this: unknown, ...args) {
      const t = renderer.getRenderTarget();
      // A flare copies a few points around itself, and knows where the eye is on the screen: that is right as it is.
      if (!v.copied) v.copied = (!t || t === self.xrTarget) && takesScreen(args, renderer.domElement.width) && habit.seen(performance.now());
      const to = self.active === v && self.eyeFrames?.whole ? self.eyeFrames.target as WebGLRenderTarget | null : null; // null: not between the first and the last draw for an eye
      const eye = self.active === v ? self.eyeFrames?.target as WebGLRenderTarget | null | undefined : null, own = t && t !== eye && t !== self.xrTarget, same = args.map((a) => (a && !(a as { isTexture?: boolean }).isTexture && typeof a === 'object' ? { ...a } : a)); // the page may use its vector for something else
      if (eye && own) { // behind glass and water is what this eye sees there
        const at = same.findIndex((a) => (a as { isTexture?: boolean } | null)?.isTexture);
        self.eyeFrames!.last?.copies((into) => { (renderer as { copyFramebufferToTexture: typeof copy }).copyFramebufferToTexture(...same.map((a, i) => (i === at ? into : a))); }, (same[at] ?? null) as never);
      }
      if (!to || own || !takesScreen(args, to.viewport.z)) return copy.apply(this, args);
      const run = (): unknown => {
        const eye = self.eyeFrames!.target as WebGLRenderTarget, before = renderer.getRenderTarget();
        if (before === eye) return self.screenCopy.run(renderer, eye, copy, same);
        renderer.setRenderTarget(eye); // between two draws the page's screen is no target
        try { return self.screenCopy.run(renderer, eye, copy, same); } finally { renderer.setRenderTarget(before); }
      };
      self.eyeFrames!.last?.copies(run); // the page's frame runs for one eye only, and this is no draw that is done again for the other
      return run();
    };

    const self = this, { win } = this;
    const render: RenderFn = function (this: WebGLRenderer, ...args) {
      const scenes = (args[0] as Scene)?.isScene ? 1 : 0;
      v.depth++;
      v.scenes += scenes;
      try { const { quiet, headCamera } = self, draw = () => { self.onRender(v, args); }, shown = quiet && self.active === v ? () => { quiet.draw(draw); } : draw; if (headCamera?.readers) headCamera.readers.aside(shown); else shown(); } finally { v.depth--; v.scenes -= scenes; }
      if (self.active && self.active !== v && !v.depth) self.ui.drewBeside(renderer.domElement);
      if (!v.depth && !self.eyeFrames?.last?.isPlaying) { v.usedAt = win.performance.now(); if (self.session && self.active !== v) self.seeNext(v); }
    };
    const setAnimationLoop: WebGLRenderer['setAnimationLoop'] = (cb) => {
      if (cb || (v.pageLoop && this.active !== v)) this.dropStill(v);
      if (!cb && v.pageLoop) { if (this.active === v) this.holdPicture(v); else this.keepStill(v); }
      v.pageLoop = cb;
      if (this.active !== v) return v.setAnimationLoop.call(renderer, cb);
      return (gpu ? Promise.resolve() : undefined) as void; // WebGPURenderer: a page may wait for it
    };
    // A page that stops its loop for a while asks first which one it was: in VR that is not ours, or it would give us our own.
    const asked = gpu?.getAnimationLoop;
    const getAnimationLoop = asked && (() => (this.active === v ? v.pageLoop : asked.call(gpu)));
    keepOver(renderer as WebGLRenderer & Pick<GpuRenderer, 'getAnimationLoop'>, { render, setAnimationLoop, ...(getAnimationLoop && { getAnimationLoop }) });
  }

  /** The device exists from the page's first draw on. */
  private watchDevice(v: View): void {
    const device = v.gpu?.backend.device;
    if (!device || v.device) return;
    v.device = device;
    this.watch(device as unknown as GPUDevice, () => { v.lost = true; }, () => this.active === v);
  }

  private watch(device: GPUDevice, onLost: () => void, inVr: () => boolean): void {
    this.log.info('GPU: ' + deviceDescription(device) + ', ready for a headset: ' + this.devices.has(device));
    let errors = 0;
    device.addEventListener('uncapturederror', (e) => {
      const { error } = e as Event & { error?: Error };
      if (++errors <= 5) this.log.error('WebGPU error', error?.message);
      if (isOutOfMemory(error)) this.setTrouble(OUT_OF_MEMORY);
      if (inVr()) this.cardRefused = true;
    });
    void device.lost.then(({ reason, message }) => {
      onLost();
      this.log.info('WebGPU device lost: reload the page. ' + message);
      if (reason !== 'destroyed' && !this.trouble) this.setTrouble(GRAPHICS_LOST); // destroyed: by the page itself
      if (inVr()) this.exit('WebGPU device lost');
    });
  }

  /** A world that the page shows without perspective, drawn with a camera that has it. Not beside a world with a camera of its own. */
  private withDepth(v: View, args: Parameters<RenderFn>): Parameters<RenderFn> {
    const { slant } = v, camera = args[1] as PerspectiveCamera | OrthographicCamera | undefined;
    if (!(camera as OrthographicCamera | undefined)?.isOrthographicCamera) return args;
    if (v.camera && !slant.has(v.camera) && this.win.performance.now() - v.drawnAt < WORLD_GONE) return args;
    const own = slant.of(args[0] as Scene, camera as OrthographicCamera, this.active === v ? [v.shape, ...(this.eyeFrames?.shapes ?? [])] : [v.renderer.domElement.width / v.renderer.domElement.height]);
    return own ? [args[0], own, ...args.slice(2)] as unknown as Parameters<RenderFn> : args;
  }

  private onRender(v: View, pageArgs: Parameters<RenderFn>): void {
    if (this.canvasCopies?.busy) return void v.render.apply(v.renderer, pageArgs);
    const args = this.withDepth(v, pageArgs);
    if (this.drawingEyes) {
      const plain = (): void => { v.render.apply(v.renderer, args); }, blurs = (this.eyePipeline ?? this.frameSteps)?.blurs;
      const draw = blurs ? (): void => blurs.during(args[0], plain) : plain;
      if (!this.eyePipeline) return this.frameSteps ? this.frameSteps.inside(args, draw) : draw();
      this.noteInside(v, args);
      return this.eyePipeline.inside(args[0], args[1], v.camera, draw);
    }
    const [scene, camera] = args as [Scene, PerspectiveCamera];
    const r = v.renderer;
    const target = r.getRenderTarget() as WebGLRenderTarget | null;
    const inVr = this.active === v;
    if (target && !inVr) v.sample ??= target;
    if (v.depth === 1) v.toScreen = !target;
    if (!inVr) { v.canvasWidth = r.domElement.width; v.shape = r.domElement.width / r.domElement.height; }
    this.watchDevice(v);

    const small = inVr && this.frameSteps?.width && this.frameSteps.width < v.canvasWidth ? this.frameSteps : null;
    const info = {
      isScene: !!scene?.isScene, isPerspective: !!camera?.isPerspectiveCamera, isMainScene: false,
      // A WebGPU pipeline draws the world from inside its full-screen quad.
      nested: v.gpu && !inVr ? v.scenes > 1 : v.depth > 1, toScreen: target === null || target === this.xrTarget,
      viewSized: small ? isViewSizedIn(target, small, camera === v.camera) : isViewSized(target, v.canvasWidth),
      // Between two frames there is no picture to finish: a page that loads a level then draws its textures, such as the light of the sky.
      afterMain: this.mainDrawn && this.inXrFrame,
    };
    if (v.gpu && !inVr && info.toScreen && !info.isPerspective && v.depth === 1) v.finished = { args, colours: { toneMapping: r.toneMapping, outputColorSpace: r.outputColorSpace } }; // a pipeline does the colours itself, and tells the renderer to leave them
    if (info.isScene && !info.isPerspective && info.toScreen && !v.flat && !v.camera && scene.children.length > 2) v.flat = true;
    if (v.gpu && info.isScene && info.toScreen && v.depth === 1) this.seeWindow(v, scene, camera);
    // What the player holds must not take over from the world, however long the world takes to load.
    const held = !!this.profile?.handCamera && !!v.camera && info.isPerspective && (inVr && this.eyeFrames ? this.eyeFrames.holds(camera) : standsWith(camera, v.camera) && !cutsAway(camera));
    // The world once more in a single material: normals or depth for the page's own shaders (ambient occlusion), not a picture for the player.
    const helper = !!scene?.overrideMaterial && !info.toScreen && v.plain.has(scene);
    if (info.isScene && !scene.overrideMaterial) v.plain.add(scene);
    const { world } = v.chain ?? {};
    // Where the page's picture comes from is known: a light's view of the world, however large, is not it.
    const candidate = info.isScene && info.isPerspective && !info.nested && !cutsAway(camera) && (world ? world.scene === scene && world.camera === camera : info.viewSized && !held);
    const width = target && target !== this.xrTarget ? target.width
      : v.canvasWidth * (candidate && !v.gpu && v.depth === 1 ? shareOfPicture(r, this.worldSettings.larger(this.pictureSize)) : 1); // a map in a corner is not the player's view
    const name = this.profile?.exposureUniform;
    if (name && !this.pageQuad && !info.isPerspective) {
      const exposure = findUniform(scene, name);
      if (exposure) this.pageQuad = { object: scene, camera, exposure };
    }

    if (!inVr) {
      const before = r.info.autoReset && !v.gpu ? 0 : // WebGPURenderer resets the counters once a frame
        r.info.render.triangles;
      v.render.apply(r, pageArgs);
      if (v.depth === 1) v.chain?.note(scene, camera, target, r.info.render.triangles - before, this.win.performance.now(), [r.domElement.width / r.domElement.height, this.win.innerWidth / this.win.innerHeight], onScreen(r));
      if (candidate && this.noteCandidate(v, scene, camera, width, r.info.render.triangles - before, !!v.gpu && v.toScreen)) { v.buffered = target !== null; v.inside = v.depth > 1; }
      if (candidate && v.depth === 1 && camera === v.camera) this.lookThrough(camera);
      if (target === null && v.depth === 1 && this.picksPicture) v.finish?.drew();
      return;
    }

    if (!v.gpu && !this.inXrFrame && info.toScreen && v.depth === 1) this.between?.note(() => { v.render.apply(r, args); });
    if (this.inXrFrame) this.eyeFrames?.drawBegins();
    if (v.depth === 1 && info.toScreen) this.canvasCopies?.drew(args, this.frameStats.frames);
    if (v.depth === 1 && info.toScreen && this.inXrFrame) this.smallDraws?.drew(args, scene === v.selector.main || camera === v.camera, this.frameStats.frames);
    if (this.eyePipeline && !this.inXrFrame && this.eyeSize) {
      this.eyePipeline.prepare(this.eyeSize, info.toScreen, () => { v.render.apply(r, args); });
      return;
    }
    // The world is on the screen already, and this goes into a buffer of its own: a layer over it. Drawn as the world, it would need other shaders than the page has.
    const layer = this.picksPicture && !v.gpu && !this.eyeFrames && this.mainDrawn && !info.toScreen;
    if (candidate && !layer && (info.isMainScene = this.noteCandidate(v, scene, camera, width, null, !!v.gpu && v.depth === 1 && info.toScreen)) && this.picksPicture) v.buffered = target !== null && target !== this.xrTarget;
    if (info.isMainScene) v.open = scene;
    const inset = v.depth === 1 && info.toScreen && !info.isMainScene ? this.inset(v) : null;
    if (inset) {
      this.stats.aux++;
      const { shadowMap } = r, { autoUpdate } = shadowMap;
      if (scene === v.selector.main) shadowMap.autoUpdate = false; // its shadows are those of the world just drawn
      try { this.drawHud(v, () => { v.render.apply(r, args); }, inset); } finally { shadowMap.autoUpdate = autoUpdate; }
      return;
    }
    // A menu needed no more than the simple way. What the player goes to from there may have a pipeline.
    if (this.simpleSoFar && info.toScreen && !info.isScene && v.depth === 1 && !v.inside) this.seePipeline(v, scene);
    if (this.frameSteps?.running) {
      if (info.toScreen && !info.isScene && v.depth === 1 && !v.inside) this.seePipeline(v, scene);
      this.drawingEyes = true;
      try { if (this.frameSteps.takes(args, info.toScreen)) { this.stats[info.isMainScene ? 'main' : info.toScreen ? 'post' : 'aux']++; return; } } finally { this.drawingEyes = false; }
    }
    if (this.eyeFrames?.target) {
      if (this.picksPicture && info.toScreen && this.eyeFrames.drawn && !info.isPerspective && !coversPicture(scene, camera)) { this.stats.aux++; this.drawHud(v, () => { v.render.apply(r, args); }); return; }
      if (v.depth === 1) {
        const side = info.isPerspective && this.eyeFrames.isSide(camera);
        this.eyeFrames.last?.note(args, info.isPerspective && !side && ((standsWith(camera, this.eyeFrames.camera) && !cutsAway(camera)) || this.eyeFrames.holds(camera)), side);
        if (v.chain && !this.eyeFrames.last?.isPlaying) {
          v.chain.note(scene, camera, info.toScreen ? null : target, 0, this.win.performance.now(), [...this.eyeFrames.shapes, v.shape], onScreen(r));
        }
      }
      const apart = this.profile?.handCamera === 'apart' && (candidate || held) && scene !== v.selector.main;
      if (v.depth === 1 && this.eyeFrames.isFirst && !this.evenDone.has(scene) && (scene === v.selector.main ? info.isMainScene : camera === v.camera && (scene as { isScene?: boolean }).isScene)) this.evenWorld(scene, camera);
      this.drawEyeFrame(v, args, target, info.isMainScene, apart);
      return;
    }
    // With the pipeline for each eye, the world comes from the pipeline: other draws of it are the page's preparations.
    if (this.eyePipeline && !info.toScreen) {
      info.isMainScene = false;
      if (v.depth > 1 && scene === v.selector.main && camera === v.camera) this.eyePipeline.early.world();
    }
    if (helper || (this.profile?.depthPrepass && target?.depthTexture)) info.isMainScene = false;
    if (v.depth === 1 && !this.profile) v.chain?.note(scene, camera, info.toScreen ? null : target, 0, this.win.performance.now(), [v.shape], onScreen(r));
    if (!this.inXrFrame && !info.toScreen && info.isMainScene) { // a photo for the page itself, not a picture for the eyes
      info.isMainScene = false;
      if (camera === v.camera) this.between?.shape(camera, target!, v.shape);
    }
    // The page draws its world straight to the screen, and then flat things over that. There is nothing to be finished here: it can only be a HUD.
    if (this.picksPicture && !v.gpu && !this.eyePipeline && !this.frameSteps && this.inXrFrame && this.mainDrawn && v.depth === 1 && info.toScreen && !info.isPerspective && scene !== v.selector.main && !coversPicture(scene, camera) && this.isWhole(r)) {
      this.stats.aux++;
      this.drawHud(v, () => { v.render.apply(r, args); });
      return;
    }
    const kind: PassKind = classifyPass(info);
    this.stats[kind]++;
    if (kind === 'main') {
      const layers = this.parts.next(camera.layers.mask);
      if (layers === null) return;
      this.pageTarget = target === this.xrTarget ? null : target;
      if (!v.gpu && info.toScreen) this.worldSettings.note(r); else this.worldSettings.forget();
      const { frameSteps } = this, world = () => { this.drawXr(v, scene, camera, layers); }, draw = frameSteps ? () => { frameSteps.toHeadset(world); } : world;
      if (this.mainDrawn || scene !== v.selector.main || this.headCamera?.applied || (this.skippedFrame.active && !this.ownLimit.active)) draw();
      else if (this.evenSteps.draw(scene, camera, this.frameTime, draw)) this.stats.evened++;
    }
    else if (kind === 'aux') {
      if (this.profile?.skipHelpers && !info.nested) return;
      const enabled = r.xr.enabled;
      const plain = () => { v.render.apply(r, args); }, pipeline = v.depth === 1 && target && v.camera ? this.eyePipeline : null;
      const beside = pipeline ? () => { pipeline.beside(scene, camera, v.camera!, target!, () => this.eyesOf(v), plain); } : plain;
      const draw = pipeline && this.inXrFrame && !info.isScene && !info.isPerspective ? () => { pipeline.early.beside(scene, target!, beside); } : beside;
      r.xr.enabled = false;
      try { if (v.gpu) withoutHeadset(v.gpu, draw); else draw(); } finally { r.xr.enabled = enabled; }
    }
    else if (v.gpu && info.toScreen && !info.isScene) {
      if (this.eyePipeline?.takes(scene)) { this.seePipeline(v, scene); this.stats.post--; this.stats.main++; this.drawEyes(v, (p, cam, eyes, to) => { p.draw(scene, camera, cam, eyes, to); return true; }); }
      else this.notePipeline(v, scene);
    }
  }

  /**
   * The pipeline is skipped in VR, and the scene it would have drawn goes straight to the headset. That happens after
   * the page's frame: right now the renderer has the pipeline's colour settings, not the page's.
   */
  private notePipeline(v: View, quad: Scene): void {
    this.pipelineLayers |= this.seePipeline(v, quad);
  }

  /** What size the page believes its picture to have: without a picture of its own for each eye that is still its window's. */
  private hudShape({ shape }: View): { w: number; h: number } {
    const { innerHeight: h } = this.win;
    return this.eyeFrames?.pictureSize ?? { w: h * shape, h };
  }

  /** Does the page draw to all of its picture now? Not into a corner of it, as for a small map: that would fill the whole screen in VR. */
  private isWhole(r: WebGLRenderer): boolean {
    let w = Infinity, h = Infinity;
    r.getViewport?.({ copy: (v: { z: number; w: number }) => { w = v.z; h = v.w; } } as never);
    const { width, height } = this.pictureSize;
    return w >= 0.95 * width && h >= 0.95 * height;
  }

  /** In VR the page may go by its window or by the headset's buffer. */
  private get pictureSize(): { width: number; height: number } {
    const { innerWidth, innerHeight } = this.win, { width, height } = this.xrInfo ?? { width: innerWidth, height: innerHeight };
    return { width: Math.min(innerWidth, width), height: Math.min(innerHeight, height) };
  }

  /** Over its finished world the page draws into a corner now: a map, a mirror, a view of its own. On the flat picture that is a part of the HUD. */
  private inset(v: View): ReturnType<typeof insetOn> {
    const { eyeFrames, worldSettings: { view } } = this, { width, height } = this.pictureSize;
    if (v.gpu || !this.picksPicture || this.eyePipeline || this.frameSteps || !this.inXrFrame || !(eyeFrames ? eyeFrames.drawn && this.wholeEye : this.mainDrawn)) return null;
    const whole = view && view[2] >= 0.95 * width && view[3] >= 0.95 * height ? view : null;
    if (!eyeFrames) return whole && insetOn(v.renderer, whole, hudSize(this.hudLaid(v)));
    const { windowSize: win } = this, at = this.readPlaces?.under(viewOf(v.renderer)) ?? null, size = at ? win : this.wholeEye!;
    const picture: Four = [0, 0, size.w, size.h];
    if (!insetOn(v.renderer, picture, size, at)) return null; // the HUD is not laid out for what does not come to it
    return insetOn(v.renderer, picture, hudSize(this.hudLaid(v, size.w === win.w && size.h === win.h ? win : null)), at);
  }

  private get windowSize(): { w: number; h: number } { return { w: this.win.innerWidth, h: this.win.innerHeight }; }

  /** The size that the page's drawn HUD is laid out for in this frame. `window`: what comes now has its place in that, and there it hangs, if nothing goes by the eye. */
  private hudLaid(v: View, window: { w: number; h: number } | null = null): { w: number; h: number } {
    const { hudNow: now, frameStats: { frames } } = this;
    if (now.frame === frames) return now.shape;
    now.frame = frames;
    if (!window || frames - now.flat < HUD_FLAT) return now.shape = this.hudShape(v);
    const sharp = Math.min(2, Math.max(1, HUD_TALL / window.h)); // the monitor's pixels are few for a headset
    return now.shape = { w: window.w * sharp, h: window.h * sharp };
  }

  /** The page's HUD, drawn with three.js: to the screen in VR, not into the eyes. */
  private drawHud(v: View, paint: () => void, inset: ReturnType<typeof insetOn> = null): void {
    const { eyeFrames } = this, r = v.renderer;
    if (v.gpu || this.hudFailed || !this.xrTarget || !this.settings.hud) return;
    try {
      this.hud ??= new DrawnHud(r);
      if (!this.hud.works) { this.hudFailed = true; return; }
      if (!inset) this.hudNow.flat = this.frameStats.frames;
      this.hud.draw(this.frameStats.frames, eyeFrames?.eyeNow ?? 0, this.hudLaid(v), this.xrTarget, paint, inset);
    } catch (e) { this.hudFailed = true; this.log.error('the page\'s drawn HUD', e); }
  }

  /** Everything the page draws for one eye. Its canvas is that eye's part of the headset's picture. */
  /** The world of a page that moves it in steps goes on to where it would be by now, for both eyes. The rig has done so by itself. */
  private evenWorld(scene: Scene, camera: PerspectiveCamera): void {
    this.evenDone.add(scene);
    if (!this.evenSteps.active) return;
    updateWorld(scene);
    if (!camera.parent) camera.updateMatrixWorld();
    const moved = this.evenSteps.things(scene, camera, this.wentOn);
    if (moved.length) {
      const undo = holdMoved([scene], moved), before = this.evenBack;
      this.evenBack = () => { undo(); before?.(); };
    }
    if (this.evenSteps.moves && scene === this.active?.selector.main) this.stats.evened++;
  }

  private drawEyeFrame(v: View, args: Parameters<RenderFn>, target: WebGLRenderTarget | null, main: boolean, apart: boolean): void {
    const r = v.renderer;
    const toScreen = target === null || target === this.xrTarget;
    const { eyeFrames } = this;
    const map = !main && !toScreen && args[0] === v.selector.main && (args[1] as unknown as { isOrthographicCamera?: boolean }).isOrthographicCamera;
    if (map && this.maps && v.depth === 1) return this.drawMap(v, args, target!);
    this.maps?.touched(target);
    const draw = () => {
      const scene = args[0] as Scene, camera = args[1] as PerspectiveCamera, eyes = main && v.depth === 1 ? eyeFrames!.firstOf(camera) : null;
      const plain = () => { v.render.apply(r, args); }, tape = main && v.depth === 1 && eyeFrames!.repeats ? this.tape : null, both = tape && eyeFrames!.firstSoon(camera), shown = eyeFrames?.last ?? null;
      const said = !tape ? plain : both ? () => { tape.record(scene, camera, () => forBoth(camera, both), plain, shown?.turns); } : eyeFrames!.isSecond ? () => { tape.second(scene, camera, plain, (eyeFrames!.numbers?.parted ?? 0) + (shown?.swapped ?? 0)); } : plain;
      const own = shown && v.depth === 1 && !eyeFrames!.isSecond ? () => shown.first(said) : said;
      if (this.lean && !eyes && !eyeFrames!.isSecond) this.unseenShadows?.noteReuse(scene);
      const run = this.lean ? () => { this.lean!.draw(scene, v.depth === 1 ? eyeFrames!.last?.now ?? null : null, own, eyes && { camera, eyes }); } : own;
      if (this.profile?.handCamera && !main) eyeFrames!.asEye(args[1] as PerspectiveCamera, run, apart, !this.picksPicture ? null : args[0] as Scene); else run();
    }, drawn = () => { if (v.depth === 1) eyeFrames!.withNumbers(v.selector.main, main ? draw : () => { eyeFrames!.fromMiddle(args[0] as Scene, args[1] as PerspectiveCamera, toScreen ? null : target, draw); }, args[1] as PerspectiveCamera, args[0] as Scene); else draw(); };
    this.stats[main ? 'main' : toScreen ? 'post' : 'aux']++;
    const fire = main && this.aimDepth && v.depth === 1 ? () => eyeFrames!.fire : null;
    if (main && !toScreen && !eyeFrames!.last?.isPlaying) eyeFrames!.drewWorld(target!);
    if (!toScreen && v.depth === 1) eyeFrames!.noteDraw(target!, main);
    eyeFrames!.numbers?.leave(args[1] as PerspectiveCamera);
    eyeFrames!.draws(args[1] as PerspectiveCamera);
    if (v.depth === 1) eyeFrames!.last?.placed();
    if (main && v.depth === 1) eyeFrames!.levels.look(args[0] as Scene);
    if (!main && !toScreen) eyeFrames!.noteReflection(args[1] as PerspectiveCamera);
    if (this.profile?.mirrors && !main) eyeFrames!.mirror(args[1] as PerspectiveCamera);
    if (this.patches && !(args[1] as PerspectiveCamera).isPerspectiveCamera) this.patches.apply(args[0] as Scene); // the page's full-screen shaders
    if (toScreen && this.headsetLayer?.isFlat && ((args[1] as PerspectiveCamera).isPerspectiveCamera || !onlyCovers(args[0] as Scene, args[1] as PerspectiveCamera))) this.needSmooth('the page draws more than its finished picture');
    const first = !eyeFrames!.drawn;
    if (toScreen) {
      if (first) this.wholeEye = null;
      if (v.depth === 1) this.wholeEye ??= filled(r, eyeFrames!.pictureSize, this.windowSize);
      r.setRenderTarget(eyeFrames!.target);
      this.mainDrawn = eyeFrames!.drawn = true;
    }
    const bare = () => { v.graphics.draw(this.frameStats.frames, this.settings, drawn); }, line = fire?.(), into = r.getRenderTarget() as WebGLRenderTarget | null;
    const world = main && into && v.depth === 1 && this.farSky ? () => { this.underSky(v, into, args[0] as Scene, args[1] as PerspectiveCamera, bare); } : bare;
    try {
      if (main && line && into) this.aimDepth!.watch(into, args[1] as PerspectiveCamera, line.from, line.dir, this.orbit.radius ? this.orbit.radius + 0.5 : 0.7, () => this.watchHand(into, args[1] as PerspectiveCamera, world), this.orbit.reach);
      else if (main) world();
      else if (toScreen && v.depth === 1) {
        const [scene, camera] = args as [Scene, PerspectiveCamera], { bend } = eyeFrames!;
        const laid = v.gpu || this.hudFailed || (camera as { isPerspectiveCamera?: boolean }).isPerspectiveCamera ? null : (this.laid ??= new LaidHuds(this.win)).in(scene, this.hudShape(v), v.shape);
        if (laid?.kept) this.hudLaid(v, { w: laid.canvas.width, h: laid.canvas.height });
        if (laid) this.drawHud(v, () => { this.hud!.lay(laid.canvas, laid.version, laid.hard); });
        const bare = laid && !this.hudFailed ? () => { laid.without(drawn); } : drawn;
        eyeFrames!.onCanvas(scene, camera, first, bend ? () => bend.step(scene, camera, bare) : bare);
      }
      else if (!toScreen && eyeFrames!.edges.has(target!) && !(args[1] as PerspectiveCamera).isPerspectiveCamera && onlyCovers(args[0] as Scene, args[1] as PerspectiveCamera)) eyeFrames!.edges.cover(drawn);
      else drawn();
    } finally { if (toScreen) r.setRenderTarget(target); }
  }

  private underSky(v: View, into: WebGLRenderTarget, scene: Scene, camera: PerspectiveCamera, draw: () => void): void {
    const { rig, farSky } = this, eyeFrames = this.eyeFrames!, up: [number, number, number] = rig?.zUp ? [0, 0, 1] : [0, 1, 0];
    if (!rig || !farSky || rig.round.middle || !camera.isPerspectiveCamera) return draw();
    if (!eyeFrames.isSecond) {
      const half = eyeFrames.pageHalf, e = eyeFrames.pageAt.elements, long = Math.hypot(e[8]!, e[9]!, e[10]!) || 1;
      farSky.read(this.win.performance.now(), half === null ? null : endsBelow((e[8]! * up[0] + e[9]! * up[1] + e[10]! * up[2]) / long, half));
    }
    farSky.watch(into, camera, up, !!scene.background, draw);
  }

  /** Something with edges of its own goes straight into the headset's buffer. */
  private needSmooth(why: string): void {
    if (!this.headsetLayer?.isFlat) return; // it was made without samples only because of the finished picture
    this.log.info('smooth edges for the headset\'s buffer: ' + why);
    this.attempt('smooth edges', () => this.headsetLayer!.smooth());
  }

  /** The world from above, or from the sun. */
  private drawMap(v: View, args: Parameters<RenderFn>, target: WebGLRenderTarget): void {
    this.maps!.draw(args[1] as unknown as MapCamera, target, () => {
      this.stats.aux++;
      v.render.apply(v.renderer, args);
    });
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

  private keepStill(v: View): void {
    const { camera } = v, device = v.gpu?.backend.device as unknown as GPUDevice | undefined; // none: it draws with WebGL
    const { renderer: r, finished } = v;
    if (!device || !v.inside || !camera || !finished) return;
    this.attempt('last picture', () => {
      // Between two frames nobody but the screen has the picture of the canvas: it is drawn once more.
      const target = r.getRenderTarget(), { toneMapping, outputColorSpace } = r;
      r.setRenderTarget(null);
      Object.assign(r, finished.colours);
      try { r.render(...finished.args); } finally { Object.assign(r, { toneMapping, outputColorSpace }); r.setRenderTarget(target); }
      v.still = CanvasPicture.of(r.domElement, device, camera);
    });
  }

  private dropStill(v: View): void { v.still?.dispose(); v.still = null; }

  /** The page stops its loop: the picture it has now is the last one for as long as it likes. */
  private holdPicture(v: View): void {
    const { eyePipeline, eyeSize } = this, { cameras } = v.renderer.xr.getCamera();
    if (!eyePipeline || !eyeSize || !v.camera || this.drawingEyes || !cameras.length) return;
    this.drawingEyes = true;
    this.attempt('last picture', () => { eyePipeline.hold(v.camera!, cameras, eyeSize); });
    this.drawingEyes = false;
  }

  /** Where the eyes are now, for what the page draws before its pipeline. */
  private eyesOf(v: View): readonly PerspectiveCamera[] {
    if (!this.inXrFrame || !this.rig || !v.camera) return [];
    this.followPage(v.camera);
    v.renderer.xr.updateCamera(this.rig.eye);
    return v.renderer.xr.getCamera().cameras;
  }

  /** A camera that already follows the head has moved the rig itself. */
  private followPage(camera: PerspectiveCamera): void {
    if (this.headCamera?.applied && this.headCamera.camera === camera) return;
    this.rig!.follow(camera, this.settings);
  }

  /** The world is drawn from inside the page's pipeline. Unseen there, it would be given up for a portrait or a preview that the page draws beside it. */
  private noteInside(v: View, args: Parameters<RenderFn>): void {
    const [scene, camera] = args as [Scene, PerspectiveCamera];
    if (!scene?.isScene || !camera?.isPerspectiveCamera || scene.overrideMaterial || cutsAway(camera)) return;
    // A page may keep its passes out of sight. What it draws in here goes to the screen, unlike what its puddles show, drawn beside it:
    // without a word from here, their camera would soon be the only one still seen.
    if (scene === v.selector.main && (camera === v.camera || v.cameras.known(this.win.performance.now()))) {
      v.selector.seen(scene, this.win.performance.now(), null);
      if (camera === v.camera) v.cameras.seen(camera, v.canvasWidth, this.win.performance.now(), true);
    } else if (isViewSized(v.renderer.getRenderTarget() as WebGLRenderTarget | null, v.canvasWidth)) this.noteCandidate(v, scene, camera, v.canvasWidth, null, scene === v.selector.main);
  }

  private noteCandidate(v: View, scene: Scene, camera: PerspectiveCamera, width: number, triangles: number | null, shown = false): boolean {
    if (!this.views.includes(v)) { // the page draws with it again after all
      if (isLost(v)) return false;
      v.dropped = false;
      this.views.push(v);
    }
    const prev = v.selector.main;
    const into = v.renderer.getRenderTarget() as WebGLRenderTarget | null;
    // What is behind water or glass may be drawn before the world, with a copy of the player's camera that sees more. What he holds is drawn with less too, but over the world.
    const before = !!v.gpu && !!v.camera && !!v.drawnInto && into !== v.drawnInto && standsWith(camera, v.camera) && !!widerBy(v.camera.projectionMatrix, camera.projectionMatrix);
    const isMain = v.selector.seen(scene, this.win.performance.now(), triangles, shown, before);
    if (!isMain) return false;
    if (prev !== scene) v.cameras.reset();
    // The picture of the water may be larger than the player's: pages with a slow graphics card make only their own smaller.
    // Of two views the one in the picture on the screen is the player's: seen from the mirror of a ceiling he is the one who stands below.
    else if (shown && !v.cameras.known(this.win.performance.now())) v.reflections.delete(camera);
    else if (v.camera && camera !== v.camera) {
      if (reflectsBelow(camera, v.camera)) v.reflections.add(camera);
      else if (reflectsBelow(v.camera, camera)) { v.reflections.add(v.camera); v.cameras.reset(); }
    }
    if (!v.gpu && !v.mirrored && into && v.camera && camera !== v.camera) v.mirrored = v.reflections.has(camera) || isMirrored(v.camera.matrixWorld, null, camera.matrixWorld);
    if (v.reflections.has(camera)) return false;
    if (!v.cameras.seen(camera, width, this.win.performance.now(), shown)) return false;
    v.camera = camera;
    v.drawnInto = into;
    v.drawnAt = this.win.performance.now();
    if (prev !== scene) {
      v.foundAt = v.drawnAt;
      this.log.info(prev ? 'main scene switched' : 'main scene found');
      if (!prev) this.win.setTimeout(() => this.help?.readScripts(), 1500); // the page is busy starting
      if (this.active === v) { v.graphics.apply(scene, this.settings); this.patchShaders(scene); }
      this.win.setTimeout(() => void this.warmUp(v), WARM_AFTER);
    }
    return true;
  }

  /** Drawing straight to the headset needs other shader variants than the page's own targets: compile them early. */
  private async warmUp(v: View): Promise<void> {
    const scene = v.selector.main;
    if (v.gpu) return; // it compiles for a pair of eyes only during a session
    // In VR the page's own frame draws the scene into the same buffer of the page as now: its shaders are ready.
    // Others would be made for nothing, and in big scenes that holds up the game for a minute.
    if ((this.picksPicture ? this.settings.fullPicture && !this.autoTrouble : this.own!.eyeFrames) && v.buffered && scene) { v.warmedUp = scene; v.warm = true; return; }
    if (this.active || this.entering || !scene || !v.camera || v.warmedUp === scene || isLost(v)) return;
    v.warmedUp = scene;
    v.warm = false;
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
    if (v.warmedUp === scene) v.warm = true;
  }

  private pickView(lostToo = false, not: View | null = null): View | null {
    let best: View | null = null;
    for (const v of this.views) {
      if (v !== not && (v.leftAt === null || v.usedAt > v.leftAt) && (lostToo || !isLost(v)) && v.selector.main && v.camera && (!best || goesBefore(v, best))) best = v;
    }
    return best;
  }

  // ------------------------------------------------------------- VR session

  /** Must be called from a user gesture. */
  async enter(): Promise<void> {
    if (this.entering || this.session) return;
    this.asked = true;
    this.refused = null;
    const v = this.pickView();
    if (!v && this.pickView(true)) return this.refuse('WebGL context is lost: wait a few seconds, and reload the page if it does not come back');
    const direct = !v && this.direct?.ready ? this.direct : null;
    if (!v && this.opensAgain) return this.withoutGpu.openAgain();
    if (!v && !direct) return this.canAsk ? this.askEarly() : this.log.info(startAdvice(this.startState));
    this.back.forget();
    if (!this.win.navigator.xr) return this.refuse(NO_WEBXR);
    if (v?.renderer.xr.isPresenting) return this.refuse('the page is already in VR on its own');
    const device = direct?.device;
    if (device && this.watched !== device) {
      this.watched = device;
      this.watch(device, () => { this.lostDevice = device; }, () => this.directVr?.device === device);
      await Promise.resolve(); // a device that was lost before says so now
    }
    const problem = this.gpuTrouble(v ?? undefined, device ?? null);
    if (problem) return this.refuse(problem);
    const entry = this.entering = new Entry(this.win);
    this.lock?.hold();
    const { limits } = this;
    const restoreSize: (session?: XRSession) => void = v ? keepSize(v.renderer) : () => {};
    let session: XRSession | null = null;
    let ended = false;
    this.exitReason = null;
    if (this.trouble === OUT_OF_MEMORY || this.trouble === GRAPHICS_BACK || this.trouble === CANT_DRAW) this.trouble = null; // the player tries again, perhaps with fewer programs open
    try {
      this.log.info('step 1/4: asking for a VR session');
      const asked = this.lent ? Promise.resolve(this.lent.session) : this.win.navigator.xr.requestSession('immersive-vr', sessionOptions(!v || takesGpu(v.gpu)));
      const request = asked.then((s) => { this.lensMask.listen(s); return s; });
      session = await entry.wait(request, limits.session, `no answer in ${limits.session / 1000} s`, (late) => {
        this.log.info('the headset has answered too late: closing that session');
        late.end().catch(() => {});
      });
      session.addEventListener('end', () => { ended = true; });
      session.addEventListener('visibilitychange', () => this.log.info('session visibility: ' + session?.visibilityState));
      this.log.info('step 2/4: session granted, connecting ' + (v ? 'three.js' : 'the page'));
      if (v) await this.connect(v, session, entry); else await this.connectDirect(direct!, session, entry);
      if (ended) throw new Error('the session ended while starting');
      session.addEventListener('end', () => this.onEnd());
      this.session = session;
      this.gamepad.announce(true);
      this.play(session);
      this.ui.say('Hold the right stick to open the tab2vr menu', 6000);
    } catch (e) {
      if (entry.cancelled) this.log.info('VR start cancelled: ' + (e as Error).message);
      else this.log.error('could not enter VR', e);
      if (isOutOfMemory(e)) this.setTrouble(OUT_OF_MEMORY);
      if (session && !ended) await new Entry(this.win).wait(session.end(), limits.end, 'no answer').catch((x) => this.log.error('closing the session', x));
      if (this.active || this.directVr) this.onEnd();
      if (session) this.attempt('canvas size', () => restoreSize(session!));
      if (!entry.cancelled) this.refuse(session ? NOT_STARTED : refusal(e, this.headset) ?? NO_SESSION);
    } finally {
      this.entering = null;
      if (!this.session) this.attempt('mouse', () => this.lock?.stop());
      this.panel.refresh();
    }
  }

  /** This page draws no more, the next one is loading in its frame. The session stays, with the waiting room in it. */
  private async pausePage(): Promise<void> {
    const { session, limits } = this;
    if (!session || this.exitReason) return;
    this.changing?.cancel('the page opens another one');
    this.pausing?.cancel('and another one');
    const entry = this.pausing = new Entry(this.win);
    if (this.active) this.disconnect(this.active);
    this.frames.stop();
    for (const v of this.views) if (!v.gpu) v.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.stopImmediatePropagation(); // some pages load themselves again then, and it would be instead of the next one
      this.drop(v);
    }, { capture: true, once: true });
    this.discardViews();
    // The world of a page that draws with WebGPU is freed too, once the room has taken its place: a card may not hold two of them.
    const devices = this.views.map((v) => v.gpu?.backend.device as GPUDevice | undefined);
    this.room?.close();
    this.room = null;
    const poll = () => { const hands = readHands(session.inputSources), now = this.win.performance.now(); for (const h of this.holds) h.poll(hands, now); };
    try {
      this.room = await entry.wait(WaitingRoom.open(this.win, session, poll), limits.connect, 'no answer', (late) => late.close()).catch((e) => {
        if (!entry.cancelled) this.log.error('no waiting room', e);
        return null;
      });
      this.win.setTimeout(() => { for (const d of devices) d?.destroy(); }, ROOM_SHOWS);
      await entry.wait(new Promise<never>(() => {}), limits.renderer, `the next page shows nothing in ${limits.renderer / 1000} s`);
    } catch (e) {
      if (entry.cancelled || this.session !== session) return;
      this.exit((e as Error).message);
    }
  }

  /** The page around this one was in VR: goes on there as soon as there is something to show. */
  private async goOn(lent: Lent): Promise<void> {
    const { session } = lent, entry = this.changing = new Entry(this.win);
    session.addEventListener('end', () => { if (this.lent === lent) this.lent = null; entry.cancel('VR has ended'); });
    this.log.info('this page was opened in VR: it goes on when the game is ready');
    try {
      await entry.wait(this.nextView(entry), this.limits.renderer, `nothing in ${this.limits.renderer / 1000} s`);
      this.changing = null;
      await this.enter();
      if (this.session !== session) return;
      lent.taken();
      this.nextPage.wakeSound(session);
    } catch (e) {
      if (!entry.cancelled) { this.log.error('going on in VR', e); lent.failed('the next page can\'t go on in VR'); }
    } finally { if (this.changing === entry) this.changing = null; }
  }

  /** This page goes away, the session belongs to the one around it. */
  private giveBack(): void {
    const lent = this.lent!;
    this.lent = null;
    this.changing?.cancel('the page is closed');
    this.entering?.cancel('the page is closed');
    if (this.active) this.disconnect(this.active);
    this.session = null;
    if (this.heldPage.on) this.letPageGo('VR is over');
    lent.gone();
  }

  /** Hands the session to this renderer and prepares everything that depends on it. */
  private async connect(v: View, session: XRSession, entry: Entry): Promise<void> {
    const canvas = { width: v.renderer.domElement.width, height: v.renderer.domElement.height, ratio: v.renderer.getPixelRatio() }; // three.js gives it the size of the headset's picture
    const { limits } = this;
    const ended = endOf(session);
    if (!v.gpu) this.attempt('dots', () => dotsOf(v.renderer.getContext())?.before(v.renderer.getPixelRatio(), v.camera ? lensPower(v.camera) : 0));
    if (!v.gpu) await entry.wait(this.adapt(v), limits.connect, `the graphics card was not ready in ${limits.connect / 1000} s`);
    if (this.picksPicture) {
      this.finish = v.finish?.find() ?? null;
      this.choose(choosePicture({ gpu: !!v.gpu, buffered: v.buffered, inside: v.inside, window: this.windowed(v), page: !v.window?.camera, recolored: !!this.finish, apart: v.chain?.apart || v.chain?.layered, copied: v.copied, mirrored: v.mirrored }, this.settings.fullPicture, this.autoTrouble));
      this.autoWatch = new AutoWatch();
      this.log.info(`picture: ${this.auto!.mode}, ${this.auto!.why}`);
    }
    if (v.gpu) { fewerWrites(v.gpu); pageBundles(v.gpu); }
    { const old = v.gpu ? null : modernXr(v.renderer, v.camera!), past = v.gpu ? null : colorsPastShaders(v.renderer), places = placeEyesInWorld(v.renderer), lens = reverseEyes(v.renderer, v.camera!), colors = v.gpu && finishColors(v.gpu, v.renderer.domElement, () => { v.render.call(v.renderer, v.selector.main!, v.camera!); }), texture = v.gpu && holdTexture(v.gpu, threeRevision(this.win)), lights = v.gpu && lightsForLenses(v.gpu); this.restoreOldXr = () => { lights?.(); texture?.(); colors?.(); lens(); places(); past?.(); old?.(); }; }
    this.rig = new Rig(v.camera!, this.profile?.followPitch);
    this.menuAside = new MenuAside();
    this.asideLook = this.canvasAside = 0;
    this.rig.up = (camera) => {
      const { worldUp } = this, was = worldUp.z;
      worldUp.see(camera, v.slant?.has(camera) ? camera : v.selector.main); // a camera of `slant` has been looked at already: it is told of z only if that is up
      if (worldUp.z !== was) this.log.note(`the page's world has ${worldUp.z ? 'z' : 'y'} up`);
      return worldUp.z;
    };
    this.orbit.forget();
    const above = this.above = new FromAbove(() => v.selector.main, () => !!this.controls?.channel && !this.controls.mouse && !this.controls.flies && !this.controls.rolls, () => !!this.controls?.table || !!this.size?.table, (mesh) => !v.gpu && liftedBy(v.renderer, mesh), () => this.rig?.round ?? null, (pos, dir) => { const { middle } = this.rig!.round; return middle && groundAlong(pos, dir, middle, this.ground?.seen ?? []); });
    this.ground = null;
    this.size = this.sizeWas && this.sizeWas.scene === v.selector.main ? this.sizeWas.size.again() : new WorldSize(() => v.selector.main, v.camera!.position.constructor as never);
    this.rig.above = (pos, down, ahead, meter, view) => {
      const was = above.found;
      above.place(pos, down, ahead, meter, view, this.win.performance.now());
      if (above.found && above.found !== was) this.log.note(`the page looks down at ${Math.round(down * 57.3)}°, ${above.found.far.toFixed(1)} away: the player sees that at ${Math.round(above.found.angle * 57.3)}° from ${above.found.reach.toFixed(1)}`);
    };
    // What the page's water shows is drawn for where its camera stands: for a player who stands elsewhere it would be torn into stripes.
    const beside = new FromBeside(() => v.selector.main, () => !v.gpu && !v.mirrored && !this.lock?.element && !above.found && !!this.controls?.channel && !this.controls.mouse && !this.controls.flies && !this.controls.rolls, v.camera!.position.constructor as never);
    this.rig.beside = (camera, meter) => {
      const was = beside.found, nearer = beside.poll(camera, meter, this.win.performance.now()), { found } = beside;
      if (found && found !== was) this.log.note(`the page goes along beside somebody ${found.far.toFixed(1)} away, with a narrow lens: the player stands ${found.reach.toFixed(1)} from him`);
      return nearer;
    };
    const below = this.below = new FromBelow(() => v.selector.main, () => !this.lock?.element && !(this.controls && (this.controls.mouse || this.controls.flies || this.controls.rolls || this.controls.wheel)), () => this.windowBefore(v), v.camera!.position.constructor as never);
    this.rig.below = (camera) => {
      const was = below.found, place = below.poll(camera, this.worldUp.z ? [0, 0, 1] : [0, 1, 0], this.win.performance.now()), { found } = below;
      if (found && found !== was) this.log.note(`the page looks up at a thing ${found.far.toPrecision(3)} away, with nothing else around: the player looks along, from ${found.reach.toPrecision(3)}, ${found.meter.toPrecision(3)} units in a meter`);
      return place;
    };
    if (this.controls) this.rig.stand = (pos, look) => {
      if (this.mouseAim) pos.set(...this.orbit.place([pos.x, pos.y, pos.z], anglesOf(look), this.rig!.heading!, this.mouseAim.level ?? 0, !!this.controls?.stands && this.mouseAim.led, this.win.performance.now()));
    };
    const stats = this.frameStats = new FrameStats();
    const card = (ms: number, menu: boolean, after = 0, handing = 0) => { stats.card(ms, menu); if ((!menu || this.played) && this.detail) { this.detail.script = stats.js; this.detail.card(ms, after, handing); } if (!v.gpu) this.sharpen(v, ms); };
    this.timer = v.gpu && takesGpu(v.gpu) ? new GpuClock(this.win, v.gpu.backend.device as unknown as GPUDevice, card) : new GpuTimer(v.renderer.getContext() as WebGL2RenderingContext, card);
    this.idleFrames = 0;
    this.shadersDue = null;
    this.failing = null;
    this.quiet = new QuietSession(v.renderer.xr, () => this.log.info('the page stops drawing for a headset: it is not told of ours'));
    if (v.gpu && CanvasCopies.supported(v.gpu)) this.canvasCopies = new CanvasCopies(this.win, v.renderer, v.gpu, v.render, canvas, (x) => this.log.error('a copy of the canvas', x));
    this.active = v;
    v.graphics.apply(v.selector.main!, this.settings);
    if (v.gpu && this.picksHud) this.seeOver(v, v.gpu);
    if (v.gpu && this.profile?.eyePipeline) this.useEyePipeline(v, v.gpu);
    if (v.gpu && this.profile?.frameSteps) {
      this.useFrameSteps(v, v.gpu);
    }
    if (this.profile?.headCamera || (this.frameSteps && !this.frameSteps.window)) this.followHead(v, v.camera!);
    if (this.profile?.eyeFrames && !v.gpu) this.useEyeFrames(v, this.profile);
    this.controls?.begin();
    this.help?.readScripts();
    this.help?.begin();
    this.useMouse();
    const view = this.headCamera?.viewProjection ?? (this.eyeFrames ? v.camera!.matrixWorldInverse : undefined);
    if (this.profile?.shaders && view && !v.gpu) this.patches = new ShaderPatches(this.profile.shaders, view, v.camera!.projectionMatrix);
    this.between = new BetweenFrames(v.renderer, () => this.inXrFrame, !v.gpu);
    if (!v.gpu) {
      this.unwatchClears = watchClears(v.renderer, (wipe) => {
        const inset = v.depth === 0 ? this.inset(v) : null;
        if (inset) this.drawHud(v, wipe, inset);
        return !!inset;
      });
      this.readPlaces = new ReadPlaces(this.win, () => this.inXrFrame && !!this.eyeFrames);
      this.screenReads = new ScreenReads(v.renderer.getContext() as WebGL2RenderingContext, () => this.shownNow(v), () => this.between?.draw(), (args) => this.smallDraws?.copy(args, this.frameStats.frames) ?? null);
      this.smallDraws = new SmallDraws(v.renderer, v.render, canvas, () => this.xrTarget, (x) => this.log.error('a small picture of the page', x));
    }
    // The tape (gl-tape.ts) rests: it is not made until it wins more time than it takes.
    if (this.profile?.lateReads && !v.gpu) this.reads = new LateReads(v.renderer.getContext() as WebGL2RenderingContext);
    if (this.profile?.solidGlass && !v.gpu) this.glass = new SolidGlass(this.profile.solidGlass);
    this.patchShaders(v.selector.main!);
    v.setAnimationLoop.call(v.renderer, (t, f) => this.onFrame(v, t, f));
    this.restoreXrLoop = takeXrLoop(v.renderer, (cb) => { v.xrLoop = cb; });
    this.headsetLayer = v.gpu ? null : new HeadsetLayer(!!this.eyeFrames && v.buffered);
    if (!this.detail && (!v.gpu || this.frameSteps || this.eyePipeline)) this.detail = this.newDetail(); // what goes straight into the headset's buffer has its size: with WebGPU that one never changes
    if (this.frameSteps) this.frameSteps.detail = this.detail;
    let over = false;
    const release = stopLateStart(session, () => over || ended());
    this.frames.connecting = true;
    if (v.gpu && (isOld(threeRevision(this.win)) || !takesGpu(v.gpu))) new OldGpu(this.win, v.renderer, v.selector.main!, v.camera!, v.render);
    try {
      this.threeEnd = new EndListeners(session);
      this.xrInfo = await entry.wait(bindSession(this.win, v.renderer, session, this.settings, this.log, this.headsetLayer), limits.connect, `three.js could not connect in ${limits.connect / 1000} s`);
    } catch (e) { over = true; throw e; } finally { this.threeEnd?.stop(); this.frames.connecting = false; }
    release();
    const { layer, width, height } = this.xrInfo;
    this.log.info('step 3/4: connected, ' + (takesGpu(v.gpu) ? 'WebGPU ' : '') + layer + ' ' + width + 'x' + height);
  }

  /** in a row that the graphics card was quick enough for */
  private quick = 0;
  /** Once there is some time to spare, textures get clear at a slant as well. */
  private sharpen(v: View, ms: number): void {
    const textures = texturesOf(v.renderer.getContext()), period = this.frameStats.period(this.session?.frameRate);
    if (!textures || textures.isOn || !period) return;
    this.quick = ms < period * FREE || this.detail?.calm ? this.quick + 1 : 0;
    if (this.quick === QUICK) this.log.note(`sharpness: ${textures.turn(true)} textures are clear at a slant`);
  }

  /** A frame of the page has failed after it was told another size: from now on it always gets the one it can live with. */
  private keepsSize = false;
  private readonly frameErrors = new FrameErrors();

  /** True: the page isn't to blame, or not alone, and gets another go. */
  private frameFailed(e: unknown, stands: boolean): boolean {
    const { frameErrors: errors } = this, failed = this.eyeFrames?.failed(errors.knows(e)) ?? null;
    // It may have taken the size of its window by itself, from its settings, say, and that one is not the eye's.
    const go = !failed && stands && this.eyeFrames ? errors.again(this.frameStats.frames) : null;
    if (go) {
      if (go === 'first') {
        this.log.error('page frame error, it is told its size again', e);
        this.eyeFrames!.tellAgain();
      }
      return true;
    }
    if (failed !== 'again' || !this.keepsSize) this.log.error('page frame error', e);
    if (failed === 'size') {
      this.log.note('sharpness: the page does not get over another size, it keeps the one it had');
      errors.blame(e);
      this.keepsSize = true;
    }
    if (!failed && errors.usual(e) && this.keepsSize) {
      this.log.note('sharpness: the page fails at its old size as well, so it may get another one again');
      this.keepsSize = false;
      this.plain();
    }
    return !!failed;
  }

  private newDetail(): Detail {
    const detail = new Detail((text) => this.log.note(text));
    if (this.keepsSize) detail.stay();
    return detail;
  }

  /** As sharp as the page draws by itself. */
  private plain(): void {
    if (!this.detail) return;
    this.detail = this.newDetail();
    if (this.eyeFrames && !this.eyeFrames.whole) this.eyeFrames.retell(this.detail); else if (this.frameSteps) this.frameSteps.detail = this.detail; else this.headsetLayer?.asMade(this.settings.framebufferScale);
  }

  /** The first menu often has a lighter world behind it than the game. Later ones have the game itself, or are a HUD taken for a menu. */
  private played = false;

  /** After the page's frame: the picture may be made sharper or not so sharp from the next one on. */
  private tune(v: View, now: number): void {
    const { detail, eyeFrames, headsetLayer: layer, settings } = this;
    if (!detail || !settings.autoSharp) return;
    this.played ||= !this.frameStats.menu;
    if (!this.played) return;
    const period = this.frameStats.period(this.session?.frameRate) ?? 0;
    if (eyeFrames && !eyeFrames.whole) return eyeFrames.tune(period, now);
    if (this.frameSteps) return this.frameSteps.tune(period, now);
    if (this.eyePipeline) return void detail.frame(detail.told.scale, 1, period, now);
    // The world goes straight into the headset's buffer, so that is what changes, also where each eye has a frame of its own.
    if (!layer?.canChange || this.film || settings.filmColors || !this.mainDrawn) return;
    detail.canSmooth = detail.smooth || !layer.now.smooth;
    const { smooth } = detail, tell = detail.frame(layer.now.scale / settings.framebufferScale, 1, period, now);
    if (tell || smooth !== detail.smooth) this.attempt('sharpness', () => layer.change({ ...(tell && { scale: detail.told.scale * settings.framebufferScale }), ...(smooth !== detail.smooth && { smooth: detail.smooth }) }));
  }

  /** What turns the page's view, if it plays with the mouse. */
  private useMouse(): void {
    const { lock, mouse } = this;
    this.stickLook = this.mouseAim = null;
    if (!lock || !mouse) return;
    const move = (x: number, y: number) => {
      if (this.controls?.asks) return; // the stick; a hand waits by itself
      this.controls?.sent(x);
      // Many pages take a large jump of the mouse for a mistake of the browser, and leave it out or cut it.
      const n = this.own ? 1 : Math.min(20, Math.ceil(Math.hypot(x, y) / 100));
      for (let i = 0; i < n; i++) lock.move(x / n, y / n);
    };
    if (mouse.look) this.stickLook = new StickLook(mouse, move);
    else if (this.directVr) this.stickLook = new StickLook({ ...mouse, look: LOOK, aims: true }, move); // nothing of ours turns its view to the hand
    else (this.mouseAim = new MouseAim(mouse, move)).onAbout = () => this.orbit.snap();
  }

  /** Pages without a profile: what they have shown so far may ask for other controls. */
  private watchControls(place: { pos: Vec; dir: Vec; roll: number }, pads: ReturnType<typeof readHands>): void {
    const { controls, lock, gamepad: { gate } } = this;
    if (!controls || !lock) return;
    const at = this.win.performance.now();
    if (at - this.wordsAt > WORDS_MS) { this.wordsAt = at; this.win.setTimeout(() => this.readWords()); } // between two frames
    if (this.pauseKey.poll(at, this.shown)) this.pressPause();
    if (this.resumeButton?.poll(at, this.shown)) this.log.note('controls: the menu stays after the key for a pause, its own button to go on is pressed');
    if (lock.refused && !gate.all && !this.ui.menu && this.ui.looks >= 2 && lock.grant()) this.log.note('controls: the browser had refused the page the mouse, it gets it now');
    const button = this.menuButton?.poll(at, this.shown, place.pos);
    if (button) {
      this.pauseWays.drop();
      if (button === 'known') { controls.words.pauseBy = 'escape'; controls.words.noPause = false; controls.learn(); }
      this.log.note(button === 'known' ? "controls: the page's own menu button is the pause" : "controls: nothing came of the key for a pause, the page's own menu button is pressed");
    }
    const held = this.heldPage.poll(at, place.pos, this.ui.menu);
    if (held === 'holds') this.pageHeld();
    else if (held) this.letPageGo(this.heldPage.failed ? 'it goes on without frames' : 'it shows a menu');
    if (!this.heldPage.on && this.pauseWays.poll(at, this.shown, place.pos, () => this.waysToPause)) this.usePauseWay();
    this.help?.poll(pads, { pos: place.pos, dir: place.dir, ...anglesOfRay(place.dir) }, this.playing, !!this.mouseAim && !!lock.element, !!this.stickLook || (!!this.controls?.drag.works || (!!this.controls?.words.dragLooks && !this.controls.drag.deaf)), at);
    const { channel, person, flies, rolls } = controls, looks = !!controls.mouse, stick = pads.left, free = !gate.all && !gate.hides('left', 'stick');
    const [x, y] = free ? [stick?.axes[2] ?? 0, stick?.axes[3] ?? 0] : [0, 0];
    const changed = controls.poll({
      now: this.win.performance.now(), locked: !!lock.element, ownLock: lock.ownWay, wanted: lock.wanted, cares: lock.cares, touch: this.touch.there, lent: lock.lent || lock.kept, used: this.usedCar, padReads: this.gamepad.takeReads(), padSticks: this.gamepad.takeSticks(), slants: !!this.active?.slant?.has(this.active.camera), menu: this.ui.menu && !lock.element,
      ...place, yaw: anglesOfRay(place.dir).yaw, walks: Math.hypot(x, y) > 0.3, forward: y < -0.6, side: x, ahead: -y,
      fires: !gate.all && !gate.hides('right', 0) && !!pads.right?.buttons[0]?.pressed,
      drives: !gate.all && [pads.left, pads.right].some((p) => p?.buttons[0]?.pressed),
    });
    if (controls.nudge) lock.move(controls.nudge, 0);
    const goes = this.walk.goes({ x: place.pos[0], z: place.pos[2] }, { x: place.dir[0], z: place.dir[2] }, -y, at);
    if (stick?.buttons[5]?.pressed && !gate.all) this.walks = 'asks';
    else if (goes && !lock.element && lock.had && this.ui.menu && this.walks !== 'asks') this.walks = 'goes';
    const pushed = [pads.left, pads.right].some((p) => p?.buttons.some((b, i) => i > 1 && b.pressed)); // not the triggers and grips
    if (pushed) this.paddedAt = -Infinity;
    else if (!gate.all && [pads.left, pads.right].some((p) => p && (p.buttons[0]?.pressed || Math.hypot(p.axes[2] ?? 0, p.axes[3] ?? 0) > 0.3))) this.paddedAt = at;
    if (this.mouseAim || this.stickLook) Object.assign((this.mouseAim ?? this.stickLook)!.options, { turn: controls.turn, keepsBack: !!(controls.keys['right-stick-up'] || controls.keys['right-stick-down']) });
    if (pads.left?.buttons[0]?.pressed || pads.right?.buttons[0]?.pressed) this.ui.aim.shotAt = at;
    if (controls.lends) lock.lend(this.ui.gameCanvas?.() ?? null);
    else if ((lock.lent || lock.kept) && controls.deaf) lock.letGo();
    if (!changed) return;
    this.help?.changed();
    this.gamepad.silent = controls.channel === 'mouse' || controls.channel === 'keys';
    this.gamepad.aimed = controls.channel === 'gamepad' && !!controls.mouse;
    this.keys.use(controls.keys);
    if (controls.wheel && this.keys.smooth === 'none') this.log.note('controls: the left stick is a wheel');
    this.keys.smooth = controls.smooth;
    this.ui.hole = controls.channel === 'mouse' && !controls.flies ? AIM_HOLE : 0;
    this.ui.setControls({ keys: controls.keys, ring: () => this.help?.ringed ?? [], mouse: controls.mouse ?? (controls.cursor.steers || controls.drag.works ? { turn: controls.turn } : undefined), drags: controls.drag.works, ...(controls.channel === 'gamepad' && { padDoes: (act) => this.help?.names.doer(act, controls.words), padFor: (code) => this.help?.names.buttonOf(code) ?? null, padNames: { ...CAREFUL_NAMES, ...pedalNames(this.help?.names.pedals(controls.words) ?? {}) } }) });
    if (controls.rolls && !rolls) this.goAlong();
    if (channel === controls.channel && person === controls.person && flies === controls.flies && looks === !!controls.mouse) return;
    const { mouseAim: aim } = this;
    this.useMouse();
    // It was taken for the first person at first: the hand has turned the page's view, and nothing would bring it up again.
    if (aim && this.stickLook && aim.heading !== null && lock.element) this.stickLook.back({ yaw: aim.heading, pitch: aim.level ?? 0 }, at);
    if (this.rig && !this.stickLook?.goesBack) this.rig.heading = null;
    if (this.eyeFrames) { this.eyeFrames.aiming = null; this.eyeFrames.poses = controls.channel === 'mouse' || controls.mouse ? 'none' : 'matrices'; }
    this.log.note(`controls: ${controls.channel}${controls.channel === 'mouse' ? ', ' + controls.person + ' person' : ''}, ${controls.why}${controls.deaf ? '; it takes no notice of the mouse now' : ''}`);
  }

  /** The game is on, no menu and nothing of ours is in front of it. */
  private get playing(): boolean { return !!this.controls?.channel && !this.gamepad.gate.all && (!!this.lock?.element || !this.ui.menu); }
  /** The way from the page's camera to what the right hand points at. Where the player sees the world from elsewhere than the page, the hand's own way leads past it. */
  private pointedFrom(camera: NonNullable<View['camera']>, ray: Ray): Vec {
    const m = this.rig!.pointing(ray, camera.matrixWorld.clone()).elements, dir: Vec = [-m[8]!, -m[9]!, -m[10]!], at = camera.matrixWorld.elements;
    const { x, y, z } = camera.position.clone().set(...ray.origin).multiplyScalar(this.rig!.meter).applyMatrix4(this.rig!.world);
    const flat = this.active?.slant?.wayTo(camera, [x, y, z], dir);
    if (flat) return flat;
    const { round } = this.rig!, way = this.above?.wayTo(round.inner([x, y, z]), round.inward(dir), round.inner([at[12]!, at[13]!, at[14]!]));
    const up = way ? null : this.below?.wayTo([x, y, z], dir);
    return way ? round.outward(way) : up ?? dir;
  }
  /** Pages that go where the cursor is: the right controller moves it, and the right stick adds to that, while the game has the controllers. */
  private pollCursor(v: View, { pos, dir }: { pos: Vec; dir: Vec }, pads: ReturnType<typeof readHands>): void {
    const { controls, cursor: sender, gamepad: { gate } } = this, pad = pads.right;
    if (!controls || !sender) return;
    if (!controls.hasCursor || gate.all) { this.endDrag(); return this.leaveCursor(); }
    if (this.pointer.clicks !== this.clicked) {
      // The mouse of the page is on that button now. It may have been the one that begins the game: whatever the title made of the cursor says nothing about it.
      this.clicked = this.pointer.clicks;
      if (controls.cursor.steers) controls.cursor.moved(); else this.leaveCursor();
    }
    if (this.laser && this.pointer.mode === 'hud') { this.ui.pointed = false; return this.endDrag(); } // on a button of the page, not on its game
    if (controls.strolls && v.camera && this.rig && this.aimRay) {
      const dir = this.pick.steady(this.aimRay.dir, this.settings.steadyAim, this.win.performance.now());
      const held = this.keys.holds('Button0'), news = !held && this.pick.aim(this.rig.pointing({ dir }, v.camera.matrixWorld.clone())); // a hand shakes as it pulls the trigger: until the button is up it points where it did
      if (this.pick.works) {
        this.endDrag();
        this.ui.pointed = true;
        if (this.pick.known) this.pick.again(hookMath(v.camera), v.camera);
        if (news) this.pick.during(v.camera, true, () => sender.move(this.middleOf(v), 0, this.win.performance.now(), null));
        if (this.pick.look(v.renderer.domElement, this.win.performance.now())) pulse(pad, 0.15);
        return;
      }
    } else this.pick.stop();
    if (controls.points && v.camera && this.rig && this.aimRay) {
      const now = this.win.performance.now(), { cursor } = controls, way = this.pointedFrom(v.camera, this.aimRay);
      if (!this.cursorArea || now > this.cursorArea.until) this.cursorArea = { area: this.areaOf(v), until: now + 1000 };
      this.endDrag();
      const { area } = this.cursorArea, view = v.camera.matrixWorld.clone().invert().elements, lens = v.camera.projectionMatrix.elements, amount = this.settings.steadyAim;
      const at = cursor.put(controls.draws ? this.stroke.poll(this.cursorRay, way, view, lens, area, amount, now, cursor.point, this.keys.holds('Button0')) : this.cursorRay.poll(way, view, lens, area, amount, now));
      this.ui.pointed = !!cursor.point && sender.seen;
      if (at) sender.move(at, +this.keys.holds('Button0') + 2 * +this.keys.holds('Button2'), now, cursor.asks ? () => cursor.read() : null);
      return;
    }
    if (this.pollDrag(v, dir, pads, pos)) return;
    const now = this.win.performance.now(), { cursor } = controls, known = cursor.steers;
    if (!this.cursorArea || now > this.cursorArea.until) this.cursorArea = { area: this.areaOf(v), until: now + 1000 };
    const free = !controls.stickTaken && !gate.hides('right', 'stick') && !pad?.buttons[3]?.pressed, left = pads.left?.axes;
    const drags = this.keys.holds('Button0');
    if (drags !== this.gripped && controls.keys['left-trigger'] === 'Button0') { cursor.drag(drags); if (drags) this.cursorHand.center(); }
    this.gripped = drags;
    const ray = cursor.deaf || cursor.leans ? null : this.aimRay, hand = this.cursorHand.poll(ray && anglesOfRay(ray.dir), this.settings.steadyAim, now, this.rig?.centerYaw);
    const at = cursor.poll(
      { x: Math.max(-1, Math.min(1, hand.x + (free ? pad?.axes[2] ?? 0 : 0))), y: Math.max(-1, Math.min(1, hand.y + (free ? pad?.axes[3] ?? 0 : 0))) }, this.cursorArea.area, anglesOfRay(dir),
      Math.hypot(left?.[2] ?? 0, left?.[3] ?? 0) < 0.3, now, this.keys.holds('Button0') || this.keys.holds('Button2'),
    );
    this.ui.pointed = !!cursor.point && !cursor.leans && sender.seen;
    if (at) sender.move(at, +drags + 2 * +this.keys.holds('Button2'), now, cursor.asks ? () => cursor.read() : null);
    if (cursor.steers && !known) this.log.note('controls: the page goes where the cursor is: the right controller moves it');
  }

  /** Pages that turn while the mouse drags the picture: the right stick does. True: it does so now, and the cursor stays out of it. */
  private pollDrag(v: View, dir: Vec, pads: ReturnType<typeof readHands>, pos: Vec): boolean {
    const { controls, dragger, gamepad: { gate }, keys } = this, pad = pads.right, left = pads.left?.axes;
    if (!controls || !dragger) return false;
    const { drag, cursor, words } = controls, known = drag.works, clicks = /^(?:fire|aim|melee|missile)$/;
    // The camera behind a car goes where the car goes; the one of a rocket stays where the mouse has left it.
    const may = Math.abs(pad?.axes[2] ?? 0) > 0.2 && !cursor.steers && (!controls.wheel || !!words.engine) && controls.mayDrag && !controls.turnTaken && !gate.hides('right', 'stick') && !pad?.buttons[3]?.pressed && !keys.holds('Button0') && !keys.holds('Button2')
      && (known || words.dragLooks || (cursor.still && !clicks.test(words.actOf('Button0') ?? '') && !clicks.test(words.actOf('Button2') ?? '')));
    // Who flies goes on all the while; to go straight on turns nothing.
    const alone = Math.hypot(left?.[2] ?? 0, controls.flies && words.dragLooks ? 0 : left?.[3] ?? 0) < 0.3;
    const move = drag.poll(pad?.axes[2] ?? 0, anglesOfRay(dir).yaw, may, alone, controls.glide, this.win.performance.now(), pos.map((x) => x / (this.rig?.meter ?? 1)) as [number, number, number]);
    if (move) dragger.send(move, () => this.dragged(v));
    if (drag.works && !known) { this.log.note('controls: the page turns when the picture is dragged: the right stick does that'); controls.tell(); }
    return drag.holds;
  }

  private endDrag(): void { const up = this.controls?.drag.stop(); if (up) this.dragger?.send(up, () => null); }

  /** The picture of the game, or what the page has laid over it to be touched. */
  private dragged(v: View): { el: Element; x: number; y: number } | null {
    const { x, y, w, h } = this.areaOf(v), at = { x: x + w / 2, y: y + h * 0.4 }, canvas = v.renderer.domElement as Element;
    const top = this.win.document.elementsFromPoint(at.x, at.y).find((e) => !isOwn(e));
    const box = top?.getBoundingClientRect(), sheet = !!box && box.width > w / 2 && box.height > h / 2 && !top!.contains(canvas);
    return { el: sheet ? top! : canvas, ...at };
  }

  private clicked = 0;
  /** The player holds the button of the mouse to drag with the hand. */
  private gripped = false;
  private leaveCursor(): void { this.pick.stop(); this.ui.pointed = false; if (this.gripped) { this.gripped = false; this.controls?.cursor.drag(false); } if (this.cursorArea) { this.cursorArea = null; this.controls?.cursor.begin(); this.cursorHand.begin(); this.cursorRay.begin(); } }

  private hadMiddle = false;
  /** Where nothing can walk the sticks take the player himself about. */
  private pollStroll(camera: PerspectiveCamera, pads: ReturnType<typeof readHands>): void {
    const { controls, rig, gamepad: { gate } } = this;
    if (!controls || !rig) return;
    controls.canStroll = true;
    if (!controls.strolls) rig.glideBack(); // the page can do it itself after all
    if (!controls.strolls || !this.playing) return this.stroll.stop();
    const at = (hand: Hand) => { const pad = pads[hand]; return gate.hides(hand, 'stick') || pad?.buttons[3]?.pressed ? { x: 0, y: 0 } : { x: pad?.axes[2] ?? 0, y: pad?.axes[3] ?? 0 }; };
    const pos = camera.position.clone(), look = camera.quaternion.clone();
    rig.headInWorld(pos, look);
    const middle = this.above?.middle ?? null, to = middle && ([middle[0] - pos.x, middle[1] - pos.y, middle[2] - pos.z].map((v) => v / rig.meter) as [number, number, number]);
    const reach = (this.above?.far ?? 0) / rig.meter;
    // He was carried away before it was known what the page shows, on a flight of its camera for one: he stands before it now.
    if (to && !this.hadMiddle && Math.hypot(...to) > Math.max(reach * 1.1, 10)) { rig.glideBack(); this.hadMiddle = true; return; }
    this.hadMiddle = !!to;
    if (this.help) this.help.board = !!middle;
    const e = pos.set(0, 0, -1).applyQuaternion(look), way = this.stroll.poll(at('left'), at('right'), Math.atan2(-e.x, -e.z), Math.asin(Math.max(-1, Math.min(1, e.y))), this.win.performance.now(), to, reach);
    if (way) rig.go(controls.goes ? way.move : [0, 0, 0], way.turn, way.round ? middle : null); // the first time it is waited for whether the page does it
  }

  private middleOf(v: View): { x: number; y: number } { const { x, y, w, h } = this.areaOf(v); return { x: x + w / 2, y: y + h / 2 }; }

  /** A world that the page shows beside its menu is beside it in the headset, too. */
  private turnToMenu(v: View, now: number): void {
    const { rig, settings, menuAside } = this;
    if (!rig || now < this.asideLook) return;
    this.asideLook = now + 200;
    const box = this.ui.menu && settings.menuScreen && v.camera ? v.renderer.domElement.getBoundingClientRect?.() : null;
    if (menuAside.poll(box ? asideOf(box, this.win.innerWidth, v.camera!.projectionMatrix.elements, { width: settings.menuWidth, distance: settings.menuDistance }) : 0, now)) {
      this.log.note(menuAside.now ? `the world is beside the menu, as on the page: ${Math.round((menuAside.now * 180) / Math.PI)}°` : 'the world is straight ahead again');
    }
    rig.aside = menuAside.now;
    this.canvasAside = menuAside.now && box ? (((box.left + box.width / 2) / this.win.innerWidth - 0.5) * settings.menuWidth) / settings.menuDistance : menuAside.now && this.canvasAside;
  }

  /** What of the window the game is drawn on. */
  private areaOf(v: View): Area {
    const { innerWidth: w, innerHeight: h } = this.win, r = v.renderer.domElement.getBoundingClientRect?.();
    const [x, y] = [Math.max(0, r?.left ?? 0), Math.max(0, r?.top ?? 0)], right = Math.min(w, r?.right ?? w), bottom = Math.min(h, r?.bottom ?? h);
    return right - x > 100 && bottom - y > 100 ? { x, y, w: right - x, h: bottom - y } : { x: 0, y: 0, w, h };
  }

  private get shown(): Shown { return { menu: this.ui.menu, texts: this.ui.pageTexts, looks: this.ui.looks, caught: !!this.lock?.element }; }

  private get pauseCodeWay(): Way { return this.controls?.words.pauseKey ? 'key' : 'escape'; }
  private get waysToPause(): Way[] {
    const { channel, words } = this.controls!;
    return [...(channel === 'gamepad' && this.gamepad.start.looks !== 'never' && !this.help!.names.startIsOther(words) ? ['start' as const] : []), 'escape', ...(words.pauseCode ? ['key' as const] : [])];
  }
  private usePauseWay(): void {
    const { way, sure, none } = this.pauseWays, { words } = this.controls!, news = words.noPause !== none;
    if (way && way !== 'start') words.pauseBy = way;
    words.noPause = none;
    if (news || way !== 'start') this.controls!.learn();
    if (news) this.log.note(none ? 'controls: nothing pauses this page, the hint for Y is taken away' : 'controls: the page has a pause after all');
    if (news && none) this.holdPage(true); // it was asked for just now
    if (!way) return;
    this.log.note(`controls: ${sure ? 'the pause is' : 'no menu, and the game goes on; the next Y tries'} ${way === 'key' ? words.pauseCode : way}`);
  }

  /** Y on a page that has no pause: it stands still until the next Y. True: that was it. Otherwise the page gets its own press first, whether it is held then or not. */
  private holdPage(atOnce = false): boolean {
    const { heldPage, controls } = this;
    if (heldPage.on) { this.pauseWays.drop(); this.letPageGo('Y'); return true; }
    if (!controls?.words.noPause || heldPage.failed || this.online?.with || !this.playing) return false;
    controls.words.held = true;
    heldPage.hold(this.win.performance.now(), atOnce);
    if (atOnce) this.pageHeld();
    return false;
  }
  private pageHeld(): void {
    this.ui.say(PAUSED, Infinity);
    this.log.note('controls: the page has no pause, it is held until the next Y');
  }
  private letPageGo(why: string): void {
    this.heldPage.go();
    if (this.heldPage.failed) this.controls!.words.held = false;
    this.ui.say('', 0);
    this.log.note('controls: the page is no longer held: ' + why);
  }

  /** The page is played with a gamepad, but its pause is on the keyboard. */
  private pressPause(): void {
    this.resumeButton?.sent(this.win.performance.now(), this.shown);
    this.pauseWays.pressed(this.win.performance.now(), this.pauseCodeWay, this.shown);
    this.log.note('controls: the page does not know the pause of a gamepad: a key is pressed');
    this.keys.tap(this.controls!.words.pauseKey ?? 'Pause');
  }

  /**
   * What flies here turns over in every way, and a level horizon would tear the player away from it. Once for a page: then the player's own choice counts.
   * Not `sure`, it goes along for now, and is kept for the page only when the same is seen again a while later.
   */
  private goAlong(sure = true): void {
    const now = this.win.performance.now(), { along } = this;
    if (this.savedControls.over || (along ? !sure && now - along < AGAIN_MS : !this.settings.levelHorizon)) return;
    if (!sure && !along) {
      this.along = now;
      this.settings.levelHorizon = false;
      this.settingsChanged(['levelHorizon']);
      this.log.note('controls: it seems to fly steeply up or round a planet, the horizon goes along for now');
      return;
    }
    this.along = 0;
    this.change({ levelHorizon: false });
    try { safeLocalStorage()?.setItem(CONTROLS_KEY, JSON.stringify({ ...this.savedControls, over: true })); } catch { /* no room */ }
    this.log.note('controls: it flies over, steeply up or round a planet, the horizon goes along');
  }

  /** The horizon goes along from the first moment, or the view would turn over. It is kept, and said, only when that was no jolt. */
  private goOver(what: ReturnType<LoopWatch['poll']>): void {
    if (!what || this.savedControls.over) return;
    if (!this.along) this.settings.levelHorizon = what !== 'over';
    if (what === 'loop') this.goAlong();
  }

  /** The page says somewhere what its keys do, often on a screen that is not shown now. */
  private readWords(): void {
    const { controls } = this, { body } = this.win.document;
    if (!controls || !body) return;
    // Asked only where the hint for Y depends on it.
    if (controls.strolls && !controls.words.pauses && this.menuButton!.there) { controls.words.menuButton = true; this.help!.changed(); }
    try { if (controls.hear(this.ui.menu, () => [controls.words.read(body), this.help!.read(body)].some(Boolean))) { this.log.note('controls: keys of the page: ' + controls.words); } } catch (e) { this.log.error('keys of the page', e); }
  }

  /** Since when the horizon goes along without being kept for the page, or 0. */
  private along = 0;
  private readonly loops = new LoopWatch();
  private readonly rise = new SteepRise();
  private readonly thrown = new ThrownOver();
  private readonly globe = new GlobeWatch();
  private readonly planet = new PlanetWatch();
  private readonly swing = new SwingWatch();
  /** The page's camera goes round a ship that the page keeps in its place, and looks up at it: the player goes up and down with it. */
  private watchSwing(v: View, place: Place, now: number): void {
    const { controls, swing } = this, rig = this.rig!, scene = v.selector.main;
    if (scene !== this.swingIn) { this.swingIn = scene; swing.forget(); }
    if (!(this.settings.levelHorizon || this.along) || !controls?.channel || controls.mouse || this.help?.climbs || rig.round.on) swing.forget();
    else swing.poll(place, now, rig.meter, this.ui.menu);
    if (swing.on && this.along) { // it was that ship, and no flight
      this.along = 0;
      this.settings.levelHorizon = true;
      this.settingsChanged(['levelHorizon']);
    }
    const over = swing.on ? this.loops.poll(place.dir, place.roll, now) : null;
    if (over) rig.ship = over === 'jolt' ? 'tilts' : 'along';
    else if (rig.ship === 'along' && !this.loops.open && Math.abs(place.roll) < UPRIGHT) rig.ship = 'tilts'; // all the way round, and he need not lean any more
    if ((rig.ship !== 'level') === swing.on) return;
    rig.ship = swing.on ? 'tilts' : 'level';
    this.log.note(swing.on ? 'the page looks up at a ship that stays in its place: the player looks up and down with it' : 'the ship is gone: the player looks level again');
  }
  /** The page throws the player up and turns the view over on the way, to land on what was his sky. Level, he would not notice before he lands, and then all of the world would turn in one frame. */
  private watchThrown(place: Place, now: number): void {
    const { controls, thrown } = this, rig = this.rig!, was = rig.over;
    if (!this.settings.levelHorizon || this.swing.on || rig.round.on || controls?.mouse || controls?.flies || controls?.rolls) thrown.forget();
    else thrown.poll(place, now, rig.meter);
    rig.over = thrown.on;
    if (rig.over && !was) this.log.note('the page throws the player up and turns the view over: the horizon goes along until it is upright again');
  }
  private swingIn: object | null = null;
  private ground: GpuGround | null = null;
  /** The world that the planet is in. */
  private planetIn: object | null = null;
  /** Is it a small planet that the page shows from above? What flies round one is another thing: there the horizon goes along. */
  private watchPlanet(v: View, seen: Place, now: number): void {
    const { controls, planet } = this, { round } = this.rig!, scene = v.selector.main;
    if (scene !== this.planetIn) { this.planetIn = scene; planet.forget(); round.forget(); }
    if (!this.settings.levelHorizon || this.ui.menu || !controls?.channel || controls.mouse || controls.flies || controls.rolls) { planet.forget(); if (controls?.flies || controls?.rolls) round.end(); return; }
    this.watchGround(v, now);
    const middle = planet.poll(seen, now, SMALLEST * this.rig!.meter);
    if (!middle) return;
    if (!round.on) this.log.note('the page shows a small planet from above: the ground under the player is down');
    round.begin(middle);
  }
  /** On a planet that only the card knows the hills of, it is asked how far away they are. */
  private watchGround(v: View, now: number): void {
    const { above, frameSteps } = this, wanted = !!v.gpu && takesGpu(v.gpu) && !!frameSteps && !!above?.blind && this.rig!.round.on;
    if (!wanted) { if (this.ground) this.ground.wanted = false; return; }
    const ground = this.ground ??= new GpuGround(v.gpu!.backend.device as unknown as GPUDevice), backend = v.gpu!.backend as unknown as { get(texture: object): { texture?: GPUTexture } };
    ground.wanted = true;
    frameSteps.onWorld = (target, camera) => { const depth = target?.depthTexture; if (depth && ground.wanted) try { ground.look(backend.get(depth).texture, camera, this.win.performance.now()); } catch (e) { ground.wanted = false; frameSteps.onWorld = null; this.log.error('how far away the ground is', e); } };
    if (!above.found && ground.seen.length && above.sure && now - this.groundAt > 1000) { this.groundAt = now; above.again(); }
  }
  private groundAt = 0;
  /** Many pages list their keys only beside the button that starts the game, and take the list away with it: it is read before that press does anything. */
  private readBeforeStart(): void {
    const now = this.win.performance.now();
    if (this.presenting || now - this.wordsAt < 1000 || this.win.document.getElementsByTagName('*').length > MANY_ELEMENTS) return;
    this.wordsAt = now;
    this.readWords();
  }

  private get savedControls(): { over?: boolean } { return readJson(safeLocalStorage(), CONTROLS_KEY) ?? {}; }
  private saveControls(): void {
    const { controls } = this;
    if (!controls || (controls.channel !== 'mouse' && controls.person === 'first' && !controls.rolls)) return;
    try { safeLocalStorage()?.setItem(CONTROLS_KEY, JSON.stringify({ person: controls.person, turn: +controls.turn.toFixed(6), over: controls.rolls || !!this.savedControls.over })); } catch { /* no room */ }
  }

  /** The page's world, and what else it draws with that camera: a plane or a car in a scene of its own goes with it, or it would jerk against the camera. */
  private worlds(main: Scene, camera: PerspectiveCamera): Scene[] {
    return [...new Set([main, ...(this.eyeFrames?.last?.scenesWith(camera) ?? [])])];
  }

  /** The page has left out this frame, and its last picture is drawn again for both eyes: its world goes on meanwhile, or it would stand still in every sixth frame. */
  private goesOn(v: View, camera: PerspectiveCamera): Moved | null {
    const scene = v.selector.main;
    if (!this.eyeFrames?.leftOut || !scene || camera !== v.camera || this.evenBack) return null;
    const scenes = this.worlds(scene, camera), moved = this.skippedFrame.ahead(scenes, camera, this.frameTime), at = moved?.at(-1);
    if (!moved || at?.o !== camera) return null; // without the camera all the rest would jerk against it
    this.evenBack = holdMoved(scenes, moved.slice(0, -1));
    this.wentOn = moved;
    this.stats.movedOn++;
    return at;
  }

  private readonly screenCopy = new ScreenCopy();
  private useEyeFrames(v: View, p: Profile): void {
    this.maps?.dispose(); // the last to change the renderer is the first to give it back
    const before = this.eyeFrames, bend = before?.bend;
    before?.dispose();
    this.eyeFrames = new EyeFrames(this.win, v.renderer, v.camera!, this.rig!, this.settings, p.marks ?? [], p.drawsEvery, p.redraws, p.eyeLens, p.eyeTurn, p.eyeDensity, before);
    this.eyeFrames.whole = v.copied && !v.buffered;
    this.eyeFrames.onward = (camera, follow) => {
      withCameraAt(camera, this.evenSteps.see(camera, this.frameTime) ?? this.goesOn(v, camera), follow); // one of the two: both would leave things where only the headset has them
    };
    if (v.selector.main) this.eyeFrames.watchViews(v.selector.main);
    this.eyeFrames.last = new LastPicture(v.renderer, v.camera!, () => v.depth > 0);
    this.eyeFrames.last.pagePlace = () => this.eyeFrames?.pagePlace ?? null;
    this.eyeFrames.last.screen = () => this.eyeFrames?.target ?? null;
    this.eyeFrames.last.worlds = this.eyeFrames.worlds;
    // A page that runs again for the other eye has moved on: a flash that it shows for one frame is out by then. But only such a page puts its marks where each eye needs them.
    this.eyeFrames.once = p.eyeOnce ?? !(p.eyeClock || p.marks?.length);
    this.eyeFrames.holding = !!p.handCamera;
    this.eyeFrames.detail = this.detail = this.newDetail(); // what is known is about another way to draw
    if (this.picksPicture && this.finish) this.eyeFrames.finish = new FinishPass(v.renderer, this.finish);
    if (this.controls) this.eyeFrames.poses = this.controls.channel === 'mouse' || this.controls.mouse ? 'none' : 'matrices';
    else if (this.picksPicture) this.eyeFrames.poses = 'matrices'; // a profile about the controls says nothing about when the page places its camera
    if (this.picksPicture) {
      this.farSky?.dispose();
      this.farSky = v.gpu ? null : new FarSky(v.renderer, (what) => { this.log.info(what); });
      this.aimDepth?.dispose();
      this.aimDepth = new AimDepth(v.renderer);
      this.handDepth?.dispose();
      this.handDepth = null;
      const numbers = this.eyeFrames.numbers = new EyeNumbers(v.camera!, true);
      const { eyeFrames } = this;
      numbers.ahead = () => eyeFrames.ahead();
      eyeFrames.last!.old = (value) => numbers.isOld(value);
      eyeFrames.last!.mixed = (value) => numbers.isMixed(value);
      eyeFrames.last!.blurring = (on) => { numbers.blurs = on; };
      if (!v.gpu) eyeFrames.last!.heads = { blur: new HeadBlur(v.renderer, (t) => this.log.note(t)), ways: (i) => numbers.waysOf(i) };
      eyeFrames.last!.live = (value) => numbers.liveOf(value);
      eyeFrames.last!.made = (value) => numbers.drawnOf(value);
      eyeFrames.last!.hangs = (value) => numbers.hasOwn(value);
      eyeFrames.last!.aside = (f) => numbers.aside(f);
      eyeFrames.last!.middle = () => eyeFrames.middle;
      this.eyeFrames.puts = true;
      this.eyeFrames.frames = this.frames;
      this.eyeFrames.keepSize(before);
      this.eyeFrames.bend = new LensCheck(v.renderer, (k) => this.log.note(k ? `picture: the page bends it like a lens, x${k.toFixed(3)}: both eyes get even lenses` : 'picture: the page does not bend it any more'));
      if (bend) this.eyeFrames.bend.like(bend);
      if (v.chain) this.eyeFrames.setSides(v.chain.seen, v.chain.world);
    }
    this.maps = new WorldMaps(v.renderer);
    this.lean?.dispose();
    this.lean = v.gpu ? null : new LeanWorld(new Unseen(v.renderer), this.unseenShadows = new UnseenShadows(v.renderer));
  }

  /**
   * The page shows its world through a pipeline. While it was loading it may have drawn that otherwise, to get its shaders ready, or
   * nothing but what a mirror shows. Returns the layers of the world.
   */
  private seePipeline(v: View, quad: Scene): number {
    const passes = this.scenePasses.of(quad);
    let mask = 0;
    for (const p of passes) if (this.noteCandidate(v, p.scene, p.camera, v.canvasWidth, null, true)) mask |= p.mask;
    if (mask) v.inside = true; else if (!passes.length && v.open !== v.selector.main) v.selector.stays(this.win.performance.now());
    return mask;
  }

  private useEyePipeline(v: View, gpu: GpuRenderer): void {
    this.copies = new CameraCopies(v.camera!);
    fewerWrites(gpu); // before the others that listen to three.js
    this.eyePipeline = new EyePipeline(v.renderer, gpu, v.render, () => v.selector.main, this.copies, () => this.settings.framebufferScale * (this.detail?.told.scale ?? 1), (c) => this.ownLens(c), (k) => this.noteBent(k));
    this.lateThings(gpu);
    if (v.still) { this.eyePipeline.begin(v.still); v.still = null; }
  }

  private noteBent(k: number): void { this.log.note(k ? `picture: the page bends it like a lens${k === 1 ? ' or darkens one side of it' : ''}, x${k.toFixed(3)}: both eyes get even lenses` : 'picture: the page does not bend it any more'); }

  /** What the page lays over its finished picture without three.js. */
  private seeOver(v: View, gpu: GpuRenderer): void {
    if (!gpu.backend.isWebGPUBackend || this.overPicture) return;
    this.overPicture = new OverPicture(this.win, v.renderer, () => gpu.backend.device as unknown as GPUDevice | undefined, () => this.inXrFrame && (this.mainDrawn || !!this.frameSteps?.drawn) && !v.depth && this.active === v);
  }

  private lateThings(gpu: GpuRenderer): void {
    this.late ??= new LateThings(gpu.backend as unknown as LateBuilder, gpu as unknown as LateRenderer, () => this.inXrFrame, () => this.win.performance.now(), () => this.frameStats.frames);
  }

  private useFrameSteps(v: View, gpu: GpuRenderer): void {
    const camera = v.camera!, seen = this.windowed(v) ? v.window : null;
    this.frameSteps = new FrameSteps(this.win, v.renderer, gpu, v.render, camera, () => v.selector.main, (what) => {
      this.recenterIfAsked();
      // Some pages move their camera on in a frame that they skip. What they move with it, a handlebar or a weapon, is still where it was.
      if (what !== 'again' || !this.rig!.stay()) this.followPage(camera);
      if (what === 'world') this.rig!.keep();
      v.renderer.xr.updateCamera(this.rig!.eye);
      return v.renderer.xr.getCamera().cameras;
    }, () => this.settings.framebufferScale, () => this.ownLens(camera), this.lensMiddle, seen && new FlatWorld(seen.scene, seen.camera, camera, () => this.rig!.meter, { size: () => this.pageSize(), hung: () => (seen.camera && !this.canvasCopies?.shownOn ? null : this.ui.hung(this.rig!)) }), (k) => this.noteBent(k));
  }

  /** On its way to the screen, before the page's renderer has drawn it. */
  private seeWindow(v: View, scene: Scene, camera: PerspectiveCamera | OrthographicCamera): void {
    const now = this.win.performance.now();
    if ((camera as PerspectiveCamera).isPerspectiveCamera) {
      if (scene !== v.selector.main) return;
      const known = !!v.window && !v.window.camera && v.window.scene === scene;
      v.window = camera === v.camera && (known || laidOnPage(camera as PerspectiveCamera, this.pageSize())) ? { scene, camera: null, at: now } : null;
      return;
    }
    if (!(camera as OrthographicCamera).isOrthographicCamera || !v.camera || scene.children.length <= 2 || now - v.drawnAt > WINDOW_AGE) return;
    if (v.window?.camera === camera && v.window.scene === scene) { v.window.at = now; return; }
    if (!camera.parent) camera.updateMatrixWorld();
    if (openingOf(camera, v.camera)) v.window = { scene, camera: camera as OrthographicCamera, at: now };
  }

  private pageSize(): { width: number; height: number } { return { width: this.win.innerWidth, height: this.win.innerHeight }; }

  private windowed(v: View): boolean { return !!v.window && !!v.camera && this.win.performance.now() - v.window.at < WINDOW_AGE; }

  /** WebGPU: the page is drawn the simple way because it asked for no more so far. Not when the player wants it so, or the other way has failed. */
  private get simpleSoFar(): boolean { return this.picksPicture && !!this.active?.gpu && !!this.auto && !this.auto.profile && this.settings.fullPicture && !this.autoTrouble; }

  /** A game may open its window, or close it, in the middle of a session: from one of its levels to the next. The next one may also have a camera of its own. */
  private changeWindow(v: View, gpu: GpuRenderer): void {
    if (this.eyePipeline || !this.auto || !v.camera) return;
    const { frameSteps } = this, now = this.windowed(v), was = !!frameSteps?.window;
    if (now === was && !(this.simpleSoFar && v.buffered) && (now ? frameSteps!.window!.scene === v.window!.scene && frameSteps!.window!.camera === v.window!.camera : !frameSteps || frameSteps.camera === v.camera)) return;
    // The page has only stopped for a while: a menu, a level that loads.
    if (!now && this.win.performance.now() - v.drawnAt > WINDOW_AGE) return;
    // The last frame of the window counts for both, the window a moment earlier: for that moment it looked as if the page went on without it.
    if (!now && v.window && v.drawnAt - v.window.at < WINDOW_AGE / 2) return;
    const next = choosePicture({ gpu: true, buffered: v.buffered, inside: v.inside, window: now, page: !v.window?.camera }, this.settings.fullPicture, this.autoTrouble);
    if (now && !next.profile) return;
    this.frameSteps = null;
    if (frameSteps) { this.attempt('frame steps', () => frameSteps.dispose()); this.win.setTimeout(() => frameSteps.leave()); }
    this.attempt('head camera', () => this.headCamera?.dispose());
    this.headCamera = null;
    this.choose(next);
    this.log.info(`picture: ${next.mode}, ${next.why}, seen after it had loaded`);
    if (next.profile?.frameSteps) {
      this.useFrameSteps(v, gpu);
      if (!now) this.followHead(v, v.camera);
      this.detail ??= this.newDetail();
      this.frameSteps!.detail = this.detail;
    }
    this.autoWatch = new AutoWatch();
  }

  private ownLens(camera: PerspectiveCamera): number { return this.headCamera?.ownLens(camera) ?? camera.projectionMatrix.elements[5]!; }

  /** VR has begun while the page was loading, and the way to draw it was chosen from its preparations. Between two frames. */
  private changeToPipeline(v: View, gpu: GpuRenderer): void {
    if (!v.inside || this.eyePipeline || !this.auto || !v.camera) return;
    const next = choosePicture({ gpu: true, buffered: v.buffered, inside: true }, this.settings.fullPicture, this.autoTrouble);
    if (!next.profile) return;
    const { frameSteps } = this;
    this.frameSteps = null;
    if (frameSteps) { this.attempt('frame steps', () => frameSteps.dispose()); this.win.setTimeout(() => frameSteps.leave()); }
    this.choose(next);
    this.log.info(`picture: ${next.mode}, ${next.why}, seen after it had loaded`);
    this.pipelineLayers = 0;
    this.useEyePipeline(v, gpu);
    if (!this.headCamera) this.followHead(v, v.camera);
    this.detail ??= this.newDetail();
    this.autoWatch = new AutoWatch();
  }

  /** Without a profile nobody has said what else the page does: a menu may be drawn otherwise than the game, and with another camera. */
  private adjustPicture(v: View): void {
    if (this.picksPicture && v.gpu) { this.changeToPipeline(v, v.gpu); this.changeWindow(v, v.gpu); }
    if ((this.eyePipeline || this.frameSteps) && this.wasMenu !== this.ui.menu) { this.wasMenu = this.ui.menu; (this.eyePipeline ?? this.frameSteps)!.lensAgain(); }
    if (!this.picksPicture || v.gpu || !this.auto || !v.camera) return;
    if (!this.auto.profile && (v.buffered || v.chain?.apart || v.chain?.layered || v.copied || v.mirrored)) {
      const next = choosePicture({ gpu: false, buffered: v.buffered, inside: v.inside, apart: v.chain?.apart || v.chain?.layered, copied: v.copied, mirrored: v.mirrored }, this.settings.fullPicture, this.autoTrouble);
      if (!next.profile) return;
      this.choose(next);
      this.log.info(`picture: ${next.mode}, ${next.why}`);
    } else if (!this.eyeFrames) return;
    else if (this.eyeFrames.camera === v.camera) {
      if (v.chain) this.eyeFrames.setSides(v.chain.seen, v.chain.world);
      if (this.wasMenu !== this.ui.menu) { this.wasMenu = this.ui.menu; this.eyeFrames.bend?.again(); }
      return;
    }
    this.useEyeFrames(v, this.profile!);
  }

  /** The full picture does not work here: the simple one from now on. */
  private watchPicture(failed: boolean): void {
    if (!this.picksPicture || !this.auto?.profile || this.autoTrouble) return;
    // A page that waits for its start may draw only things on the side, like a map: that says nothing about its picture.
    const { main, aux, post } = this.stats, drawn = main + post + (this.eyeFrames ? 0 : aux);
    const trouble = this.autoWatch.frame(drawn !== this.drawnBefore, this.mainDrawn, failed, this.win.performance.now()); // a page may run and draw nothing: it is loading, or waits in a menu
    this.drawnBefore = drawn;
    if (!trouble) return;
    this.autoTrouble = trouble;
    this.log.info('back to the simple picture: ' + trouble);
    this.win.setTimeout(() => this.restart());
  }

  private giveUp(): void {
    const now = this.win.performance.now(), since = this.failing ??= now;
    if (this.restarting || now - since < CANT_DRAW_MS) return;
    this.failing = Infinity;
    this.setTrouble(CANT_DRAW);
    this.exit('no picture');
  }

  /** The same for a page that draws with WebGPU itself. */
  private async connectDirect(page: GpuPage, session: XRSession, entry: Entry): Promise<void> {
    const { limits } = this;
    const space = await entry.wait(session.requestReferenceSpace('local'), limits.connect, `no answer in ${limits.connect / 1000} s`);
    this.frameStats = new FrameStats();
    this.idleFrames = 0;
    const vr = this.directVr = page.enter(session, space, this.settings, this.profile?.followPitch);
    const { width, height, layerName } = vr.eyes;
    this.controls?.begin();
    this.help?.readScripts();
    this.useMouse();
    this.xrInfo = { width, height, scale: 1, layer: layerName, frameRate: session.frameRate ?? null };
    const loop: XRFrameRequestCallback = (time, frame) => {
      if (this.directVr !== vr) return;
      session.requestAnimationFrame(loop);
      this.onDirectFrame(vr, time, frame);
    };
    session.requestAnimationFrame(loop);
    this.log.info('step 3/4: connected, WebGPU ' + layerName + ' ' + width + 'x' + height);
  }

  /**
   * three.js asks for this only if the context was made without it. A context that was lost and restored still says it was made
   * with it, but is no longer ready for a headset.
   */
  private async adapt(v: View): Promise<void> {
    v.adapting = true;
    try { await v.renderer.getContext().makeXRCompatible?.(); } catch (e) { this.log.error('getting the graphics card ready for the headset', e); }
    v.adapting = false;
  }

  /** From here on the headset drives the page's frames. */
  private play(session: XRSession): void {
    this.frames.redirect = true;
    this.recenterPending = true;
    this.firstPose = new FirstPose();
    this.attempt('touch screen', () => this.touch.begin());
    this.lock?.start(this.profile?.mouse?.takes);
    this.watchdog(session);
    this.applyFrameRate();
    this.ui.start();
  }

  /** The page has thrown this renderer away. */
  private drop(v: View): void {
    if (this.active === v) {
      if (this.session) void this.changeRenderer(v);
      else this.entering?.cancel('the page has closed its 3D view');
    }
    this.views = this.views.filter((o) => o !== v);
    v.selector = new SceneSelector(); // nothing of ours keeps the old world in memory
    v.cameras.reset();
    v.camera = v.warmedUp = this.pageQuad = null;
  }

  /**
   * A title may have a renderer and a canvas of its own, and the game brings others: the page hides the title and leaves it alone, but never closes it.
   * The world is then where the page draws now, `v`. A game that only stands still keeps its canvas in the window, and stays.
   */
  private seeNext(v: View): void {
    const { active } = this, now = v.usedAt;
    if (!active || this.changing || this.exitReason) return;
    if (now - active.usedAt < LEFT_MS || !v.selector.main || !v.camera || now - v.drawnAt > RECENT || isLost(v)) return;
    if (inWindow(active) || inWindow(v) < (this.win.innerWidth * this.win.innerHeight) / 2) return;
    this.win.setTimeout(() => { // the page is in the middle of a frame
      if (this.active !== active || this.changing || this.exitReason) return;
      if (takesGpu(v.gpu) !== takesGpu(active.gpu)) this.leaveFor(v); else void this.changeRenderer(active, 'the page has gone on in another 3D view');
    });
  }

  /** A session takes pictures either of WebGL or of WebGPU, for as long as it lasts, and the browser opens another one only on a press of the player. */
  private leaveFor(next: View): void {
    const { session, active } = this, problem = this.gpuTrouble(next);
    if (!session) return;
    if (active) active.leftAt = active.usedAt;
    session.addEventListener('end', () => { this.win.setTimeout(() => { // after everything else has heard of it
      if (this.session || this.entering) return;
      if (problem) this.refuse(problem); else { this.asked = false; this.back.again(OTHER_KIND); } // not a try yet: the panel says what to do
      this.panel.show();
      this.panel.refresh();
    }); }, { once: true });
    this.exit(`the page goes on with ${takesGpu(next.gpu) ? 'WebGPU' : 'WebGL'}, this session can't show that`);
  }

  /** The game starts again: its renderers would keep the old world on the graphics card. */
  private discardViews(): void {
    for (const v of [...this.views]) if (!v.gpu) { v.renderer.forceContextLoss(); v.renderer.domElement.remove(); }
  }

  /** Games do that between a menu and a race. The session stays, and goes on with the page's next renderer. */
  private async changeRenderer(v: View, why = 'the page has closed its 3D view'): Promise<void> {
    const { session, limits } = this;
    if (!session || this.exitReason) return;
    this.log.info(why + ': VR waits for the next one');
    this.changing?.cancel('the page has closed the next one, too');
    this.disconnect(v);
    const entry = this.changing = new Entry(this.win);
    let room: Awaited<ReturnType<typeof WaitingRoom.open>> | null = null;
    try {
      const poll = () => { const hands = readHands(session.inputSources), now = this.win.performance.now(); for (const h of this.holds) h.poll(hands, now); };
      room = await entry.wait(WaitingRoom.open(this.win, session, poll), limits.connect, 'no answer', (late) => late.close()).catch((e) => {
        if (entry.cancelled) throw e;
        this.log.error('no waiting room', e);
        return null;
      });
      const next = await entry.wait(this.nextView(entry, v), limits.renderer, `nothing new in ${limits.renderer / 1000} s`);
      this.ownLimit.forget();
      await this.connect(next, session, entry);
      if (this.session !== session) return;
      this.play(session);
      this.log.info('VR goes on in the new 3D view');
    } catch (e) {
      if (entry.cancelled) return;
      if (e instanceof OtherKind) return this.leaveFor(e.view);
      this.log.error('the next 3D view', e);
      this.exit('the page has closed its 3D view');
    } finally {
      if (this.changing === entry) this.changing = null;
      room?.close();
      this.panel.refresh();
    }
  }

  /**
   * A renderer that shows its world and has its shaders ready. A page may draw only when something changes, and a race that waits for the gas
   * changes nothing: its picture is as good as a new one. What is older than the last picture of the `left` view belongs to the old world, and that view
   * itself is a next one only when the page draws with it again.
   */
  private nextView(entry: Entry, left: View | null = null): Promise<View> {
    const since = left?.drawnAt ?? 0, used = left?.usedAt ?? 0, webgpu = !!(this.lent?.session ?? this.session)?.enabledFeatures?.includes('webgpu');
    return new Promise((resolve, reject) => {
      const look = () => {
        if (this.changing !== entry) return;
        const v = this.pickView(false, left && left.usedAt <= used ? left : null);
        const now = this.win.performance.now();
        const other = !!v && takesGpu(v.gpu) !== webgpu;
        if (other && this.lent) return reject(new Error('one of the two pages draws with WebGPU, the other does not'));
        const shows = !!v && (now - v.drawnAt < RECENT || v.drawnAt > since && now - v.drawnAt > QUIET);
        if (shows && other) return reject(new OtherKind(v));
        if (shows && v?.gpu && now - v.foundAt > WARM_AFTER) return resolve(v); // its shaders are compiled while it draws
        if (shows && v && !v.gpu) {
          if (v.warm && v.warmedUp === v.selector.main) return resolve(v);
          if (now - v.foundAt > WARM_AFTER) void this.warmUp(v); // the page made it while VR was still in the old one
        }
        this.win.setTimeout(look, 200);
      };
      look();
    });
  }

  private followHead(v: View, camera: PerspectiveCamera): void {
    this.headCamera = new HeadCamera(camera, this.rig!, this.settings, () => v.renderer.xr.getCamera().cameras.map((c) => c.projectionMatrix));
  }

  private patchShaders(scene: Scene): void {
    this.glass?.apply(scene);
    for (const p of this.patches?.apply(scene) ?? []) this.log.info('the page has changed, a shader patch does not fit: ' + p.find.slice(0, 60));
  }

  /** Also while VR is still starting. */
  exit(reason = 'exit pressed'): void {
    this.entering?.cancel(reason);
    const { session } = this;
    if (!session || this.exitReason) return;
    this.exitReason = reason;
    new Entry(this.win).wait(session.end(), this.limits.end, 'no answer').catch((e) => {
      this.exitReason = null; // it can be pressed again
      this.log.error('exit', e);
      if (this.session === session) this.setTrouble(STUCK);
    });
  }

  /** Stays on the panel, even if it was hidden, until it is dealt with. */
  private setTrouble(text: string | null): void {
    if (this.trouble === text) return;
    this.trouble = text;
    if (text) {
      this.log.info(ADVICE + text);
      this.panel.show();
      if (this.session) this.ui.say(text, 8000);
    }
    this.panel.refresh();
  }

  showPanel(): void { this.panel.show(); }

  /** One thing that goes wrong must not stop the rest. */
  private attempt(what: string, act: () => void): void {
    try { act(); } catch (e) { this.log.error('leaving VR: ' + what, e); }
  }

  /** Some settings only take effect in a new session. Must be called from a user gesture. */
  restart(): void {
    if (!this.session) return void this.enter();
    this.restarting = true;
    this.exit('restart');
  }

  change(changed: Partial<Settings>): void {
    if (this.along && 'levelHorizon' in changed) { // the player has chosen: it is not asked again
      this.along = 0;
      try { safeLocalStorage()?.setItem(CONTROLS_KEY, JSON.stringify({ ...this.savedControls, over: true })); } catch { /* no room */ }
    }
    Object.assign(this.settings, changed);
    saveSettings(changed);
    this.settingsChanged(Object.keys(changed));
  }

  resetSettings(): void {
    clearSettings();
    Object.assign(this.settings, loadSettings(this.firstSettings));
    this.along = 0;
    if (this.controls?.rolls || this.savedControls.over) this.settings.levelHorizon = false;
    this.settingsChanged(Object.keys(this.settings));
  }

  private settingsChanged(keys: string[]): void {
    const v = this.active;
    if (v?.selector.main && keys.some((k) => /shadow/i.test(k))) v.graphics.apply(v.selector.main, this.settings);
    if (v && !this.settings.autoSharp && keys.includes('autoSharp')) this.attempt('sharpness', () => this.plain());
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

  say(text: string, ms?: number): void { this.ui.say(text, ms); }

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

  private get pressesHud(): boolean { return !!this.controls?.hasCursor && !this.lock?.element; }

  /**
   * The trigger in a menu, and nothing to press under the ray: "Click anywhere to start". A page that reads a gamepad hears no mouse from us, and often begins
   * by the mouse or a key only. The game keeps the trigger as well.
   */
  private pressAnywhere(el: Element): void {
    const { win, keys } = this, asks = findStartAsk(win), key = asks?.ask.key;
    // Only what the page asks for, or its own "PLAY": any other click may be a shot or an order in the game behind.
    if ((asks?.ask.click || (el.localName !== 'canvas' && saysGo(el))) && this.controls?.channel !== 'keys') keys.tap('Button0');
    if (key) win.setTimeout(() => { const now = this.ui.state === 'menu' && findStartAsk(win); if (now && now.ask.key === key && !isLeaving(now.el)) keys.tap(key); }, asks!.ask.click ? ASK_MS : 0);
  }

  private laserMode(): LaserMode {
    if (this.panel.settingsOpen) return 'settings';
    if (this.ui.pointing) return 'page';
    if (this.ui.state === 'menu') return 'menu';
    return this.ui.state === 'hud' && this.pressesHud ? 'hud' : 'off';
  }

  private pollLaser(space: XRReferenceSpace | null, frame: XRFrame): void {
    const sources = this.session?.inputSources ?? [];
    const pads = readHands(sources);
    this.gamepad.gate.update(pads);
    const rays: Partial<Record<Hand, Ray>> = {};
    if (space) for (const s of sources) {
      const ray = s.handedness !== 'none' && rayOf(frame, s, space);
      if (ray) rays[s.handedness as Hand] = ray;
    }
    this.aimRay = rays.right ?? null;
    this.rays = rays;
    const mode = this.laserMode();
    this.laser = this.pointer.poll(mode, this.ui.visible, mode === 'hud' ? { right: rays.right } : rays, pads, this.win.performance.now());
  }

  /** The page's view turns to where the right controller points; the player's own view doesn't. Third person: the stick turns both. */
  /** The stick that turns the view, while the page has the mouse. */
  private lookStick(pad: Gamepad | undefined): { x: number; y: number } {
    const { gate } = this.gamepad, free = !!this.lock?.element && !gate.all && !gate.hides('right', 'stick') && !pad?.buttons[3]?.pressed;
    return free ? { x: pad?.axes[2] ?? 0, y: pad?.axes[3] ?? 0 } : { x: 0, y: 0 };
  }

  /** The player sits in what flies and rolls over with it, or steers it from behind. A profile says so with its horizon. */
  private get ship(): boolean { return this.own ? this.picksHud && !this.own.mouse && this.own.settings?.levelHorizon === false : !!this.controls?.flies; }

  private pollMouse(v: View, pad: Gamepad | undefined): void {
    const { mouseAim: aim, stickLook, rig, lock } = this;
    // Shots of a ship go where its nose points, not where the hand does: its page's own crosshair, if it has one, is replaced by ours on that line.
    const flown = this.ship && (this.own ? !this.ui.menu && !this.gamepad.gate.all : this.playing);
    this.ui.marksHole = flown && !v.gpu ? AIM_HOLE : 0; // the page keeps its own while ours is not there
    const ahead = flown && this.ui.aim.found;
    this.aims = ahead;
    if (this.eyeFrames && this.ship) this.eyeFrames.aiming = ahead ? 'page' : null;
    if (!(aim || stickLook) || !rig || !lock || !v.camera) return;
    const playing = !!lock.element;
    const ray = this.aimRay && anglesOfRay(this.aimRay.dir);
    const free = playing && !this.gamepad.gate.all; // the settings are open: the hand is busy with them
    const stick = this.lookStick(pad);
    if (!aim) {
      stickLook!.poll(stick, this.win.performance.now(), stickLook!.goesBack ? anglesOfRay(rig.placeWithin(placeOf(v.camera, rig.zUp)).dir) : undefined);
      if (!this.own && !stickLook!.goesBack) rig.heading = null;
      const { sight, aims } = this.mouse ?? {};
      this.aims = ahead || (!!aims && playing);
      if (this.eyeFrames) this.eyeFrames.aiming = this.aims ? 'page' : playing && sight && this.keys.holds(sight) ? 'head' : null;
      return;
    }
    const { sight } = this.mouse ?? {};
    const sighting = playing && !!sight && this.keys.holds(sight);
    this.orbit.off = !!this.controls?.knowsPerson && this.controls.person === 'first';
    if (!this.own) this.orbit.takeAim(sighting, this.win.performance.now());
    this.aimDepth?.read(this.win.performance.now());
    this.handDepth?.read(this.win.performance.now());
    this.handPast = 0;
    this.orbit.reach = null;
    const place = rig.placeWithin(placeOf(v.camera, rig.zUp)), view = this.own ? anglesOf(v.camera.quaternion) : anglesOfRay(place.dir);
    const probe = this.controls && playing ? this.probe.poll(this.controls.knowsPerson, aim.level ?? view.pitch, this.win.performance.now(), view.yaw, place.pos) : null;
    this.probe.onDone ??= (sure, ms) => this.log.note(`controls: the page has looked around for ${ms} ms: ${sure ? `it shows the ${this.controls!.person} person` : 'nobody can tell yet whose eyes it shows'}`);
    if (this.controls) this.controls.swings = !!probe && !this.probe.rests;
    aim.waits = !!this.controls?.asks;
    aim.follows = !!this.controls && !probe && !this.orbit.off;
    aim.poll(
      view, probe ?? (ray && free ? { yaw: ray.yaw - rig.centerYaw, pitch: this.help?.pitch(ray.pitch, stick, this.win.performance.now()) ?? ray.pitch } : null), this.help?.takesStick ? { x: stick.x, y: 0 } : stick, playing,
      this.win.performance.now(), this.settings.steadyAim, sighting,
      this.own || probe || this.help?.climbs ? undefined : (to, heading, level) => {
        if (this.orbit.radius) this.handPast = this.orbit.past(to, heading, level);
        const own = this.handDepth?.calm ?? null;
        return this.orbit.through(to, heading, level, own ?? this.aimDepth?.calm ?? AIM_AT, own !== null);
      },
    );
    if (rig.heading === null && aim.heading !== null) this.orbit.forget();
    rig.heading = aim.heading;
    this.aims = !this.own && playing;
    if (!this.eyeFrames) return;
    this.eyeFrames.aiming = playing ? 'page' : null;
    this.eyeFrames.aimAt = this.aimDepth?.distance ?? AIM_AT;
    this.eyeFrames.sighting = sighting;
  }

  /** While the world is drawn for an eye: how far away is what the hand points at? */
  private watchHand(into: WebGLRenderTarget, camera: PerspectiveCamera, draw: () => void): void {
    const { rig, aimRay, active: view } = this;
    if (!this.handPast || !rig || !aimRay || !view?.camera) return draw();
    const e = rig.pointing(aimRay, view.camera.matrixWorld.clone()).elements as number[], long = Math.hypot(e[8]!, e[9]!, e[10]!) || 1;
    (this.handDepth ??= new AimDepth(view.renderer, 1, true)).watch(into, camera, [e[12]!, e[13]!, e[14]!], [-e[8]! / long, -e[9]! / long, -e[10]! / long], this.handPast, draw);
  }

  private traceAim(v: View, pad: Gamepad | undefined, frame: XRFrame): void {
    const { rig, lock, aimTrace } = this, space = v.renderer.xr.getReferenceSpace();
    if (this.own || !lock?.element || !rig || !v.camera || !space) return;
    const now = this.win.performance.now(), fires = !!pad?.buttons[0]?.pressed;
    if (!aimTrace.due(fires, now)) return;
    const pose = frame.getViewerPose(space)?.transform, m = pose?.matrix, dir = rig.placeWithin(placeOf(v.camera, rig.zUp)).dir;
    aimTrace.add({
      hand: this.aimRay, ahead: rig.centerYaw, head: m && pose ? { y: pose.position.y, dir: [-m[8]!, -m[9]!, -m[10]!] } : null,
      view: dir, body: rig.heading ?? anglesOfRay(dir).yaw, sight: this.eyeFrames ? this.eyeFrames.aiming : this.aims ? 'page' : null,
    }, now);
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
    this.cursorHand.begin();
    this.log.info('recenter');
    this.ui.say('Recentered');
  }

  private onEnd(): void {
    const { session, active, directVr, restarting } = this;
    this.saveControls();
    const reason = this.exitReason ?? (session ? 'ended by the headset or the browser' : 'it did not start');
    // First of all, nothing of ours thinks any more that there is a session.
    this.session = this.exitReason = this.threeEnd = null;
    this.restarting = false;
    this.changing?.cancel(reason);
    this.pausing?.cancel(reason);
    this.room?.close();
    this.room = null;
    if (active) this.disconnect(active);
    if (directVr) this.disconnectDirect(directVr);
    if (session) this.attempt('gamepad', () => this.gamepad.announce(false));
    if (this.trouble === STUCK) this.trouble = null;
    this.log.info('VR off (' + reason + '), frames shown: ' + this.frameStats.frames);
    this.panel.refresh();
    if (restarting) this.win.setTimeout(() => void this.enter(), 400);
  }

  /** Gives the renderer and the page back what was changed for VR. */
  private disconnect(v: View): void {
    this.sizeWas = this.size && this.size.goal !== 1 ? { size: this.size, scene: v.selector.main } : null;
    const { film, headCamera, eyeFrames, maps, patches, glass, reads, timer, solid, eyePipeline, frameSteps, copies, canvasCopies, restoreXrLoop, restoreOldXr, threeEnd } = this;
    this.headsetLayer = this.quiet = this.canvasCopies = this.active = this.xrTarget = this.rig = this.above = this.below = this.size = this.laser = this.film = this.pageTarget = this.solid = this.threeEnd = null;
    this.headCamera = this.detail = this.eyeFrames = this.maps = this.patches = this.glass = this.reads = this.timer = this.frameSteps = this.eyePipeline = this.copies = this.eyeSize = this.restoreXrLoop = this.restoreOldXr = this.headsetTarget = null;
    this.filmFailed = false;
    if (threeEnd && this.session) this.attempt('three.js', () => threeEnd.tell()); // the session goes on without this renderer
    this.attempt('pointer', () => this.pointer.reset());
    this.attempt('keys', () => this.keys.release());
    this.mouseAim = this.stickLook = null;
    this.endDrag();
    this.leaveCursor();
    this.markPlaces?.dispose();
    this.markPlaces = null;
    this.followed = [];
    this.attempt('mouse', () => this.lock?.stop());
    this.attempt('touch screen', () => this.touch.end());
    this.attempt('canvas copies', () => canvasCopies?.dispose());
    this.attempt('film', () => film?.dispose());
    this.attempt('head camera', () => headCamera?.dispose());
    this.attempt('maps', () => maps?.dispose());
    this.attempt('the tape for the second eye', () => { this.tape?.dispose(); this.tape = null; });
    this.attempt('lean world', () => { this.lean?.dispose(); this.lean = null; });
    this.attempt('clears', () => { this.unwatchClears?.(); this.unwatchClears = null; this.worldSettings.forget(); });
    this.attempt('draws between frames', () => { this.between?.dispose(); this.between = null; }); // before the eye frames: they have wrapped the same calls first
    this.attempt('eye frames', () => eyeFrames?.dispose());
    this.attempt('screen copy', () => this.screenCopy.dispose());
    this.attempt('places', () => { this.readPlaces?.dispose(); this.readPlaces = null; });
    this.attempt('drawn HUD', () => this.hud?.dispose());
    this.hud = null;
    this.looking?.target.dispose();
    this.looking = this.glassAt = null;
    this.hudNow = { frame: -1, flat: -Infinity, shape: { w: 1, h: 1 } };
    this.wholeEye = null;
    this.hudFailed = false;
    this.attempt('sky', () => { this.farSky?.dispose(); this.farSky = null; });
    this.attempt('aim', () => { this.aimDepth?.dispose(); this.handDepth?.dispose(); this.aimDepth = this.handDepth = null; });
    this.attempt('shaders', () => patches?.restore());
    this.attempt('glass', () => glass?.restore());
    this.attempt('late reads', () => reads?.dispose());
    this.attempt('small draws', () => { this.smallDraws?.dispose(); this.smallDraws = null; });
    this.attempt('screen reads', () => { this.screenReads?.dispose(); this.screenReads = null; });
    this.attempt('gpu timer', () => timer?.dispose());
    this.attempt('solid picture', () => solid?.dispose());
    this.attempt('behind the canvas', () => { this.behind?.under?.dispose(); this.behind = null; });
    if (!v.pageLoop) this.attempt('last picture', () => { const left = eyePipeline?.leave(); if (left) { this.dropStill(v); v.still = left; } });
    this.attempt('over the picture', () => { this.overPicture?.dispose(); this.overPicture = null; });
    this.attempt('late things', () => { if (this.late?.told.late) this.log.info(`${this.late.told.late} new materials were built aside, ${this.late.told.longest} ms at most`); this.late?.dispose(); this.late = null; });
    this.attempt('eye pipeline', () => eyePipeline?.dispose());
    this.attempt('frame steps', () => frameSteps?.dispose());
    this.attempt('camera copies', () => copies?.dispose());
    this.attempt('layers', () => this.parts.reset());
    this.attempt('menu screen', () => this.ui.stop());
    this.attempt('buttons', () => this.help?.end());
    this.attempt('graphics', () => v.graphics.restore());
    this.quick = 0;
    this.attempt('textures', () => { texturesOf(v.renderer.getContext())?.turn(false); });
    this.attempt('dots', () => { if (!v.gpu) dotsOf(v.renderer.getContext())?.rest(); });
    this.attempt('xr', () => { v.renderer.xr.enabled = false; });
    this.attempt('xr loop', () => restoreXrLoop?.());
    this.attempt('old three.js', () => restoreOldXr?.());
    v.xrLoop = null;
    this.attempt('page loop', () => { v.setAnimationLoop.call(v.renderer, v.dropped ? null : v.pageLoop); });
    if (eyeFrames) this.win.setTimeout(() => eyeFrames.leave()); // three.js gives the canvas its size back in its own handler
    if (frameSteps) this.win.setTimeout(() => frameSteps.leave());
    this.attempt('page frames', () => this.frames.release());
  }

  private disconnectDirect(vr: GpuPageInVr): void {
    this.directVr = this.laser = this.stickLook = null;
    this.attempt('pointer', () => this.pointer.reset());
    this.attempt('keys', () => this.keys.release());
    this.attempt('mouse', () => this.lock?.stop());
    this.attempt('touch screen', () => this.touch.end());
    this.attempt('menu screen', () => this.ui.stop());
    this.attempt('buttons', () => this.help?.end());
    this.attempt('page', () => vr.leave());
    this.attempt('page frames', () => this.frames.release());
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
    this.frameStats.menu = this.ui.state === 'menu';
    this.turnToMenu(v, now());
    this.timer?.begin(this.frameStats.menu, !!(this.detail?.eager || this.detail?.pressed) && this.settings.autoSharp);
    if (this.frameStats.frames === 1) {
      this.log.info('step 4/4: first headset frame');
      const old = v.gpu ? 0 : takeGlError(v.renderer.getContext());
      if (old) this.log.info('GL error from before VR, of the page itself: ' + old);
    }
    this.xrTarget = (v.renderer.getRenderTarget() as WebGLRenderTarget | null) ?? this.oldTarget(v);
    const old = this.headsetTarget; // the frame may end the session
    this.between?.frame();
    this.inXrFrame = true;
    this.frameTime = time;
    this.evenDone.clear();
    this.mainDrawn = false;
    this.pipelineLayers = 0;
    const { repeated } = this.stats;
    if (v.gpu) keepPicture(v.gpu);
    try {
      this.fetchLooks();
      const hands = readHands(this.session.inputSources);
      for (const h of this.holds) h.poll(hands, now());
      if (this.menuPresses.poll(hands, this.ui.state === 'menu')) this.ui.hurry();
      this.placeEyes(v, frame);
      try { this.pollLaser(v.renderer.xr.getReferenceSpace(), frame); } catch (e) { this.log.error('controller pointer', e); }
      const seen = v.camera && placeOf(v.camera, this.worldUp.see(v.camera, v.slant?.has(v.camera) ? v.camera : v.selector.main));
      if (seen && this.rig) this.watchPlanet(v, seen, now());
      const place = seen && (this.rig?.placeWithin(seen) ?? seen);
      if (place && this.rig) this.watchSwing(v, place, now());
      if (place && this.rig) this.watchThrown(place, now());
      // What follows is kept for the whole page. A ship in its place is only one level of it, and has been seen to already.
      const ship = this.swing.on;
      const level = this.settings.levelHorizon || !!this.along;
      if (place && !ship && (level || this.loops.open) && !this.ui.menu) this.goOver(this.loops.poll(place.dir, place.roll, now()));
      // Where the hand or the head turns the page's view, a look up is the player's own.
      if (place && !ship && level && !this.ui.menu && this.controls?.channel && !this.controls.mouse && !this.help?.climbs && [this.rise.poll(place.pos, place.dir, now(), this.rig?.meter) && !this.swing.guesses, !this.rig?.round.on && !this.planet.guesses && this.globe.poll(place.pos, place.dir, place.up, now())].some(Boolean)) this.goAlong(false);
      if (this.controls && place) {
        this.watchControls(place, hands);
        if (!this.heldPage.on) {
          this.pollCursor(v, place, hands);
          this.pollStroll(v.camera!, hands);
        }
      }
      this.keys.poll(hands, this.gamepad.gate, now());
      this.gamepad.poll(hands, now());
      if (!this.heldPage.on) this.pollMouse(v, hands.right);
      try { this.traceAim(v, hands.right, frame); } catch (e) { this.log.error('aim for the diagnostics', e); }
      if (v.selector.main && this.frameStats.frames % PATCH_EVERY === 0) {
        this.patches?.apply(v.selector.main);
        this.glass?.apply(v.selector.main);
      }
      this.headCamera?.beginFrame();
      if (v.camera) this.copies?.watch(v.camera);
      this.adjustPicture(v);
      if (this.eyeFrames) this.recenterIfAsked();
      this.ui.pageBegins();
      const told = this.toldTime = this.heldPage.on ? null : this.ownLimit.next(time);
      this.evenSteps.tell(this.ownLimit.active ? STEP : null, told ?? this.lastTold);
      if (told !== null) this.lastTold = told;
      this.pageRuns = true;
      if (this.eyeFrames && v.camera) this.eyeFrames.glass = this.glassFor(v, v.camera);
      const { repeated } = this.stats;
      let ran: number;
      try { ran = this.eyeFrames && this.xrTarget ? this.eyeFrames.run(this.xrTarget, told === null ? () => 0 : this.eyeRuns(v, told)) : told === null ? 0 : this.runSteps(v, told); } finally { this.pageRuns = false; }
      if (ran && this.mainDrawn && this.stats.repeated === repeated) this.overPicture?.drewPicture();
      this.ui.pageEnds();
      this.copies?.pause();
      if (told !== null) this.quiet?.frame(ran);
      this.ownLimit.done(time, ran > 0, this.eyeFrames ? this.eyeFrames.fresh : this.mainDrawn, v.camera ? (this.eyeFrames?.pageAt ?? v.camera.matrixWorld).elements : undefined);
      this.watchPicture(this.cardRefused);
      this.cardRefused = false;
      this.idleFrames = ran || told === null ? 0 : this.idleFrames + 1;
      if (this.idleFrames === 120) this.log.info('the page has stopped drawing frames: it is loading, or it started before tab2vr');
      this.headCamera?.endFrame();
      // The page skipped this frame (e.g. a menu drawn now and then): repeat the view, or the headset goes black.
      if (!this.mainDrawn && this.eyePipeline) this.copies?.skipped(), this.drawEyes(v, (p, cam, eyes, to) => { this.stats.repeated++; return p.repeat(cam, eyes, to); });
      else if (!this.mainDrawn && this.frameSteps) {
        const target = v.gpu?.getOutputRenderTarget();
        if (target && this.frameSteps.repeat(target, () => { v.renderer.clear(); })) { this.stats.repeated++; this.mainDrawn = true; }
      }
      else if (!this.mainDrawn && v.selector.main && v.camera) {
        const layers = this.pipelineLayers || this.parts.all(v.camera.layers.mask), { autoClear } = v.renderer;
        if (this.pipelineLayers || !this.makesShaders(v, v.selector.main, v.camera, layers)) {
          this.stats[this.pipelineLayers ? 'main' : 'repeated']++;
          if (this.pipelineLayers) v.renderer.autoClear = true; // as in the pipeline, whatever the page set for its own draws
          const { main } = v.selector, cam = v.camera, again = () => { this.drawXr(v, main, cam, layers); }, draw = v.gpu || this.pipelineLayers ? again : () => { this.worldSettings.during(v.renderer, again); };
          try { if (this.pipelineLayers || this.headCamera?.applied) draw(); else if (this.skippedFrame.skipped(main, cam, time, draw)) this.stats.movedOn++; } finally { v.renderer.autoClear = autoClear; }
        }
      }
      if (this.mainDrawn && this.stats.repeated === repeated && (!this.eyeFrames || this.eyeFrames.fresh)) {
        this.frameStats.fresh();
        if (!this.eyePipeline && !this.frameSteps && !this.evenBack && v.selector.main && v.camera) this.skippedFrame.drawn(this.worlds(v.selector.main, v.camera), v.camera, this.toldTime ?? time, this.eyeFrames?.pageAt);
      }
      this.tune(v, this.frameStats.began);
      const drawn = now();
      if (this.mainDrawn) { if (this.eyeFrames?.glass) this.showGlass(v, this.eyeFrames.glass); else { this.drawBehind(v); this.drawSight(v); } this.drawScreen(v); }
      this.frameStats.part('screen', now() - drawn);
      if (this.mainDrawn) this.failing = Infinity;
      if (this.frameStats.frames === 1) this.log.info('first frame drawn' + (v.gpu ? '' : ', GL error: ' + v.renderer.getContext().getError()));
    } catch (e) {
      this.log.error('VR frame error', e);
      this.watchPicture(true);
      this.giveUp();
    } finally {
      this.inXrFrame = false;
      // Between two frames a page may make its next level, and its steps then read the buffer of its canvas: three.js would give it the headset's.
      if (this.frameSteps) v.gpu?.setOutputRenderTarget(null); // it is set anew before each frame
      this.evenBack?.();
      this.evenBack = null;
      this.wentOn = [];
      old?.end();
      this.headCamera?.endFrame();
      this.parts.endFrame();
      this.timer?.end();
      this.frameStats.end(now());
    }
  }

  private onDirectFrame(vr: GpuPageInVr, time: number, frame: XRFrame): void {
    const { session, frameStats, win } = this;
    if (!session) return;
    const now = () => win.performance.now();
    frameStats.begin(now());
    frameStats.menu = this.ui.state === 'menu';
    if (frameStats.frames === 1) this.log.info('step 4/4: first headset frame');
    try {
      const hands = readHands(session.inputSources);
      for (const h of this.holds) h.poll(hands, now());
      if (this.menuPresses.poll(hands, this.ui.state === 'menu')) this.ui.hurry();
      if (this.directVr !== vr) return; // one of them has just ended VR
      const pose = frame.getViewerPose(vr.space);
      this.watchZero(vr.space, pose);
      this.noteEyes(pose?.views);
      if (!this.pointer.adjusting) vr.rig.meter = 1 / this.settings.worldScale;
      if (pose && this.recenterPending && frameStats.frames > 2) {
        vr.rig.recenter(pose.transform);
        this.ui.snap();
        this.recenterPending = false;
        this.firstPose?.asked(true);
      }
      try { this.pollLaser(vr.space, frame); } catch (e) { this.log.error('controller pointer', e); }
      const camera = this.controls && this.direct?.camera;
      if (camera) this.watchControls(usualPlace(camera, this.direct!.up.axis), hands);
      this.keys.poll(hands, this.gamepad.gate, now());
      this.gamepad.poll(hands, now());
      const look = this.lookStick(hands.right);
      if (this.stickLook?.options.keepsBack && !this.own) look.y = 0; // that way it goes up and down
      this.stickLook?.poll(look, now());
      const shown = vr.frame(pose, () => { const told = this.toldTime = this.heldPage.on ? null : this.ownLimit.next(time); return told === null ? 0 : this.inOwnTime(told, () => this.frames.flush(told)); }, () => {
        const over: GpuOver[] = [];
        if (pose) this.ui.draw<GpuScreen>({
          owner: vr.device, from: vr.device, make: () => new GpuScreen(win.document, vr.device),
          draw: (s, cursor) => { s.place(pose.transform, cursor, this.laser); over.push(s); },
        });
        const cards = pose && this.help?.drawDirect(vr.device, pose.transform, this.playing, this.rays, now());
        if (cards) over.push(cards);
        return over;
      });
      if (shown !== 'nothing') this.stats[shown]++;
      if (shown === 'main') frameStats.fresh();
      this.ownLimit.done(time, vr.ran > 0, shown === 'main');
      this.idleFrames = vr.ran || this.toldTime === null ? 0 : this.idleFrames + 1;
      if (this.idleFrames === 120) this.log.info('the page has stopped drawing frames: it is loading');
      if (frameStats.frames === 1) this.log.info('first frame drawn');
    } catch (e) {
      this.log.error('VR frame error', e);
    } finally { frameStats.end(now()); }
  }

  /** The page's frame once, and the steps of its picture for each eye. */
  private runSteps(v: View, time: number): number {
    const { frameSteps } = this, target = v.gpu?.getOutputRenderTarget();
    if (!frameSteps || !target) return this.runPage(v, time);
    this.drawingEyes = false;
    const ran = frameSteps.run(target, () => { try { return this.runPage(v, time); } finally { this.drawingEyes = true; } });
    this.drawingEyes = false;
    if (frameSteps.drawn) this.mainDrawn = true;
    return ran;
  }

  /** The page's frame for one eye after another, all of them at the same time of the page. */
  private eyeRuns(v: View, time: number): (n: number) => number {
    const { eyeDelay = 0, eyeClock, eyeBudget } = this.profile ?? {};
    const start = this.win.performance.now();
    const frame = (n: number): number => {
      const run = () => this.runPage(v, time + n * eyeDelay);
      if (eyeBudget && !this.eyeFrames?.once) {
        const from = this.win.performance.now();
        return withClock(this.win, (now) => start + n * eyeDelay + (now - from) * 2, run);
      }
      return n && eyeClock ? withLateClock(this.win, this.win.performance.now() - start - n * eyeDelay, run) : run();
    };
    return (n) => {
      const from = this.win.performance.now();
      this.maps?.begin(!n);
      try { return frame(n); } finally { this.frameStats.part(n ? 'secondEye' : 'firstEye', this.win.performance.now() - from); }
    };
  }

  /** The page's own frame. Returns how many of its callbacks ran. */
  private runPage(v: View, time: number): number {
    const page = <T>(run: () => T): T => (this.quiet ? this.quiet.page(run) : run());
    return this.inOwnTime(time, () => this.runOnce(v, time, page));
  }

  /** Pages with a limit of their own that go by `performance.now()` get the time they are told from that, too. */
  private inOwnTime(time: number, run: () => number): number {
    if (!this.ownLimit.active) return run();
    const from = this.win.performance.now();
    return withClock(this.win, (now) => time + now - from, run);
  }

  private runOnce(v: View, time: number, page: <T>(run: () => T) => T): number {
    let ran = page(() => this.frames.flush(time));
    if (v.pageLoop) {
      ran++;
      try { page(() => v.pageLoop!(time, undefined as unknown as XRFrame)); } catch (e) { this.log.error('page frame error', e); }
    }
    // Some versions of React Three Fiber keep their usual loop running as well: one drawing a frame is enough.
    if (v.xrLoop && !this.mainDrawn && !this.pipelineLayers) {
      ran++;
      try { page(() => v.xrLoop!(time, undefined as unknown as XRFrame)); } catch (e) { this.log.error('page frame error', e); }
    }
    return ran;
  }

  /** Before anything of this frame is on its way to the graphics card: fetched later, each of these has to wait for all of that. */
  private fetchLooks(): void {
    const { eyeFrames } = this;
    try { eyeFrames?.bend?.fetch(); } catch (e) { eyeFrames!.bend = null; this.log.error('the look at the lens', e); }
    eyeFrames?.last?.heads?.blur.fetch();
    if (!this.hudFailed) try { this.hud?.fetch(); } catch (e) { this.hudFailed = true; this.log.error('the page\'s drawn HUD', e); }
  }

  private placeEyes(v: View, frame: XRFrame): void {
    const space = v.renderer.xr.getReferenceSpace();
    const pose = space && frame.getViewerPose(space);
    if (space) this.watchZero(space, pose);
    const views = pose?.views;
    if (!views || !this.rig) return;
    this.noteEyes(views);
    // The world jumping around while its slider is being dragged would be hard on the eyes: wait until it is let go.
    this.rig.own = this.sizeOf(v);
    if (!this.pointer.adjusting) this.rig.meter = this.rig.own / this.settings.worldScale;
    this.rig.scaleEyes(v.renderer.xr.getCamera(), views);
  }

  /** The page's window as it stands before the player, and the canvas in it. It hangs a little lower than the eyes: what is straight ahead of them is above its middle. */
  private windowBefore(v: View): Pane | null {
    const { innerWidth: w, innerHeight: h } = this.win, r = v.renderer.domElement.getBoundingClientRect?.(), { menuWidth, menuDistance } = this.settings;
    if (!r?.width || !r.height || !w) return null;
    return { wide: menuWidth, far: menuDistance, tall: r.height / w, across: r.width / w, x: ((w / 2 - r.left) / r.width) * 2 - 1, y: 1 - ((h / 2 - r.top) / r.height) * 2 + (2 * DOWN * menuDistance * w) / (menuWidth * r.height) };
  }

  /** Units of the page in a meter. */
  private sizeOf(v: View): number {
    const { below } = this, own = below?.found && below.share ? below.found.meter : 1, usual = own === 1 || below!.share < 1 ? this.usualSizeOf(v) : 1;
    return own === 1 ? usual : usual * (own / usual) ** below!.share;
  }
  private usualSizeOf(v: View): number {
    const { size, controls, above, rig } = this, camera = v.camera;
    if (!size || !camera) return 1;
    const was = size.goal, stays = !!controls && !controls.flies && !controls.rolls && !controls.wheel, legs = stays && controls.person === 'first';
    // A page may catch the mouse to aim the cue with, and turn its camera around the ball: the table is the same one.
    const still = stays && (size.table ? controls.channel === 'keys' || !controls.words.way : legs && controls.channel === 'keys');
    try {
      size.poll({ now: this.win.performance.now(), plays: this.playing, walker: legs, still, pos: placeOf(camera).pos, down: rig!.down, camera, near: camera.near, layers: camera.layers.mask, middle: (above?.sure && above.middle && rig!.round.outer(above.middle)) || null, far: above?.far ?? 0 });
    } catch (e) { this.size = null; this.log.error('the size of the world', e); return 1; }
    if (size.goal !== was) this.log.note(`the size of the world: ${+size.goal.toPrecision(3)} units in a meter, ${size.why}`);
    return size.meter;
  }

  /** What is straight ahead is asked again when the headset's first word turns out to be wrong, and whenever the headset moves its own zero. */
  private watchZero(space: XRReferenceSpace, pose: XRViewerPose | null | undefined): void {
    if (space !== this.space) {
      this.space = space;
      space.addEventListener?.('reset', () => {
        if (this.space !== space || !this.session) return;
        this.recenterPending = true;
        this.log.info('the headset has moved its zero point: recentering');
      });
    }
    const { firstPose } = this;
    if (!firstPose) return;
    if (firstPose.step(this.win.performance.now(), this.session?.visibilityState ?? '', pose)) {
      if (!this.recenterPending) this.log.info('the head was not where the headset said at first: recentering');
      this.recenterPending = true;
    }
    if (firstPose.settled) this.firstPose = null;
  }

  private noteEyes(views: readonly XRView[] = []): void {
    this.lensMask.look(views);
    const [a, b] = views.map((e) => e.transform.position);
    if (a && b) this.eyeDistance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * 1000;
  }

  private drawXr(v: View, scene: Scene, camera: PerspectiveCamera, layers: number, only?: () => void): void {
    if (!this.inXrFrame || !this.rig) return;
    if (!only) this.needSmooth('the world comes without the page\'s picture');
    this.recenterIfAsked();
    const { rig, settings } = this;
    this.followPage(camera);
    rig.eye.layers.mask = layers;
    const r = v.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.xrTarget);
    v.depth++; // whatever the scene renders from inside (mirrors) is a helper pass
    const film = this.filmFor(v, scene), [first] = v.gpu ? [] : r.xr.getCamera().cameras;
    if (first && this.xrInfo) dotsOf(r.getContext())?.sees(first.viewport?.z || this.xrInfo.width / 2, first.viewport?.w || this.xrInfo.height, 1, first.projectionMatrix.elements[5]!, lensPower(camera));
    try {
      const world = () => v.graphics.draw(this.frameStats.frames, settings, () => withEyeLayers(scene, layers, () => {
        const draw = () => { v.render.call(r, scene, rig.eye); };
        if (only) return only();
        if (!v.gpu) return film ? draw() : keepPlaces(r, this.xrTarget, draw);
        this.solid ??= SolidPicture.for(scene);
        if (v.gpu.contextNode) fillPositions(v.gpu.contextNode);
        const all = () => this.cullPlanes.draw(scene, () => r.xr.getCamera(), layers, draw);
        const through = !this.pipelineLayers && !!this.behind?.page.shown; // straight to the page's screen: what it lets through there is meant to be seen
        withOnePicture(v.gpu, () => { if (this.solid && !through) this.solid.draw(scene, rig.eye, layers, rig.meter, all); else all(); });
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

  /** Until when the shaders for drawing straight to the headset are being made, ms. Null: nobody has asked for them in this session. */
  private shadersDue: number | null = null;

  /**
   * The page's first frame often comes a little later than the headset's, and its world is drawn without its picture until then. That
   * takes other shaders than the page's own, and waiting for them would hold up everything for a second or more. So they are made on
   * the side, for the time when the page stops drawing. True: not yet.
   */
  private makesShaders(v: View, scene: Scene, camera: PerspectiveCamera, layers: number): boolean {
    const r = v.renderer, now = () => this.win.performance.now();
    if (!this.eyeFrames || v.gpu || !r.compileAsync) return false;
    if (this.shadersDue !== null) return now() < this.shadersDue;
    const due = this.shadersDue = now() + SHADERS_DUE;
    const done = (e?: unknown) => {
      if (e) this.log.error('shaders for the headset', e);
      if (this.shadersDue === due) this.shadersDue = 0;
    };
    this.drawXr(v, scene, camera, layers, () => {
      r.xr.updateCamera(this.rig!.eye); // a draw would have done it: from here on it is known where the head is
      r.compileAsync(scene, this.rig!.eye).then(() => { done(); }, done);
    });
    this.mainDrawn = false;
    return true;
  }

  /** The head pose is known only after the first draw, hence recentering from the second frame on. */
  private recenterIfAsked(): void {
    if (!this.recenterPending || this.frameStats.frames <= 2) return;
    this.rig!.recenter();
    this.ui.snap();
    this.recenterPending = false;
    this.firstPose?.asked(false); // the eye is where the last draw has left it
  }

  private filmFor(v: View, scene: Scene): Film | null {
    if (v.gpu || !this.settings.filmColors || this.filmFailed || !this.xrInfo?.width || !needsFilm(this.pageTarget, v.renderer.toneMapping)) return null;
    try {
      return (this.film ??= new Film(v.renderer, v.render, scene, this.pageTarget, this.xrTarget, this.xrInfo.width, this.xrInfo.height, this.profile?.film));
    } catch (e) {
      this.filmFailed = true;
      this.log.error('no film colours', e);
      return null;
    }
  }

  private readonly glasses = new WeakMap<PerspectiveCamera, GlassWatch>();
  private looking: Glass | null = null;
  /** Where the glass hangs in this frame. */
  private glassAt: ReturnType<typeof hangGlass> | null = null;

  /** Does the page look through a glass with its camera, as it is between two frames? Also before VR: who comes in may be looking through one already. */
  private lookThrough(camera: PerspectiveCamera): boolean {
    let watch = this.glasses.get(camera);
    if (!watch) this.glasses.set(camera, watch = new GlassWatch());
    const e = camera.matrixWorld.elements;
    return watch.see(halfOf(camera), [e[12]!, e[13]!, e[14]!], this.rig?.meter ?? 1, this.win.performance.now());
  }

  /**
   * Only where the page is seen with the eyes of its player, and he turns the view with a stick: a lens that comes closer to a hero or a board is
   * no glass, and a hand that aims points into the world around him.
   */
  private glassFor(v: View, camera: PerspectiveCamera): Glass | null {
    const { controls, rig } = this, before = !!this.looking, on = this.lookThrough(camera);
    const eye = v.renderer.xr.getCamera().cameras[0] as (PerspectiveCamera & HudEye) | undefined;
    const hung = on && rig && this.picksPicture && !v.gpu && controls?.person === 'first' && !controls.flies && !this.aimsByHand && !this.hudFailed && eye?.viewport ? this.ui.hung(rig) : null;
    if (before !== !!hung) this.log.note(hung ? 'picture: the page looks through a glass, its picture hangs far away as on a monitor' : 'picture: no glass before the eyes any more');
    this.glassAt = null;
    if (!hung) { this.looking?.target.dispose(); return this.looking = null; }
    const { w, h } = glassSize(hung, { height: eye!.viewport!.w, lens: eye!.projectionMatrix.elements });
    const screen = this.xrTarget!;
    if (!this.looking) {
      const own = (camera.clone as (deep: boolean) => PerspectiveCamera).call(camera, false) as Glass['eye'];
      (own as { viewport?: object }).viewport = { x: 0, y: 0, z: w, w: h };
      this.looking = { eye: own, target: new (screen.constructor as new (w: number, h: number, o: object) => WebGLRenderTarget)(w, h, { depthBuffer: true, generateMipmaps: false }) };
      this.looking.target.texture.type = 1009; // UnsignedByteType
    }
    asScreen(this.looking.target, screen);
    if (this.looking.target.width !== w || this.looking.target.height !== h) this.looking.target.setSize(w, h);
    Object.assign(this.looking.eye.viewport!, { x: 0, y: 0, z: w, w: h });
    return this.looking;
  }

  /** Around it there is nothing: neither eye sees the world past the glass. */
  private showGlass(v: View, { target }: Glass): void {
    const { rig, xrTarget } = this, hung = rig && this.ui.hung(rig), eyes = v.renderer.xr.getCamera().cameras as unknown as HudEye[];
    if (!hung || !xrTarget) return;
    this.glassAt = hangGlass(hung, rig.meter, rig.eye);
    (this.hud ??= new DrawnHud(v.renderer)).hangAlone(target, xrTarget, eyes, this.glassAt.at);
  }

  /** The page's sky or table, where its canvas lets that through. */
  private drawBehind(v: View): void {
    const { rig, settings } = this, { main } = v.selector, { camera } = v;
    if (!rig || !main || !camera || this.behind?.failed) return;
    const { frames } = this.frameStats, look = frames % BEHIND_EVERY === 1;
    if (!this.behind && !look) return;
    if (look && !letsThrough(v)) { this.behind?.page.forget(); return; }
    const behind = (this.behind ??= { page: new PageBehind(this.win, (what) => { this.log.note(what); }), under: null, up: null, failed: false }), r = v.renderer, prev = r.getRenderTarget();
    v.depth++;
    try {
      if (look) behind.page.look(r.domElement);
      const { shown } = behind.page;
      if (!shown) return;
      const p = camera.projectionMatrix.elements, lens = p[11] === -1 && p[0]! > 0 && p[5]! > 0 ? [1 / p[0]!, 1 / p[5]!] as const : [(BEHIND_LENS * this.win.innerWidth) / this.win.innerHeight, BEHIND_LENS] as const;
      // Who looks around with his head would take it along with him: it stays level then.
      const along = this.below?.share ?? 0;
      if (look || behind.up === null || along) {
        const e = camera.matrixWorld.elements, b = rig.world.elements, long = (m: ArrayLike<number>, i: number) => Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!) || 1;
        const up = this.headCamera || this.controls?.person === 'first' ? 0 : Math.asin(Math.max(-1, Math.min(1, -(e[8]! * b[4]! + e[9]! * b[5]! + e[10]! * b[6]!) / long(e, 8) / long(b, 4))));
        if (Number.isFinite(up) && (behind.up === null || along || Math.abs(up - behind.up) > BEHIND_MOVES)) behind.up = up;
      }
      const target = v.gpu?.getOutputRenderTarget() ?? this.xrTarget;
      r.setRenderTarget(target);
      behind.under ??= new UnderPicture(r, v.render, main, target);
      behind.under.draw(v.render, rig, shown, lens, behind.up ?? 0, along || this.canvasAside ? this.fitBehind(lens, along) : undefined);
    } catch (e) { behind.failed = true; this.log.error('what is behind the page\'s canvas', e); } finally {
      v.depth--;
      r.setRenderTarget(prev);
    }
  }

  private fitBehind(lens: readonly [number, number], along: number): Fit {
    const [wide, high, aside, above] = this.below?.fit(lens) ?? [1, 1, 0, 0];
    return [wide, high, aside + this.canvasAside * (1 - along), above];
  }

  /** With the page's whole picture this is done for each eye as it is drawn. */
  private drawSight(v: View): void {
    if (!this.aims || this.eyeFrames || v.gpu || !v.camera || !this.xrTarget) return;
    const { pos, dir } = placeOf(v.camera), at = v.camera.position.clone();
    for (const eye of v.renderer.xr.getCamera().cameras) {
      at.set(pos[0] + dir[0] * AIM_AT, pos[1] + dir[1] * AIM_AT, pos[2] + dir[2] * AIM_AT).applyMatrix4(eye.matrixWorldInverse);
      if (eye.viewport) drawAim(v.renderer, this.xrTarget, eye.viewport, eye.projectionMatrix, at);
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
    const { rig, laser, win } = this, { main } = v.selector;
    try {
      const host = {
        owner: r, from: main, make: () => { const s = new VrScreen(win, r, v.render, main, target); s.prepare(v.render, rig); return s; },
        draw: (screen, cursor, marks, shown, glass) => { screen.draw(v.render, rig, cursor, laser, v.camera && (marks.length || this.ui.pointed || glass) ? { ...this.worldOf(v.camera, marks), glass } : null, shown); },
      } satisfies ScreenHost<VrScreen>;
      this.follow(v);
      this.showHud(r, host, rig);
      this.ui.draw(host);
      if (this.ui.labels && v.camera) (this.markPlaces ??= new MarkPlaces()).listenOn(v.camera, v.camera.position);
      this.help?.draw(r, main, target, v.render, rig, this.playing, this.rays, win.performance.now());
    } finally {
      v.depth--;
      r.setRenderTarget(prev);
    }
  }

  /** What the page has drawn flat with three.js hangs where our screen is, under what is on that. */
  private showHud(r: WebGLRenderer, host: ScreenHost<VrScreen>, rig: Rig): void {
    const { hud, settings, xrTarget, win } = this, { frames } = this.frameStats;
    if (!hud || this.hudFailed || !xrTarget || !this.active) return;
    try {
      hud.look(frames);
      const screen = settings.hud && hud.has(frames) ? this.ui.screenFor(host) : null;
      if (!screen) return;
      const size = this.hudNow.shape;
      const { menuWidth: width, menuDistance: far } = settings, height = (width * win.innerHeight) / win.innerWidth, place = hudPlace(size.w / size.h, { width, height });
      hud.show(xrTarget, r.xr.getCamera().cameras as unknown as HudEye[], screen.under(rig, width * place.w, height * place.h, far));
    } catch (e) { this.hudFailed = true; this.log.error('the page\'s drawn HUD', e); }
  }

  /** The dot of a hand that picks things out in the world, and where its ray begins: none on a page that has not looked for anything there, a world only to be seen. */
  private handPoint(world: Rig['world'], x: number, y: number): WorldPoint {
    const { rig, rays: { right } } = this, m = rig?.world.elements, o = right?.origin.map((v) => v * rig!.meter);
    const hand = m && o && this.pick.known ? [0, 1, 2].map((i) => m[i]! * o[0]! + m[4 + i]! * o[1]! + m[8 + i]! * o[2]! + m[12 + i]!) as [number, number, number] : null;
    return { x, y, hand, far: this.above?.along((rig?.within(world) ?? world).elements) ?? this.below?.along(world.elements) ?? null, takes: this.pick.takes, pressed: this.keys.holds('Button0') };
  }

  /** Whose names the page has moved, where it does not ask three.js for their places. */
  private follow(v: View): void {
    const { camera } = v, scene = v.selector.main;
    if (!this.ui.labels || !camera || !scene) return;
    const places = this.markPlaces ??= new MarkPlaces();
    if (places.asks) return;
    camera.updateWorldMatrix(true, false);
    const own = camera.projectionMatrix.elements, seen = this.eyeFrames?.sight, sight: Sight = { world: (seen?.world ?? camera.matrixWorld).elements, lens: (seen?.lens ?? camera.projectionMatrix).elements, own };
    const window = { w: this.win.innerWidth, h: this.win.innerHeight }, sizes = [window, this.eyeFrames?.pictureSize ?? window];
    if (!this.followed.length) this.followed = sizes.map(() => new FollowedThings(this.win));
    const all = this.followed, sure = all.findIndex((f) => f.sure);
    all.forEach((f, i) => { if (sure < 0 || sure === i) places.add(f.places(scene, camera, sight, sizes[i]!), camera, camera.position); });
  }

  /** What the page sees its world through, now that its frame is over, and what it saw it through while it drew. */
  private worldOf(camera: PerspectiveCamera, marks: readonly FarMark[]): World {
    camera.updateWorldMatrix(true, false);
    const { glassAt } = this;
    // Seen through a glass, a mark is where its place in the picture is.
    if (glassAt) return { marks, places: marks.map((m) => markPlace(m, this.win)), far: marks.map(() => glassAt.far), sight: glassAt.sight, page: glassAt.sight, point: null };
    const own = camera.projectionMatrix.elements, home = { world: camera.matrixWorld.elements, lens: own, own }, page = { ...home, world: (this.pick.world ?? camera.matrixWorld).elements }, seen = this.eyeFrames?.sight;
    const { innerWidth: w, innerHeight: h } = this.win, places = marks.map((m) => markPlace(m, this.win)), size = this.eyeFrames?.pictureSize ?? { w, h };
    const sight: Sight = seen ? { world: seen.world.elements, lens: seen.lens.elements, own } : home, known = this.markPlaces ??= new MarkPlaces();
    const far = marks.length ? known.poll(places, { w, h }, size, sight.lens, camera, camera.position) : [];
    if (seen && known.ofEye) sight.size = size;
    const cursor = this.controls?.cursor.point, area = this.cursorArea?.area ?? { x: 0, y: 0, w, h };
    // Who does not stand where the page's camera is sees a mark over its hero only if it is as far away as he is.
    const ground = (x: number, y: number) => this.above?.depth(((x - area.x) / area.w) * 2 - 1, 1 - ((y - area.y) / area.h) * 2, own, (this.rig?.within(camera.matrixWorld) ?? camera.matrixWorld).elements) ?? null;
    const slant = this.active?.slant, seenAt = (x: number, y: number) => {
      const at = slant?.has(camera) ? slant.seenAt(camera, ((x - area.x) / area.w) * 2 - 1, 1 - ((y - area.y) / area.h) * 2) : null;
      return at && { x: area.x + ((at.x + 1) / 2) * area.w, y: area.y + ((1 - at.y) / 2) * area.h, far: at.far };
    };
    places.forEach((at, i) => {
      const own = seenAt(at[4], at[5]);
      if (own) { places[i] = [at[0], at[1], at[2], at[3], own.x, own.y]; far[i] = own.far; } else far[i] ||= ground(at[4], at[5]) ?? 0;
    });
    return { marks, places, far, sight, page, point: !this.ui.pointed ? null : this.pick.world ? this.handPoint(this.pick.world, w / 2, h / 2) : cursor ? seenAt(cursor.x, cursor.y) ?? { ...cursor, far: ground(cursor.x, cursor.y) } : null };
  }

  // ------------------------------------------------------------- diagnostics

  report(): object {
    const f = this.frameStats;
    const hz = this.session?.frameRate ?? this.xrInfo?.frameRate ?? null;
    let gpu = '?';
    const { direct } = this;
    try { const v = this.active ?? this.pickView() ?? this.views[0]; if (!v && direct?.device) gpu = deviceDescription(direct.device); else if (v) gpu = v.gpu ? gpuDescription(v.gpu) : gpuName(v.renderer.getContext()); } catch { /* lost context */ }
    const { origin, pathname } = this.win.location;
    return {
      version: this.version, url: origin + pathname, browser: this.win.navigator.userAgent,
      three: threeRevision(this.win), api: this.usesWebGpu ? 'WebGPU' : 'WebGL', xrGpuBinding: hasGpuBinding(this.win),
      webGpuSession: !!this.session?.enabledFeatures?.includes('webgpu'), gpu, renderers: this.views.length, direct: this.isDirect ? direct!.found : null, sceneFound: this.ready, inVr: this.presenting, frame: this.framed.report, start: { ...this.startState, says: this.trouble ?? this.framed.advice ?? this.advice ?? this.log.last() },
      profile: this.own?.id ?? null, picture: this.auto && { mode: this.auto.mode, why: this.auto.why }, buttons: this.help?.report, controls: this.controls && { channel: this.controls.channel, person: this.controls.person, arrows: this.controls.arrows, flies: this.controls.flies, strolls: this.controls.strolls, words: String(this.controls.words), keys: this.controls.keys, wheel: this.controls.wheel, turn: +this.controls.turn.toFixed(5), why: this.controls.why }, settings: this.settings, xr: this.xrInfo && { ...this.xrInfo, ...this.headsetLayer?.now, samples: this.headsetLayer?.now.smooth ? 'yes' : 'no' },
      sharpness: this.detail && { now: +this.detail.now.toFixed(2), own: +this.detail.own.toFixed(2), told: +this.detail.told.scale.toFixed(2), smooth: this.detail.smooth, canSmooth: this.detail.canSmooth, fixed: this.detail.fixed },
      worldSize: this.size && { meter: +this.size.goal.toPrecision(3), why: this.size.why },
      eyeDistanceMm: this.eyeDistance && +this.eyeDistance.toFixed(1), lensMask: this.lensMask.report,
      frames: { count: f.frames, intervalMs: +f.interval.toFixed(2), jsMs: +f.js.toFixed(2), headsetHz: hz, ...f.summary(hz) },
      menuScreen: { state: this.ui.state, texts: this.ui.texts, updateMs: +this.ui.cost.toFixed(1) },
      controllers: [...(this.session?.inputSources ?? [])].map((s) => s.handedness + ' ' + (s.profiles[0] ?? '?')),
      pointer: { mode: this.pointer.mode, clicks: this.pointer.clicks }, aiming: this.aimTrace.report,
      passes: this.stats, hints: hints(f, hz), log: this.log.lines, previousLog: this.log.previous,
    };
  }
}

/** Has it ended? On its own, or the session would keep the renderer it was started with in memory, with all of that world. */
function endOf(session: XRSession): () => boolean {
  let ended = false;
  session.addEventListener('end', () => { ended = true; });
  return () => ended;
}
/** The next 3D view of a page needs another session. */
class OtherKind extends Error { constructor(readonly view: View) { super('the next 3D view needs another session'); } }
/** How much of the window its canvas takes, px². 0: the page has hidden it, or taken it out. */
function inWindow({ renderer: { domElement: c } }: View): number { return Math.min(c.clientWidth ?? 0, innerWidth) * Math.min(c.clientHeight ?? 0, innerHeight); }
/** three.js can't draw with it until the browser gives its context back. A WebGPU page says itself what is wrong. */
/** Does the page show through its canvas? three.js asks for a canvas with alpha also when the page wants none, and only fills it: the canvas itself does not tell. */
function seesThrough({ selector, renderer }: View): boolean {
  return !selector.main?.background && (renderer.getClearAlpha?.() ?? 1) < 1;
}
/** The same, and the canvas has been asked for with alpha: what the browser shows of the page through it. */
function letsThrough(v: View): boolean {
  return seesThrough(v) && (v.gpu ? true : v.renderer.getContext().getContextAttributes()?.alpha !== false);
}
/** Is the world here rather than there? A canvas that can be seen through lies over a game: the cards of a menu, a map. It may well have more
 * pixels, when the game has made its own picture smaller to be quicker. One that nobody sees, and that the page no longer draws, waits for a part
 * of the page that is not open: a globe in a closed dialog. A game may hide the canvas that it draws, and show the picture on another. */
function goesBefore(v: View, best: View): boolean {
  const area = inWindow;
  const asleep = (x: View, other: View) => !area(x) && !!area(other) && other.drawnAt - x.drawnAt > ASLEEP_MS;
  if (asleep(v, best) || asleep(best, v)) return asleep(best, v);
  const [a, b] = [seesThrough(v), seesThrough(best)];
  if (a !== b && area(a ? best : v) > area(a ? v : best) / 2) return b;
  return v.canvasWidth > best.canvasWidth;
}
/** Some pages keep the scenes of three.js and draw them with WebGPU of their own, behind the same functions. There is nothing of WebGL to take over,
 * also when they answer with something that only looks like a context: the browser knows its own ones. */
function hasNoContext(r: WebGLRenderer, win: Win): boolean {
  try { if (typeof r.getContext !== 'function') return false; } catch { return false; }
  let gl: unknown;
  try { gl = r.getContext(); } catch { return false; }
  if (!gl) return true;
  return [win.WebGL2RenderingContext, win.WebGLRenderingContext].every((kind) => {
    if (!kind) return true;
    try { kind.prototype.isContextLost.call(gl as WebGLRenderingContext); return false; } catch { return true; }
  });
}
function isLost(v: View): boolean { return !v.gpu && v.renderer.getContext().isContextLost(); }

/** Starts once per page, however many copies are injected. */
export function start(win: Win, profiles: readonly Profile[], version: string): Tab2VR {
  const w = win as unknown as { __tab2vr?: Tab2VR };
  // The browser remembers the first 250 files of a page, and later we look there for its scripts: big games have more.
  if (!w.__tab2vr) win.performance?.setResourceTimingBufferSize?.(2000);
  return (w.__tab2vr ??= new Tab2VR(win, profiles, version));
}
