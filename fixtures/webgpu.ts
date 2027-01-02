// Test scene on WebGPURenderer.
//   ?behind=sky    raf, closed, steps: the canvas can be seen through, and the page has a sky behind it
//   ?mode=raf | animloop | pipeline | closed | r3f | ball | steps | window | cards | glass
//       pipeline: the page draws through a RenderPipeline with bloom; closed: the same, with a transparent sky,
//       a camera on its own layer and a pipeline that hides its nodes in a function; r3f: like React Three Fiber,
//       hands its loop to renderer.xr when a session starts, and keeps the usual one; ball: the pipeline draws a ball
//       over the red box itself, with matrices of the camera that the page copies once a frame; steps: no pipeline, the page draws
//       the world into a buffer, smooths it with its last pictures, measures how bright it is, and finishes it, with a quad for each step
//   ?limit=1000000                     with steps: the world has at most so many pixels, but at least half as many along a side as the rest of the picture
//   ?pairs                              with steps: like a slow page, draws the world in one frame, after the picture before, and shows it in the next
//   ?fire                               the red box leaves a transparent hole in the picture, as fire may do
//   ?sun                                a patch of sunlight on a wall right above the red box: the page knows how far it is from its camera, not where it is
//   ?camera=copied                      the page has another camera for its own use, and copies it to the one that draws in every frame
//   ?ui=menu | hud | form | canvas               HTML interface over the canvas
//   ?reversed                           a depth buffer the other way round: 1 is near, 0 is far
//   ?behind                             a dark wall behind the red box
//   ?ray                                with steps: the last one draws a ball over the red box, from the way the camera looks and how wide its lens is
//   ?sheet                              with steps: one quad for all of them, which gets another material each time
//   ?drop                               with steps: the page finishes its picture with a drop of light blue on the glass, right in the middle of its pixels
//   ?start                              with window: the player has not moved yet, and stands in the middle of the world
//                                       `__next(<color>, <x>)`: the next level, on land, with a scene, a camera and steps of its own; again: one more
//   ?inner                              with steps: the world goes into the buffer that three.js itself has for the canvas, asked for in every frame
//   `__level('steps' | 'pipeline')`     any mode: from the menu to a level that the page finishes itself
//   ?tunes                              with steps: the page works its size out from its window, and does it again in the frame after `__tune = <pixels to a px>`, or at once on `__retune(<pixels to a px>)`
//   ?pixels                             the last step of the pipeline, or of the steps, takes its picture pixel by pixel, as sharpening does
//   ?blurred                            with a pipeline: a narrow lens, and the whole picture is blurred, as pages do with what is far
//   ?hardware                           no tone mapping and no antialiasing, and the canvas itself makes sRGB out of the page's linear colours
//   ?lights=plain | clustered           red lights along a white wall, sorted by three.js into the parts of the picture they reach, or not
//   ?wet                                before its pipeline the page draws what a wet street shows: a scene of its own, with the player's camera
//   ?early                              with pipeline: before it the page draws its world into a buffer of its own, and shows magenta where that is not as red
//   ?seldom                             with early and shaded: it does that in some frames only, as if to see how bright the world is, with the pass that its pipeline has, too.
//                                       That one leaves out the boxes, and they read its depth instead
//   ?shaded                             with early: boxes along the wall show what that buffer has to the right of them
//   ?clouds                             with pipeline: before it the page works out a ball right above the red box from its camera's matrices alone, into a buffer of its own
//   ?puddles                            before its pipeline the page draws what puddles show: the world straight above the player, into a large square
//   ?table                              a wet table: before its pipeline the page draws the world from below it, copies that picture with a quad, and lays both on the table by
//                                       their place on the screen. They show a box that nothing else shows, red in the one and blue in the other. After `__real()` such a box stands where its reflection is
//   ?late                               right before the pass of its world ends, the page draws a magenta box beside the red one that is not in its scene
//   ?mirror                             a large mirror ahead shows a yellow box that stands behind the player
//   ?told                               rows of boxes, each told by the page where the camera is: upper row all the same, lower row how far it is
//                                       from that box. Magenta: that is not where the camera of the picture is
//   ?aside                              the page has its shaders built aside, and leaves out what waits for its own
//   ?aside=always                       the same, with a builder of its own that waits whatever it is told
//   ?listed                             the page puts its own method over the renderer's to list what it draws, then deletes it; with animloop
//                                       `__fixture.pauseLoop()` stops its loop and gives the renderer back the one it had
//   ?instruments                        a magenta bar is drawn over the finished picture with WebGPU itself, on the same canvas; `=late`: sent to the card only when the page's script is done;
//                                       `=mark`: a red thing stands far away, a magenta mark on it, and a cyan bar at the edge; the view turns to and fro until `__still()`
//   ?dusk                               with pipeline: it darkens the left side of its picture, until `__dusk(0)`
//   ?rebuilds                           with pipeline: drawn by setAnimationLoop, `__fixture.rebuild(true)` stops it and leaves a half-built pipeline and
//                                       world behind, `false` puts back what was there and goes on
//   ?loads=stars | nothing              no mesh in its world, only points or nothing at all, until START in its title is pressed
//   ?icon                               before the world, the page draws a cyan square on a green ground in a corner of its canvas, made small for it, and copies it into
//                                       a flat canvas (icon), then once more with another size; and the canvas as a whole, once drawn, into one as large as the window (whole)
//   ?studio                             a window of the page's own covers its canvas, as large as the page and not to be seen through, and the world is shown on a flat canvas in it
//   ?slant                              raf, pipeline: a camera without perspective shows its world, at a slant from the side
//   ?slant=build                        such a world with flat ground, whose camera takes the shape of the window again whenever that changes; a click puts a magenta
//                                       block where the mouse is
//   ?pad=off                            never asks for a gamepad
//   ?far                                behind its world the page shows another one, with a magenta tower far ahead: drawn from inside the draw of the world, with a camera
//                                       made from the place, the turn and the angle of the page's
//   ?webgl                              WebGPURenderer without WebGPU
import * as THREE from 'three/webgpu';
import { Fn, cameraPosition, float, getViewPosition, ivec2, length, mix, modelWorldMatrix, mrt, normalize, output, velocity, pass, positionGeometry, positionView, positionWorld, reflector, rtt, sampler, screenCoordinate, screenSize, screenUV, select, smoothstep, texture, uniform, uv, vec2, vec3, vec4, wgslFn, viewportSharedTexture } from 'three/tsl';
import { afterImage } from 'three/examples/jsm/tsl/display/AfterImageNode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/examples/jsm/tsl/display/GaussianBlurNode.js';
import { ClusteredLighting } from 'three/examples/jsm/lighting/ClusteredLighting.js';
import { mountPage, mountTitle, readPad } from './page';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') ?? 'raf';
const renderer = new THREE.WebGPURenderer({ antialias: !params.has('hardware'), forceWebGL: params.has('webgl'), reversedDepthBuffer: params.has('reversed') });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
if (params.has('hardware')) {
  const context = renderer.domElement.getContext('webgpu') as unknown as GPUCanvasContext, configure = context.configure.bind(context), current = context.getCurrentTexture.bind(context);
  const format = navigator.gpu.getPreferredCanvasFormat(), encoded = (format + '-srgb') as GPUTextureFormat;
  context.configure = (o) => configure({ ...o, format, viewFormats: [encoded] });
  context.getCurrentTexture = () => { const t = current(), view = t.createView.bind(t); t.createView = (d) => view({ ...d, format: encoded }); return t; };
  (renderer.backend as unknown as { utils: { getPreferredCanvasFormat(): string } }).utils.getPreferredCanvasFormat = () => encoded;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
}
if (params.get('lights') === 'clustered') (renderer as unknown as { lighting: object }).lighting = new ClusteredLighting();
if (params.has('taught')) { // what lets light through gives no more than how it looks to, for the effects added later; and so every material of the page, ours as well
  const { setup } = THREE.NodeMaterial.prototype, seen = mrt({ normal: vec4(0) });
  THREE.NodeMaterial.prototype.setup = function (builder) { if (this.transparent) this.mrtNode ??= seen; return setup.call(this, builder); };
}
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4060a0);
const camera = new THREE.PerspectiveCamera(params.has('blurred') ? 25 : 70, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 1.6, 3);
const builds = params.get('slant') === 'build', tall = builds ? 8 : 2, across = () => (tall * innerWidth) / innerHeight / 2;
const slant = params.has('slant') ? new THREE.OrthographicCamera(-across(), across(), tall / 2, -tall / 2, 0.1, 100) : null;
slant?.position.set(8, builds ? 10 : 11.6, 11.8);
slant?.lookAt(0, builds ? 0 : 1.6, 1.8);

