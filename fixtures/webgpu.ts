// Test scene on WebGPURenderer.
//   ?mode=raf | animloop | pipeline | closed | r3f | ball | steps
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
//   ?tunes                              with steps: the page works its size out from its window, and does it again in the frame after `__tune = <pixels to a px>`, or at once on `__retune(<pixels to a px>)`
//   ?pixels                             the last step of the pipeline, or of the steps, takes its picture pixel by pixel, as sharpening does
//   ?blurred                            with a pipeline: a narrow lens, and the whole picture is blurred, as pages do with what is far
//   ?hardware                           no tone mapping and no antialiasing, and the canvas itself makes sRGB out of the page's linear colours
//   ?lights=plain | clustered           red lights along a white wall, sorted by three.js into the parts of the picture they reach, or not
//   ?wet                                before its pipeline the page draws what a wet street shows: a scene of its own, with the player's camera
//   ?puddles                            before its pipeline the page draws what puddles show: the world straight above the player, into a large square
//   ?mirror                             a large mirror ahead shows a yellow box that stands behind the player
//   ?told                               rows of boxes, each told by the page where the camera is: upper row all the same, lower row how far it is
//                                       from that box. Magenta: that is not where the camera of the picture is
//   ?webgl                              WebGPURenderer without WebGPU
import * as THREE from 'three/webgpu';
import { Fn, cameraPosition, float, getViewPosition, ivec2, length, mix, modelWorldMatrix, mrt, normalize, output, velocity, pass, positionView, reflector, rtt, screenCoordinate, screenSize, screenUV, texture, uniform, uv, vec2, vec4 } from 'three/tsl';
import { afterImage } from 'three/examples/jsm/tsl/display/AfterImageNode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/examples/jsm/tsl/display/GaussianBlurNode.js';
import { ClusteredLighting } from 'three/examples/jsm/lighting/ClusteredLighting.js';
import { mountPage, readPad } from './page';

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
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4060a0);
const camera = new THREE.PerspectiveCamera(params.has('blurred') ? 25 : 70, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 1.6, 3);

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
// A page's own answer to "is it in the picture?", from the planes. The purple one is always beside it.
if (params.has('planes')) {
  const own = (m: THREE.Mesh) => {
    const place = new THREE.Vector3();
    m.intersectsFrustum = ({ planes: [...planes] }: THREE.Frustum) => planes.every((p) => p.distanceToPoint(m.getWorldPosition(place)) > -0.5);
  };
  own(red);
  own(box(0xc000c0, 0, 1.6, 40));
}
if (params.has('behind')) box(0x000020, 0, 1.6, 0.2).scale.set(8, 8, 1); // a dark wall behind the red one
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
  type Mirrored = { updateBefore(frame: unknown): unknown };
  const base = (mirrored as unknown as { _reflectorBaseNode: Mirrored })._reflectorBaseNode, { updateBefore } = base;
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

let pipeline: THREE.RenderPipeline | null = null;
if (mode === 'pipeline' || mode === 'closed') {
  const world = pass(scene, camera).getTextureNode();
  // Without the glow: in a smaller picture it is wider, and tints the red.
  const picture = params.has('pixels') ? rtt(world).load(ivec2(screenCoordinate.xy)) : params.has('blurred') ? gaussianBlur(world, vec2(1.7), 4, { resolutionScale: 0.25 }) : world.add(bloom(world, 0.3));
  pipeline = new THREE.RenderPipeline(renderer, mode === 'closed' ? Fn(() => vec4(picture.rgb, world.a))() : picture);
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
  const world = new THREE.RenderTarget(1, 1, half), pictures = [0, 1].map(() => new THREE.RenderTarget(1, 1, flat)), lights = [0, 1].map(() => new THREE.RenderTarget(1, 1, flat));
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
  const finish = quad(Fn(() => seen(vec4((params.has('pixels') ? picture.load(ivec2(screenCoordinate.xy)) : picture.sample(uv())).rgb.mul(light.sample(vec2(0.5)).r), 1)))());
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
    world.setSize(Math.round(x * share), Math.round(y * share));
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
    renderer.setRenderTarget(world);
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
if (mode === 'closed') {
  scene.background = null;
  renderer.setClearColor(0, 0);
  renderer.domElement.style.backgroundColor = 'rgb(0, 255, 255)';
  camera.layers.set(3);
  scene.traverse((o) => o.layers.enable(3));
}

const director = params.get('camera') === 'copied' ? camera.clone() : null;

// A hero for the menu, in a scene and a picture of its own. The page begins to draw it later than its world.
const portrait = params.has('portrait') ? { scene: new THREE.Scene().add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())), camera: new THREE.PerspectiveCamera(), target: new THREE.RenderTarget(1280, 720) } : null;

const state = mountPage(params);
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
function frame(time?: number): void {
  state.frames++;
  if (typeof time !== 'number') state.events.push('a frame without a time');
  readPad(state);
  if (state.loading) return;
  spinner.rotation.y += 0.02;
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
  if (wet) { renderer.setRenderTarget(wet.target); renderer.render(wet.scene, camera); renderer.setRenderTarget(null); }
  if (state.warming) { renderer.setRenderTarget(params.get('warm') === 'target' ? warm : null); renderer.render(scene, camera); renderer.setRenderTarget(null); }
  else if (pipeline) pipeline.render();
  else if (steps) steps();
  else renderer.render(scene, camera);
}

await renderer.init();
if (mode === 'animloop') void renderer.setAnimationLoop(frame);
else {
  const tick = (time: number) => { requestAnimationFrame(tick); frame(time); };
  requestAnimationFrame(tick);
}
if (mode === 'r3f') {
  const xr = renderer.xr as unknown as THREE.EventDispatcher<{ sessionstart: object; sessionend: object }> & { setAnimationLoop(f: ((time: number) => void) | null): void };
  xr.addEventListener('sessionstart', () => xr.setAnimationLoop(frame));
  xr.addEventListener('sessionend', () => xr.setAnimationLoop(null));
}