const box = (color: number, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  scene.add(m);
  return m;
};
// Red is straight ahead and close: its position differs between the eyes. Tone mapping makes pure red pinkish, hence the darker ones.
const red = box(0xc00000, 0, 1.6, 1.8);
if (params.has('fire')) {
  Object.assign(red.material, {
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
}
if (params.has('through')) { // a pane that shows what is drawn behind it so far
  const pane = box(0, 1, 1.6, 1.5), behind = Object.assign(new THREE.MeshBasicNodeMaterial(), { backdropNode: viewportSharedTexture().rgb.mul(0.8), transparent: true });
  pane.material = behind as unknown as typeof pane.material;
}
// What the card is told about the red one is recorded once, and played again in every other picture: by three.js, or by the page with its tools.
if (params.get('recorded') === 'group') {
  const still = new THREE.BundleGroup();
  scene.add(still);
  still.add(red);
}
if (params.get('recorded') === 'page') void renderer.init().then(() => {
  interface Drawn { object: object; pipeline: object; context: object; getDrawParameters(): object; getBindings(): object[]; getVertexBuffers(): object[] }
  interface Held { currentPass: GPURenderPassEncoder; currentSets: object; pipeline: object; waiting?: GPURenderBundle[] }
  const backend = renderer.backend as unknown as { get(o: object): Held; draw(o: Drawn, info: object): void; finishRender(context: object): void; _draw(...args: unknown[]): void; pipelineUtils: { createBundleEncoder(context: object): GPURenderBundleEncoder } };
  const { draw, finishRender } = backend, kept = new WeakMap<Drawn, { count: number; bundle?: GPURenderBundle }>(), sets = () => ({ attributes: {}, bindingGroups: [], pipeline: null, index: null });
  const play = (context: object) => {
    const held = backend.get(context), { waiting } = held;
    if (!waiting?.length) return;
    held.currentPass.executeBundles(waiting);
    waiting.length = 0;
    held.currentSets = sets();
  };
  backend.draw = (o, info) => {
    const held = backend.get(o.context), known = kept.get(o) ?? { count: 0 };
    kept.set(o, known);
    if (o.object !== red || known.count++ < 3) { play(o.context); return draw.call(backend, o, info); }
    if (!known.bundle) {
      const encoder = backend.pipelineUtils.createBundleEncoder(o.context);
      backend._draw(o, { update() {} }, held, backend.get(o.pipeline).pipeline, o.getBindings(), o.getVertexBuffers(), o.getDrawParameters(), encoder, sets());
      known.bundle = encoder.finish();
    }
    (held.waiting ??= []).push(known.bundle);
  };
  backend.finishRender = (context) => { play(context); finishRender.call(backend, context); };
});
// A page's own answer to "is it in the picture?", from the planes. The purple one is always beside it.
if (params.has('planes')) {
  const own = (m: THREE.Mesh) => {
    const place = new THREE.Vector3();
    m.intersectsFrustum = ({ planes: [...planes] }: THREE.Frustum) => planes.every((p) => p.distanceToPoint(m.getWorldPosition(place)) > -0.5);
  };
  own(red);
  own(box(0xc000c0, 0, 1.6, 40));
}
if (params.has('far')) {
  const city = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), toCity = new THREE.Matrix4().makeRotationY(1).setPosition(300, 40, -200);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(600, 600, 600), new THREE.MeshBasicMaterial({ color: 0xc000c0 }));
  city.background = new THREE.Color(0x203040);
  tower.position.set(0, 1600, -4000).applyMatrix4(toCity);
  city.add(tower);
  eye.matrixAutoUpdate = false;
  class Far extends THREE.PassNode {
    constructor() { super(THREE.PassNode.COLOR, city, eye); }
    override updateBefore(frame: THREE.NodeFrame) {
      const from = frame.camera as THREE.PerspectiveCamera;
      Object.assign(eye, { fov: from.fov, aspect: from.aspect, near: 6, far: 4e4, coordinateSystem: from.coordinateSystem });
      eye.updateProjectionMatrix();
      eye.matrix.multiplyMatrices(toCity, from.matrixWorld);
      eye.matrix.decompose(eye.position, eye.quaternion, eye.scale);
      eye.updateMatrixWorld(true);
      return super.updateBefore(frame);
    }
  }
  const corners = new THREE.BufferGeometry();
  corners.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const material = new THREE.MeshBasicNodeMaterial({ depthWrite: false, fog: false });
  material.vertexNode = vec4(positionGeometry.xy, 0.999999, 1);
  material.colorNode = new Far().getTextureNode().sample(screenUV);
  const backdrop = new THREE.Mesh(corners, material);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -999;
  scene.add(backdrop);
}
if (params.has('behind')) box(0x000020, 0, 1.6, 0.2).scale.set(8, 8, 1); // a dark wall behind the red one
if (params.has('placed')) { // a wall that takes its colour from where the camera is: blue for the left eye, yellow for the right one, red for no place at all
  const wall = box(0, 0, 1.6, 0.2), colour = select(cameraPosition.y.lessThan(1), vec3(1, 0, 0), select(cameraPosition.x.lessThan(0.016), vec3(0, 0, 1), vec3(1, 1, 0)));
  wall.scale.set(8, 8, 1);
  wall.material = Object.assign(new THREE.MeshBasicNodeMaterial(), { colorNode: colour }) as unknown as typeof wall.material;
}
const spinner = box(0x00c000, -1.5, 1.6, 0);
spinner.castShadow = true;
// Yellow is behind the player: visible only after turning the head.
box(0xa0a000, 0, 1.6, 4.5);

// The scene is also drawn from a lamp and from a mirror: neither is the player.
const lamp = new THREE.SpotLight(0xffffff, 60);
lamp.position.set(-1.5, 5, 0);
lamp.target = spinner;
lamp.castShadow = true;
scene.add(lamp);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ color: 0x808080 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const mirrored = reflector({ resolutionScale: 0.5 });
const mirror = new THREE.Mesh(new THREE.PlaneGeometry(3, 1), new THREE.MeshBasicNodeMaterial({ colorNode: mirrored }));
mirror.add(mirrored.target);
mirror.position.set(1.5, 0.6, -1);
scene.add(mirror);
if (params.has('mirror')) { // a wall of it, with a large yellow box in it that stands behind the player
  mirror.position.set(0, 1.6, -1);
  mirror.scale.set(4, 5, 1);
  box(0xa0a000, 3, 2.8, 4.5).scale.setScalar(3);
  // Up to r187 a mirror of three.js left the function in place that draws each thing.
  type Mirrored = { updateBefore(frame: unknown): unknown; getVirtualCamera(camera: THREE.Camera): THREE.Camera };
  const base = (mirrored as unknown as { _reflectorBaseNode: Mirrored })._reflectorBaseNode, { updateBefore } = base;
  if (params.get('mirror') === 'r187') { // … and gave its camera the lens of the player as it is: left and right were not changed in it
    const { getVirtualCamera } = base, done = new Set<THREE.Camera>();
    base.getVirtualCamera = function (camera) {
      const own = getVirtualCamera.call(this, camera), p = own.projectionMatrix, { copy } = p;
      if (!done.has(own)) { done.add(own); p.copy = (from) => { copy.call(p, from); if (from === camera.projectionMatrix) p.elements[8]! *= -1; return p; }; } // three.js changes it back
      return own;
    };
  }
  base.updateBefore = function (frame) {
    const draw = renderer.getRenderObjectFunction(), { setRenderTarget } = renderer;
    renderer.setRenderTarget = function (...args) { renderer.setRenderTarget = setRenderTarget; renderer.setRenderObjectFunction(draw!); return setRenderTarget.apply(this, args); };
    try { return updateBefore.call(this, frame); } finally { renderer.setRenderTarget = setRenderTarget; }
  };
}

const sunny = new THREE.Vector3(0, 2.2, 2.05), fromCamera = uniform(new THREE.Vector3());
if (params.has('sun')) {
  const turn = uniform(new THREE.Matrix4()).onRenderUpdate((frame, self) => {
    const e = camera.matrixWorld.elements;
    (self as unknown as { value: THREE.Matrix4 }).value.makeTranslation(-e[12]!, -e[13]!, -e[14]!).multiply(frame.camera!.matrixWorld);
  });
  const off = turn.mul(vec4(positionView, 1)).xyz.sub(fromCamera);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.5), new THREE.MeshBasicNodeMaterial({ colorNode: length(off).lessThan(0.15).select(vec4(0.45, 0, 0.45, 1), vec4(0.05, 0.05, 0.05, 1)) }));
  wall.position.set(0, 2.2, 2.05);
  scene.add(wall);
}
if (params.has('lights')) {
  scene.remove(red, spinner);
  lamp.intensity = 0;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  wall.position.set(0, 1.6, -1);
  scene.add(wall);
  for (let i = -3; i <= 3; i++) {
    const light = new THREE.PointLight(0xff0000, 6, 0.9);
    light.position.set(i * 1.1, 1.6 + (i % 2) * 0.8, -0.6);
    scene.add(light);
  }
}

if (params.has('told')) {
  scene.remove(red);
  type Told = { value: THREE.Vector3 };
  const place = uniform(new THREE.Vector3()).onObjectUpdate(({ camera: c }, self) => { (self as unknown as Told).value.setFromMatrixPosition(c!.matrixWorld); });
  const apart = uniform(new THREE.Vector3()).onObjectUpdate(({ camera: c, object: o }, self) => { (self as unknown as Told).value.setFromMatrixPosition(c!.matrixWorld).sub(o!.position); });
  const here = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz;
  for (const [row, off] of [place.sub(cameraPosition), apart.sub(cameraPosition.sub(here))].entries()) for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicNodeMaterial({ colorNode: length(off).lessThan(0.002).select(vec4(0.6, 0, 0, 1), vec4(0.6, 0, 0.6, 1)) }));
    m.position.set(i * 0.25 - 0.9, 1.7 - row * 0.3, 1);
    scene.add(m);
  }
}

let table: (() => void) | null = null;
if (slant && builds) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: 0x406040 })), built: number[][] = [], mouse = new THREE.Raycaster();
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    Object.assign(slant, { left: -across(), right: across() });
    slant.updateProjectionMatrix();
  });
  renderer.domElement.addEventListener('click', (e) => {
    mouse.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), slant);
    const at = mouse.intersectObject(floor)[0]?.point;
    if (!at) return;
    built.push(at.toArray());
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0xd000d0 }));
    block.position.copy(at);
    scene.add(block);
  });
  Object.assign(window, { __built: built, __slant: slant });
}
if (params.has('table')) {
  scene.remove(red);
  const HIGH = 0.9, half = { type: THREE.HalfFloatType } as const, below = new THREE.PerspectiveCamera(), shown = new THREE.RenderTarget(640, 640, half), copy = new THREE.RenderTarget(320, 320, half);
  const thing = box(0xc000c0, 0, HIGH + 0.2, 1.5), top = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshBasicNodeMaterial());
  thing.scale.setScalar(0.4);
  thing.layers.set(5);
  below.layers.enable(5);
  const at = screenUV.flipX(), step = new THREE.MeshBasicNodeMaterial();
  step.fragmentNode = texture(shown.texture, screenUV);
  const quad = new THREE.QuadMesh(step);
  (top.material as THREE.MeshBasicNodeMaterial).colorNode = vec4(texture(shown.texture, at).r, 0, texture(copy.texture, at).b, 1);
  top.rotation.x = -Math.PI / 2;
  top.position.set(0, HIGH, 1.6);
  scene.add(top);
  table = () => { // as three.js's Reflector does it
    camera.updateMatrixWorld();
    const { elements: e } = camera.matrixWorld, up = new THREE.Vector3(e[4], -e[5]!, e[6]), ahead = new THREE.Vector3(-e[8]!, e[9]!, -e[10]!);
    below.position.set(e[12]!, 2 * HIGH - e[13]!, e[14]!);
    below.up.copy(up);
    below.lookAt(ahead.add(below.position));
    below.coordinateSystem = camera.coordinateSystem;
    (below as unknown as { _reversedDepth: boolean })._reversedDepth = camera.reversedDepth;
    below.updateMatrixWorld();
    below.projectionMatrix.copy(camera.projectionMatrix);
    const p = below.projectionMatrix.elements, plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HIGH).applyMatrix4(below.matrixWorldInverse), back = camera.reversedDepth;
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    clip.multiplyScalar(1 / clip.dot(new THREE.Vector4((Math.sign(clip.x) + p[8]!) / p[0]!, (Math.sign(clip.y) + p[9]!) / p[5]!, -1, ((back ? 0 : 1) + p[10]!) / p[14]!)));
    [p[2], p[6], p[10], p[14]] = back ? [-clip.x, -clip.y, -1 - clip.z, -clip.w] : [clip.x, clip.y, clip.z, clip.w];
    const was = top.visible;
    top.visible = false;
    renderer.setRenderTarget(shown);
    renderer.render(scene, below);
    renderer.setRenderTarget(copy);
    quad.render(renderer);
    renderer.setRenderTarget(null);
    top.visible = was;
  };
  Object.assign(window, { __real: () => { top.visible = false; thing.position.y = HIGH - 0.2; thing.layers.set(0); } });
}

let pipeline: THREE.RenderPipeline | null = null, early: (() => void) | null = null;
if (mode === 'pipeline' || mode === 'closed') {
  const world = pass(scene, slant ?? camera).getTextureNode();
  // Without the glow: in a smaller picture it is wider, and tints the red.
  const picture = params.has('pixels') ? rtt(world).load(ivec2(screenCoordinate.xy)) : params.has('blurred') ? gaussianBlur(world, vec2(1.7), 4, { resolutionScale: 0.25 }) : world.add(bloom(world, 0.3));
  if (params.has('early')) {
    const half = new THREE.RenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, depthBuffer: false }), before = pass(scene, camera), again = before.getTextureNode(), seldom = params.has('seldom');
    let count = 0;
    if (seldom) { const all = new THREE.Layers(); before.setLayers(all); camera.layers.enable(1); }
    const quad = new THREE.QuadMesh(new THREE.MeshBasicNodeMaterial({ fragmentNode: vec4(again.r.sub(again.g), 0, 0, 1) }));
    if (params.has('shaded')) for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicNodeMaterial({ colorNode: vec4(seldom ? texture(before.renderTarget.depthTexture!, screenUV).r.greaterThanEqual(0).select(1, 0) : texture(half.texture, screenUV.add(vec2(0.12, 0))).r, 0, 0, 1) }));
      if (seldom) m.layers.set(1);
      m.position.set((i % 5) * 0.3 - 0.6, 1.2 + Math.floor(i / 5) * 0.25, 0.4);
      scene.add(m);
    }
    early = () => { if (seldom && ++count % 20) return; renderer.setRenderTarget(half); quad.render(renderer); renderer.setRenderTarget(null); };
    const picture = seldom ? again.mul(0).add(world) : world; // it draws the shared one, too, after the boxes
    const other = world.r.sub(world.g).sub(texture(half.texture, screenUV).r).abs().greaterThan(0.1);
    pipeline = new THREE.RenderPipeline(renderer, other.select(vec4(0.8, 0, 0.8, 1), picture));
  } else if (params.has('clouds')) {
    const sky = new THREE.RenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, depthBuffer: false }), lens = uniform(camera.projectionMatrixInverse), stands = uniform(camera.matrixWorld);
    const quad = new THREE.QuadMesh(new THREE.MeshBasicNodeMaterial({ fragmentNode: Fn(() => {
      const ray = normalize(stands.mul(vec4(getViewPosition(screenUV, float(0.5), lens), 0)).xyz), to = vec3(0, 2.2, 1.8).sub(stands.mul(vec4(0, 0, 0, 1)).xyz);
      return vec4(length(to.sub(ray.mul(to.dot(ray)))).lessThan(0.2).and(to.dot(ray).greaterThan(0)).select(1, 0), 0, 0, 1);
    })() }));
    early = () => { renderer.setRenderTarget(sky); quad.render(renderer); renderer.setRenderTarget(null); };
    pipeline = new THREE.RenderPipeline(renderer, texture(sky.texture, screenUV).r.greaterThan(0.5).select(vec4(0.8, 0, 0.8, 1), world));
  } else if (params.has('dusk')) { // its left side is dark, as behind a list of results, until `__dusk(0)`
    const dusk = uniform(1), gain = uniform(Number(params.get('dusk') || 1)); // `&dusk=40`: a page with a strong exposure, where white stays white in the shade
    (window as unknown as { __dusk: (v: number) => void }).__dusk = (v) => { dusk.value = v; };
    pipeline = new THREE.RenderPipeline(renderer, vec4(picture.rgb.mul(gain).mul(float(1).sub(float(1).sub(smoothstep(0.3, 0.6, screenUV.x)).mul(0.93).mul(dusk))).div(gain.sub(1).mul(0.2).add(1)), 1));
  } else pipeline = new THREE.RenderPipeline(renderer, mode === 'closed' ? Fn(() => vec4(picture.rgb, world.a))() : picture);
}
const trail = uniform(0.98);
if (mode === 'motion') { // what moves on the screen is magenta
  const world = pass(scene, camera).setMRT(mrt({ output, velocity }));
  pipeline = new THREE.RenderPipeline(renderer, length(world.getTextureNode('velocity').xy).greaterThan(0.004).select(vec4(0.8, 0, 0.8, 1), world.getTextureNode()));
}
if (mode === 'trail') pipeline = new THREE.RenderPipeline(renderer, afterImage(pass(scene, camera).getTextureNode(), trail));
const copied = { projectionInverse: uniform(new THREE.Matrix4()), world: uniform(new THREE.Matrix4()), position: uniform(new THREE.Vector3()) };
if (mode === 'ball') {
  const world = pass(scene, camera).getTextureNode();
  pipeline = new THREE.RenderPipeline(renderer, Fn(() => {
    const ray = normalize(copied.world.mul(vec4(getViewPosition(screenUV, float(0.5), copied.projectionInverse), 0)).xyz);
    const to = uniform(new THREE.Vector3(0, 2.2, 1.8)).sub(copied.position);
    const miss = length(to.sub(ray.mul(to.dot(ray))));
    return miss.lessThan(0.2).and(to.dot(ray).greaterThan(0)).select(vec4(0.8, 0, 0.8, 1), world);
  })());
}
let steps: (() => void) | null = null;
if (mode === 'steps') {
  const half = { type: THREE.HalfFloatType } as const, flat = { ...half, depthBuffer: false } as const;
  // The buffer that three.js has for the picture of the canvas: some pages draw their world into it, and take what is in it for their own steps.
  const inner = params.has('inner') ? () => (renderer as unknown as { _getFrameBufferTarget(): THREE.RenderTarget })._getFrameBufferTarget() : null;
  const world = inner?.() ?? new THREE.RenderTarget(1, 1, half), pictures = [0, 1].map(() => new THREE.RenderTarget(1, 1, flat)), lights = [0, 1].map(() => new THREE.RenderTarget(1, 1, flat));
  const quad = (node: THREE.Node) => { const m = new THREE.MeshBasicNodeMaterial(); m.fragmentNode = node; return new THREE.QuadMesh(m); };
  // Where a far thing was in the last picture: the page works it out from its own camera.
  const now = new THREE.Matrix4(), was = new THREE.Matrix4(), turned = new THREE.Matrix4(), back = uniform(new THREE.Matrix4());
  const picture = texture(pictures[0]!.texture), before = texture(pictures[0]!.texture), light = texture(lights[0]!.texture), lightBefore = texture(lights[0]!.texture);
  const smooth = quad(Fn(() => {
    const clip = back.mul(vec4(uv().x.mul(2).sub(1), uv().y.mul(-2).add(1), 0.99, 1)).toVar();
    const there = clip.xy.div(clip.w).mul(vec2(0.5, -0.5)).add(0.5).toVar();
    const inside = there.x.greaterThan(0).and(there.x.lessThan(1)).and(there.y.greaterThan(0)).and(there.y.lessThan(1));
    return mix(texture(world.texture, uv()), before.sample(there), inside.select(0.9, 0));
  })());
  const measure = quad(Fn(() => lightBefore.sample(vec2(0.5)).add(0.2).min(1))());
  // Knows only lenses that look straight ahead, as pages do that march through fog by hand.
  const sight = { right: uniform(new THREE.Vector3()), up: uniform(new THREE.Vector3()), ahead: uniform(new THREE.Vector3()), from: uniform(new THREE.Vector3()), wide: uniform(new THREE.Vector2()) };
  const overBall = (colour: THREE.Node<'vec4'>) => {
    const at = uv().sub(0.5).mul(vec2(1, -1)).mul(sight.wide), ray = normalize(sight.ahead.add(sight.right.mul(at.x)).add(sight.up.mul(at.y)));
    const to = uniform(new THREE.Vector3(0, 2.2, 1.8)).sub(sight.from), miss = length(to.sub(ray.mul(to.dot(ray))));
    return miss.lessThan(0.2).and(to.dot(ray).greaterThan(0)).select(vec4(0.8, 0, 0.8, 1), colour);
  };
  const seen = (colour: THREE.Node<'vec4'>) => (params.has('ray') ? overBall(colour) : colour);
  const finish = quad(params.has('behind') ? picture.sample(uv()) : Fn(() => seen(vec4((params.has('pixels') ? picture.load(ivec2(screenCoordinate.xy)) : picture.sample(uv())).rgb.mul(light.sample(vec2(0.5)).r), 1)))());
  if (params.has('drop')) finish.material = quad(Fn(() => {
    const at = screenCoordinate.xy.div(screenSize).toVar(), off = at.sub(0.5).toVar();
    return length(off).lessThan(0.03).select(vec4(0, 1, 1, 1), vec4(picture.sample(at).rgb, 1));
  })()).material;
  let turn = 0;
  const limit = Number(params.get('limit') ?? Infinity);
  let sharp = 1;
  const size = () => {
    const { x, y } = params.has('tunes') ? { x: Math.round(innerWidth * sharp), y: Math.round(innerHeight * sharp) } : renderer.getDrawingBufferSize(new THREE.Vector2());
    if (params.has('tunes')) { renderer.setPixelRatio(1); renderer.setSize(x, y, false); }
    const share = Math.min(1, Math.max(0.5, Math.sqrt(limit / (x * y))));
    if (!inner) world.setSize(Math.round(x * share), Math.round(y * share));
    for (const t of pictures) t.setSize(x, y);
  };
  Object.assign(window, { __world: () => [world.width, world.height, pictures[0]!.width, pictures[0]!.height] });
  addEventListener('resize', size);
  size();
  const sheet = params.has('sheet') ? new THREE.QuadMesh(new THREE.MeshBasicNodeMaterial()) : null;
  const draw = (q: THREE.QuadMesh, to: THREE.RenderTarget | null) => { renderer.setRenderTarget(to); if (sheet) sheet.material = q.material; (sheet ?? q).render(renderer); };
  const pairs = params.has('pairs');
  let drawn = false;
  steps = () => {
    const w = window as unknown as { __tune?: number; __retune?: (n: number) => void };
    w.__retune ??= (n) => { sharp = n; size(); };
    if (w.__tune) { sharp = w.__tune; w.__tune = 0; size(); }
    if (pairs) {
      const { toneMapping } = renderer;
      renderer.toneMapping = THREE.NoToneMapping;
      draw(finish, null);
      renderer.toneMapping = toneMapping;
      if ((drawn = !drawn)) return;
    }
    was.copy(now);
    camera.matrixWorld.extractBasis(sight.right.value, sight.up.value, sight.ahead.value);
    sight.ahead.value.negate();
    sight.from.value.setFromMatrixPosition(camera.matrixWorld);
    const high = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    sight.wide.value.set(high * camera.aspect, high);
    now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    back.value.multiplyMatrices(was, turned.copy(now).invert());
    const { toneMapping } = renderer;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(inner?.() ?? world);
    renderer.render(scene, camera);
    before.value = pictures[turn]!.texture;
    lightBefore.value = lights[turn]!.texture;
    turn ^= 1;
    draw(smooth, pictures[turn]!);
    draw(measure, lights[turn]!);
    picture.value = pictures[turn]!.texture;
    light.value = lights[turn]!.texture;
    if (!pairs) draw(finish, null);
    renderer.toneMapping = toneMapping;
  };
}
if (mode === 'glass') { // the page keeps the size of its picture itself, 0.8 of its window, and its only step divides the number of a pixel by that; `&bend=0.2`: it bends the picture around its middle like a lens
  const world = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType }), res = uniform(new THREE.Vector2()), bend = uniform(Number(params.get('bend') ?? 0));
  const show = wgslFn(`fn show(p: vec2f, res: vec2f, bend: f32, src: texture_2d<f32>, s: sampler) -> vec4f {
    let raw = p / res - 0.5;
    return vec4f(textureSampleLevel(src, s, raw * (1.0 + bend * dot(raw, raw)) / (1.0 + bend * 0.5) + 0.5, 0.0).rgb, 1.0);
  }`);
  const picture = texture(world.texture), material = new THREE.MeshBasicNodeMaterial();
  material.fragmentNode = show({ p: screenCoordinate.xy, res, bend, src: picture, s: sampler(picture) });
  const quad = new THREE.QuadMesh(material), size = () => {
    const [w, h] = [innerWidth, innerHeight].map((n) => Math.round(n * 0.8)) as [number, number];
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    res.value.set(w, h);
    world.setSize(w, h);
  };
  // `&wide=1.45`: a cyan box is behind a wall of water, drawn before with a copy of the camera that sees so much more. What comes through near the
  // edges is from further out; magenta: from beyond that picture. `&wide=0`: the box itself, and no water.
  const more = Number(params.get('wide') ?? 0), beyond = new THREE.Scene(), far = new THREE.PerspectiveCamera(), through = uniform(new THREE.Matrix4()), under = new THREE.RenderTarget(1, 1);
  if (params.has('wide')) {
    const ball = box(0x00ffff, 3.4, 2.4, -5);
    if (more) {
      beyond.add(ball);
      const at = through.mul(vec4(positionWorld, 1)), raw = vec2(at.x.div(at.w), at.y.div(at.w).negate()).mul(0.5).add(0.5), off = raw.sub(0.5), uvs = raw.add(off.sign().mul(smoothstep(0.26, 0.3, off.abs())).mul(0.12));
      const water = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicNodeMaterial());
      water.material.colorNode = select(uvs.sub(0.5).abs().max(vec2(0, 0)).x.max(uvs.sub(0.5).abs().y).greaterThan(0.5), vec3(1, 0, 1), texture(under.texture, uvs).rgb);
      water.position.set(0, 1.6, -4);
      scene.add(water);
    }
  }
  addEventListener('resize', size);
  size();
  steps = () => {
    const { toneMapping } = renderer;
    renderer.toneMapping = THREE.NoToneMapping;
    if (more) {
      const { width, height } = world;
      if (under.width !== width || under.height !== height) under.setSize(width, height);
      far.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * more));
      Object.assign(far, { aspect: camera.aspect, near: 0.08, far: 200 });
      far.updateProjectionMatrix();
      far.position.copy(camera.position);
      far.quaternion.copy(camera.quaternion);
      far.updateMatrixWorld();
      through.value.multiplyMatrices(far.projectionMatrix, far.matrixWorldInverse);
      renderer.setRenderTarget(under);
      renderer.render(beyond, far);
    }
    renderer.setRenderTarget(world);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    quad.render(renderer);
    renderer.toneMapping = toneMapping;
  };
}
if (mode === 'window') { // a drop of water: the player's red box with a flat camera, and through the water under it a yellow one, with another camera
  const wide = 1600, high = 900, away = 1000, at: readonly [number, number] = params.has('start') ? [0, 0] : [440, -490], deep = new THREE.Scene(), top = new THREE.Scene();
  const thing = (color: number, size: number, x: number, z: number, to: THREE.Scene) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicNodeMaterial({ color })); m.position.set(at[0] + x, at[1], z); to.add(m); };
  const depth = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(high / 2 / away)), wide / high, 50, 9000), lens = new THREE.OrthographicCamera(-wide / 2, wide / 2, high / 2, -high / 2, 1, 20000);
  depth.position.set(...at, away);
  lens.position.set(...at, 2000);
  deep.background = new THREE.Color(0x000040);
  thing(0xa0a000, 500, 700, -2000, deep);
  thing(0xa00000, 200, -250, 0, top);
  for (let i = 0; i < 3; i++) thing(0x00a0a0, 40, 100 * i - 100, 0, top);
  const seen = new THREE.RenderTarget(1, 1), water = new THREE.MeshBasicNodeMaterial({ depthWrite: false });
  water.colorNode = texture(seen.texture, uv().sub(0.5).mul(1.02).add(0.5));
  const layer = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), water);
  layer.position.set(...at, -9000);
  layer.scale.set(wide * 1.02, high * 1.02, 1);
  top.add(layer);
  steps = () => {
    seen.setSize(Math.ceil(renderer.domElement.width / 2), Math.ceil(renderer.domElement.height / 2));
    renderer.setRenderTarget(seen);
    renderer.render(deep, depth);
    renderer.setRenderTarget(null);
    renderer.render(top, lens);
  };
  // Through the water and up to the land: a world of its own, with its own camera, drawn into the buffer that three.js has for the canvas. It is
  // made whenever that is asked for, also between two frames, and its last step goes on reading what was there then.
  (window as unknown as { __next(color: number, x: number): void }).__next = (color, x) => {
    const land = new THREE.Scene(), eye = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100), inner = () => (renderer as unknown as { _getFrameBufferTarget(): THREE.RenderTarget })._getFrameBufferTarget();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicNodeMaterial({ color }));
    land.background = new THREE.Color(0x000040);
    eye.position.set(x, 1.6, 0);
    box.position.set(x, 1.6, -3);
    land.add(box, ...[-1, 0, 1].map((i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicNodeMaterial({ color: 0x00a0a0 })); m.position.set(x + i, 0.6, -3); return m; }));
    const shown = new THREE.RenderPipeline(renderer, texture(inner().texture));
    steps = () => {
      renderer.setRenderTarget(inner());
      renderer.render(land, eye);
      renderer.setRenderTarget(null);
      shown.render();
    };
  };
}
if (mode === 'cards') { // a menu: a red picture and a magenta one stand under the page's cyan words, px by px, and a yellow box is far behind them. The camera carries them, or (&still) stands before them
  const world = new THREE.Scene(), high = innerHeight, away = high / 2 / Math.tan(THREE.MathUtils.degToRad(17)), lens = new THREE.PerspectiveCamera(34, innerWidth / high, 1, 60000), held = new THREE.Group();
  const thing = (color: number, w: number, h: number, x: number, y: number, z: number, to: THREE.Object3D) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicNodeMaterial({ color })); m.position.set(x - innerWidth / 2, high / 2 - y, z); to.add(m); };
  world.background = new THREE.Color(0x000040);
  world.add(lens, held);
  thing(0xa00000, 144, 60, 632, 400, 0, held);
  thing(0xa000a0, 144, 60, 632, 600, 0, held);
  for (let i = 0; i < 3; i++) thing(0x00a000, 20, 20, 300 + 40 * i, 600, 0, held);
  thing(0xa0a000, 500, 500, 1000, 300, -2000, world);
  lens.position.z = away;
  if (!params.has('still')) { lens.add(held); held.position.z = -away; lens.rotation.y = 0.05; }
  steps = () => { renderer.render(world, lens); };
}
// From the menu to a level, whenever it is asked for: a scene and a camera of its own, and the page finishes its picture itself. It makes the red
// box yellow on the way to the screen, by a buffer of its own and a square over the canvas (steps), or by a pipeline that draws the world, too.
Object.assign(window, { __level: (how: 'steps' | 'pipeline') => {
  const land = new THREE.Scene(), eye = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);
  land.background = new THREE.Color(0x000040);
  eye.position.set(0, 1.6, 0);
  const box = (size: number, color: number, x: number, y: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicNodeMaterial({ color })); m.position.set(x, y, -3); land.add(m); };
  box(0.6, 0xa00000, 0, 1.6);
  for (const x of [-1, 0, 1]) box(0.1, 0x202020, x, 0.6);
  if (how === 'pipeline') {
    const world = pass(land, eye), shown = new THREE.RenderPipeline(renderer, vec4(world.r, world.r, world.g, 1));
    steps = () => { shown.render(); };
    return;
  }
  const seen = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType }), look = texture(seen.texture), quad = new THREE.QuadMesh(new THREE.MeshBasicNodeMaterial({ colorNode: vec4(look.r, look.r, look.g, 1) }));
  steps = () => {
    seen.setSize(renderer.domElement.width, renderer.domElement.height);
    renderer.setRenderTarget(seen);
    renderer.render(land, eye);
    renderer.setRenderTarget(null);
    quad.render(renderer);
  };
} });
if (mode === 'closed') {
  scene.background = null;
  renderer.setClearColor(0, 0);
  renderer.domElement.style.backgroundColor = 'rgb(0, 255, 255)';
  camera.layers.set(3);
  scene.traverse((o) => o.layers.enable(3));
}
if (params.has('behind')) {
  scene.background = null;
  renderer.setClearColor(0, 0);
  renderer.domElement.style.backgroundColor = '';
  document.body.style.background = 'linear-gradient(rgb(0, 0, 255) 40%, rgb(0, 255, 0) 60%) no-repeat';
}

const director = params.get('camera') === 'copied' ? camera.clone() : null;

// A hero for the menu, in a scene and a picture of its own. The page begins to draw it later than its world.
const portrait = params.has('portrait') ? { scene: new THREE.Scene().add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())), camera: new THREE.PerspectiveCamera(), target: new THREE.RenderTarget(1280, 720) } : null;

const state = mountPage(params);
if (params.has('loads')) {
  const all = [...scene.children];
  scene.remove(...all);
  if (params.get('loads') === 'stars') scene.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 1.8, 1, 2, 0], 3)), new THREE.PointsMaterial()), new THREE.AmbientLight());
  mountTitle(params, () => { scene.add(...all); });
}
const flatCanvas = (id: string, width: number, height: number, style: string): HTMLCanvasElement => {
  const c = Object.assign(document.createElement('canvas'), { id, width, height });
  c.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;' + style;
  document.body.append(c);
  return c;
};
if (params.has('studio')) document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;background:#024"></div>');
const studio = params.has('studio') ? flatCanvas('studio', innerWidth, innerHeight, 'width:100vw;height:100vh') : null;
const over = document.querySelector('.selected')?.parentElement;
if (studio && over) document.body.append(over); // its words are in that window
const icon = params.has('icon') ? { scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(-3, 3, 2, -2, 0.1, 10), to: flatCanvas('icon', 96, 32, ''), whole: flatCanvas('whole', innerWidth, innerHeight, 'width:100vw;height:100vh;opacity:0') } : null;
if (icon) {
  icon.scene.background = new THREE.Color(0x00ff00);
  const square = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicNodeMaterial({ color: 0x00ffff }));
  square.position.set(-2, 1, -5); // the left upper corner
  icon.scene.add(square);
}
// It draws its scene without its pipeline first, to get the shaders ready.
state.warming = params.has('warm');
const warm = new THREE.RenderTarget(innerWidth, innerHeight);
const puddles = params.has('puddles') ? { camera: new THREE.PerspectiveCamera(142, 1, 0.3, 700), target: new THREE.RenderTarget(1536, 1536) } : null;
const wet = params.has('wet') ? { scene: new THREE.Scene(), target: new THREE.RenderTarget(innerWidth, innerHeight) } : null;
// About as heavy as the world: what it shows is most of that.
if (wet) for (let i = 0; i < 5; i++) wet.scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicNodeMaterial({ color: 0x004000 })));
// While it loads, the page draws nothing, but gets the next scene ready between frames.
state.worlds = 0;
scene.onBeforeRender = () => { state.worlds!++; };
state.prepare = () => { pipeline?.render(); };
state.trail = (much: number) => { trail.value = much; };
/** A mark on the red thing, where the page's own camera sees it, and a bar that stays in its place. */
const target = params.get('instruments') === 'mark' ? box(0xc00000, 0, 1.6, -60) : null;
let signs: GPURenderPipeline[] | null = null, turns = !!target;
if (target) { scene.remove(red, spinner); target.scale.setScalar(12); Object.assign(window, { __still: () => { turns = false; } }); }
function marks(at: THREE.Vector3): void {
  const { device, context } = renderer.backend as unknown as { device: GPUDevice; context: GPUCanvasContext };
  if (!signs) {
    const module = device.createShaderModule({ code: `@vertex fn at(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 2.0 - 1.0, f32(i >> 1u) * 2.0 - 1.0, 0.0, 1.0); }
      @fragment fn mark() -> @location(0) vec4f { return vec4f(1.0, 0.0, 1.0, 1.0); }
      @fragment fn bar() -> @location(0) vec4f { return vec4f(0.0, 1.0, 1.0, 1.0); }` });
    signs = ['mark', 'bar'].map((entryPoint) => device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'at' }, fragment: { module, entryPoint, targets: [{ format: navigator.gpu.getPreferredCanvasFormat() }] }, primitive: { topology: 'triangle-strip' } }));
  }
  const surface = context.getCurrentTexture(), { width: w, height: h } = surface, encoder = device.createCommandEncoder();
  const draw = encoder.beginRenderPass({ colorAttachments: [{ view: surface.createView(), loadOp: 'load', storeOp: 'store' }] }), size = h * 0.03, p = at.clone().project(camera);
  const put = (i: number, x: number, y: number, a: number, b: number) => { if (x < 0 || y < 0 || x + a > w || y + b > h) return; draw.setViewport(x, y, a, b, 0, 1); draw.setPipeline(signs![i]!); draw.draw(4); };
  put(0, ((p.x + 1) / 2) * w - size / 2, ((1 - p.y) / 2) * h - size / 2, size, size);
  put(1, w * 0.02, h * 0.8, w * 0.1, h * 0.08);
  draw.end();
  const commands = [encoder.finish()];
  queueMicrotask(() => device.queue.submit(commands));
}
/** A magenta bar over the finished picture, drawn without three.js. */
let bar: GPURenderPipeline | null = null;
function instruments(): void {
  if ((window as unknown as { __noInstruments?: boolean }).__noInstruments) return;
  const { device, context } = renderer.backend as unknown as { device: GPUDevice; context: GPUCanvasContext };
  if (!bar) {
    const module = device.createShaderModule({ code: `@vertex fn at(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 0.4 - 0.2, 0.3 + f32(i >> 1u) * 0.2, 0.0, 1.0); }
      @fragment fn colour() -> @location(0) vec4f { return vec4f(1.0, 0.0, 1.0, 1.0); }` });
    bar = device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'at' }, fragment: { module, entryPoint: 'colour', targets: [{ format: navigator.gpu.getPreferredCanvasFormat() }] }, primitive: { topology: 'triangle-strip' } });
  }
  const encoder = device.createCommandEncoder(), pass = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'load', storeOp: 'store' }] });
  pass.setPipeline(bar);
  pass.draw(4);
  pass.end();
  const commands = [encoder.finish()];
  if (params.get('instruments') === 'late') queueMicrotask(() => device.queue.submit(commands)); else device.queue.submit(commands);
}

function frame(time?: number): void {
  state.frames++;
  if (typeof time !== 'number') state.events.push('a frame without a time');
  if (params.get('pad') !== 'off') readPad(state);
  if (state.loading) return;
  spinner.rotation.y += 0.02;
  if (turns) camera.rotation.y = 0.22 * Math.sin(performance.now() / 700);
  if (director) camera.copy(director, false);
  camera.updateMatrixWorld();
  fromCamera.value.copy(sunny).sub(camera.getWorldPosition(new THREE.Vector3()));
  copied.projectionInverse.value.copy(camera.projectionMatrixInverse);
  copied.world.value.copy(camera.matrixWorld);
  camera.getWorldPosition(copied.position.value);
  if (portrait && state.portrait) {
    renderer.setRenderTarget(portrait.target);
    renderer.render(portrait.scene, portrait.camera);
    renderer.setRenderTarget(null);
  }
  if (puddles) {
    const { camera: up, target } = puddles, { x, y, z } = camera.position;
    up.up.set(0, 0, -1); up.position.set(x, y + 0.5, z); up.lookAt(x, y + 1.5, z);
    renderer.setRenderTarget(target); renderer.render(scene, up); renderer.setRenderTarget(null);
  }
  table?.();
  if (wet) { renderer.setRenderTarget(wet.target); renderer.render(wet.scene, camera); renderer.setRenderTarget(null); }
  if (studio) { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight, false); } // in every frame
  if (icon) {
    const { scene: small, camera: straight, to, whole } = icon, { toneMapping } = renderer, c = renderer.domElement;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setSize(96, 64, false);
    renderer.render(small, straight);
    to.getContext('2d')!.drawImage(c, 0, 0, 48, 32, 0, 0, 48, 32); // the left upper quarter
    renderer.setSize(48, 32, false);
    renderer.render(small, straight);
    to.getContext('2d')!.drawImage(c, 48, 0); // and all of it, half as large
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.toneMapping = toneMapping;
    whole.getContext('2d')!.clearRect(0, 0, whole.width, whole.height);
    whole.getContext('2d')!.drawImage(c, 0, 0);
  }
  if (state.warming) { renderer.setRenderTarget(params.get('warm') === 'target' ? warm : null); renderer.render(scene, camera); renderer.setRenderTarget(null); }
  else if (pipeline) { early?.(); pipeline.render(); }
  else if (steps) steps();
  else renderer.render(scene, slant ?? camera);
  if (target) marks(target.position); else if (params.has('instruments')) instruments();
  if (studio) { const to = studio.getContext('2d')!; to.clearRect(0, 0, studio.width, studio.height); to.drawImage(renderer.domElement, 0, 0, studio.width, studio.height); }
}

await renderer.init();
if (params.get('aside') === 'always') {
  type Build = (o: object, promises?: Array<Promise<void>> | null) => void;
  const r = renderer as unknown as { backend: { createRenderPipeline: Build }; _renderObjectDirect(...a: unknown[]): void };
  const build = r.backend.createRenderPipeline.bind(r.backend), draw = r._renderObjectDirect.bind(r);
  r.backend.createRenderPipeline = (o) => { build(o, []); };
  r._renderObjectDirect = (...a) => { try { draw(...a); } catch { /* it waits for its own */ } };
} else if (params.has('aside')) {
  const list = (renderer as unknown as { _pipelines: { updateForRender(o: object): void; getForRender(o: object, promises: Array<Promise<void>>): void } })._pipelines;
  list.updateForRender = (o) => { list.getForRender(o, []); };
}
if (params.has('late')) {
  type Draw = (o: object, scene: object, camera: object, geometry: object, material: object, group: null, lights: object, clipping: null, pass: null) => void;
  interface Context { camera: THREE.Camera }
  const r = renderer as unknown as { backend: { finishRender(c: Context): void }; _currentRenderContext: Context; _currentRenderObjectFunction: Draw; lighting: object; _renderLists: { get(s: object, c: object, l: object): { lightsNode: object } } };
  const end = r.backend.finishRender, last = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicNodeMaterial({ color: 0xff00ff }));
  last.position.set(0.8, 1.6, 0.6);
  last.updateMatrixWorld();
  r.backend.finishRender = function (c) {
    if (c === r._currentRenderContext && c.camera === camera) r._currentRenderObjectFunction(last, scene, camera, last.geometry, last.material, null, r._renderLists.get(scene, camera, r.lighting).lightsNode, null, null);
    end.call(this, c);
  };
}
if (params.has('listed')) {
  renderer.render = () => {};
  frame(0);
  delete (renderer as Partial<THREE.WebGPURenderer>).render;
}
state.pauseLoop = () => { const loop = renderer.getAnimationLoop(); void renderer.setAnimationLoop(null); void renderer.setAnimationLoop(loop); };
if (params.has('rebuilds') && pipeline) {
  const { outputNode } = pipeline, half = new THREE.Mesh(new THREE.BoxGeometry(50, 50, 50), new THREE.MeshBasicMaterial({ color: 0xff00ff, side: THREE.BackSide }));
  state.rebuild = (on) => {
    if (on) void renderer.setAnimationLoop(null);
    pipeline!.outputNode = on ? vec4(0.8, 0, 0.8, 1) : outputNode;
    pipeline!.needsUpdate = true;
    if (on) scene.add(half); else { scene.remove(half); void renderer.setAnimationLoop(frame); }
  };
}
if (mode === 'animloop' || params.has('rebuilds')) void renderer.setAnimationLoop(frame);
else {
  const tick = (time: number) => { requestAnimationFrame(tick); frame(time); };
  requestAnimationFrame(tick);
}
if (mode === 'r3f') {
  const xr = renderer.xr as unknown as THREE.EventDispatcher<{ sessionstart: object; sessionend: object }> & { setAnimationLoop(f: ((time: number) => void) | null): void };
  xr.addEventListener('sessionstart', () => xr.setAnimationLoop(frame));
  xr.addEventListener('sessionend', () => xr.setAnimationLoop(null));
}
