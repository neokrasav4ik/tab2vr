// Test scene that behaves like a typical three.js game.
//   ?mode=raf | animloop | composer | normals | hdr | water | layers | r3f | game   how it draws its frames (hdr: a reflection, an HDR buffer, its own final shader;
//                                               normals: composer, which draws the world once more in the colours of its normals, as for ambient occlusion;
//                                               water: hdr, and before it the scene is drawn for a shader to read, from a camera in a boat;
//                                               layers: the world in two parts, by layers;
//                                               shooter: game, looks around with the mouse only, holds a magenta box, draws every 3rd frame when it has no mouse;
//                                               game: composer, moves by the time of the frame, follows the window's size, HTML mark on the red box)
//                                               cockpit: the view from a car: the world, and the car around the driver in a scene of its own with a second camera
//                                               near its zero point; a lamp's view of a heavier world goes into a larger buffer; it follows the window only after a while)
//                                               two: two worlds in one picture, drawn one after the other: a yellow box at the right first, then a red one at the left, with depth of its own)
//   ?how=hide | take | move | camera | count | number | clip | scenes | cameras | turns | over   two: by what the page tells them apart: it hides one of them, takes it out of the scene,
//                                               moves it away, looks from another place, counts its copies, tells the shader, cuts it off, has a scene or a camera for each,
//                                               or draws the yellow one in every other frame only, into a buffer that it keeps
//                                               over: the yellow world hangs upside down, 60 m above
//   ?later=on                          cockpit: draws a magenta box into the buffer of the world afterwards, behind a pane that shows a copy of what is there so far
//   ?glow=on                            cockpit: things whose shader takes the root of what is zero at their edges, and a glow of the page's own: it makes
//                                               the picture small, smears it widely, and adds it to the buffer of the world,
//                                               where the red at the bottom gets below zero
//   ?hands=move                        cockpit: every other second the driver's hands move, and the page draws how fast with the camera of the car
//   ?samples=4                         composer, normals, game, shooter: its buffer has several samples to a pixel; hdr: what the river shows has
//   ?wall=6                            a grey wall across the world, so many units ahead of where it begins
//   ?mirror=off                       without the small mirror that all worlds here have
//   ?mirror=looks                      hdr: its player looks up, and the camera of the reflection down as steeply: it asks the player's where it looks
//   ?bend=<n>                          cockpit: bends its finished picture like a lens
//   ?reversed                          any: the depth buffer the other way round, as games with far views ask for
//   ?reversed=draw                     raf, composer: the same, but the page turns it round itself, for its draws of the world only
//   ?reversed=world                    raf, composer: asked for from three.js, and turned back for everything but the draws of the world
//   ?stops                             raf, composer: the page's own loop stands still while three.js says that a headset is on
//   ?lamps=glow|plain                  finish=canvas: two bright green lamps, and the page puts light around them, or only makes them bright
//   ?finish=canvas                     any: three.js draws a dark picture to a canvas that nobody sees, and the page makes it bright on another one
//   ?copy=canvas | <n>                 cockpit: copies as many pixels from the canvas of three.js as it has asked for, and like WebGPU fails when there are fewer;
//                                               <n>: when they are more than n high. It asks for its next frame at the end of each
//   ?matrices=own                     shooter: composes the cameras' matrices itself, places the held box's camera from its own numbers,
//                                               and takes a frame without any time for a whole step
//   ?matrices=world                   any: writes where its camera is in the world itself, and switches three.js's own calculation off
//   ?lays=hud                         hdr: its last step lays a HUD over the picture, from a canvas that is nowhere in the page
//   ?hud=off                          no magenta mark of a HUD in the corner: tab2vr hangs it before the player, wherever he looks
//   ?matrices=late                    any: updates its camera before it places it for the frame
//   ?matrices=walk                    the same, and it takes a step in each frame
//   ?culls=early                      game: draws only what its camera would see where it stood in the last frame, and asks for that place before it moves
//   ?cap                              any: a blue box stands on the red one, so that up and down are not alike
//   ?face                             raf: a portrait for a button, drawn in a corner of the canvas before the world, and copied into a flat canvas
//   ?photo                            any: a buffer for a photo, that the test draws in
//   ?lod=<n>                          any: from n units away the thing at the left is a yellow ball instead of a light blue box (THREE.LOD)
//   ?hand=apart                       shooter: the held box is in a scene of its own, around a camera that never moves
//   ?hand=over                        raf: the held box is a second scene that is drawn over the world, both straight to the screen
//   ?hand=layer                       raf: the held box is there once window.__armed is set, drawn into a buffer of its own that is laid over the world
//   ?hand=range                       the same, but it keeps the depth of the world and has the nearest part of the depth for itself (gl.depthRange)
//   ?hand=apart&hang=on                shooter: the held box hangs on that camera, too
//   ?hand=hung                        shooter: the held box is light blue and hangs on the camera itself
//   ?behind=2                         shooter: seen from behind its hero, so many units away
//   ?pause=still                      shooter: without the mouse it draws nothing until its window changes
//   ?size=container                   game: takes its size from the element around its canvas, and once more from the renderer before it draws;
//                                               draws the world into a buffer with a depth texture, which its own shader reads before that
//   ?pad=off | keys                     never asks for a gamepad; keys: asks, but its pause is only on the keyboard
//   ?sun=angle | project                composer: draws a glare around its sun, and works out where that is on the screen by the angle of its lens, or asks three.js
//   ?blur=on                            composer: smears its picture by how far each point has moved since the last frame
//   ?spot=on                            composer: its last step draws a cyan spot in the middle of the picture
//   ?spot=drops                         the same out of drops on the glass, which it draws into a small buffer of their own first
//   ?corners                            composer: the player stands before the corner of a room, and a step looks around each point for what stands before it,
//                                       by the depth alone, as shadows in corners do. Magenta: a lot does, which is so along the corner and nowhere else
//   ?shine=live                         raf: a metal ball shows what is around it now, and is drawn before all else
//   ?mask=on                            composer: paints what is inside of a ball in front of the player magenta, by way of the stencil
//   ?inset=map | mirror                 raf, composer: its world once more in a corner of its picture, before magenta: with a camera above, or one that looks back
//   ?wipes                              … and it wipes that corner itself
//   ?call=on | resized                  composer: a world of its own, all magenta, over an HTML element high on the right: it asks for the place of that in every
//                                               frame. resized: and it sets the size of its canvas by its window, in a frame, whenever it has another one
//   ?flat=on | corner                   raf: draws two marks over its world with a flat camera, sprites without a mesh; corner: only into a small part of its picture
//   ?slant=on | up | map                raf, composer: a camera without perspective shows its world, at a slant from the side; up: straight ahead, as gauges are drawn; map: straight down
//   ?slant=build                       raf: such a world with flat ground, whose camera takes the shape of the window again whenever that changes; a click puts a cyan
//                                               block where the mouse is, and window.__built has the places
//   ?trail=on                           composer: what has been seen fades out over the next frames
//   ?drive=walk | steps | car | plane | board | above | range     game: W, A, S and D walk, drive a car, or steer what flies by itself
//   ?cull=own                           looks up, and leaves out the red box itself when that is not in view
//   ?behind=sky | picture | dark | solid    any: the canvas can be seen through, and the page has a sky, a picture or only black behind it; solid: a world with a background of its own over the sky
//   ?flash=on                           the red box is there in every other frame only, like the flash of a shot
//   ?asks=eye                           before every second draw it asks the camera it gets where that looks
//   ?leaves=<n>                         leaves out every n-th frame, as a page does that keeps to less than the screen shows
//   ?steps=<n>                          with matrices=ahead: goes in steps, n of them in a second, as many as fit into the time gone by
//   ?pace=<m/s>                         with matrices=ahead: how fast it goes
//   ?own=plane                          hdr, with matrices=ahead: what the player steers is in a scene of its own and goes with the camera; `__gaps` is how far from it that is in each draw
//   ?every=<ms>                         keeps to that long between its frames, and does nothing when it is asked sooner
//   ?due=<ms>                           has a frame due each so many ms, and leaves out those that come sooner: 5 of 6 on a headset with 72
//   ?ui=menu | hud | form | list | column | tools | named | broad | icons | result | map | canvas | eye-hud | picture | dash | beside | closed      HTML interface over the canvas
//   ?loads                              any: nothing is in its world until the event fixture:loaded; =stars | nothing: a title with START over points, or over nothing at all
//   ?haze                              any: has put its own haze into the pieces that three.js makes every shader from
//   ?managed                           any: colours are worked out as light, as react-three-fiber had it with older versions, and a box is all fog in the colour of the background
//   ?shadows=switch                    any: a lamp with shadows; the events shadows-off and shadows-on switch them as a page does that finds itself slow, shadows-rest leaves their maps
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { AfterimagePass } from 'three/examples/jsm/postprocessing/AfterimagePass.js';
import { ClearMaskPass, MaskPass } from 'three/examples/jsm/postprocessing/MaskPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mountPage, mountTitle, readPad } from './page';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') ?? 'raf';
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: params.has('behind'), reversedDepthBuffer: params.has('reversed') && params.get('reversed') !== 'draw' });
const { min: kept } = Math;
if (params.has('managed')) { // before the first colour
  Object.assign(THREE.ColorManagement, { enabled: true });
  if (Number(THREE.REVISION) < 152) Object.assign(renderer, { outputEncoding: 3001 });
}
renderer.setSize(innerWidth, innerHeight);
const container = params.get('size') === 'container' ? document.createElement('div') : null;
if (container) container.style.cssText = 'position:fixed;inset:0';
const finished = params.get('finish') === 'canvas' ? document.createElement('canvas') : null;
if (finished) Object.assign(finished, { width: innerWidth, height: innerHeight });
document.body.append(finished ?? container ?? renderer.domElement);
const finish = finished?.getContext('2d', { alpha: false });
if (finish) finish.filter = 'brightness(4)';
container?.append(renderer.domElement);

if (params.has('haze')) Object.assign(THREE.ShaderChunk, { fog_fragment: 'gl_FragColor.rgb *= 0.25;' });
const scene = new THREE.Scene();
scene.background = new THREE.Color(finished ? 0x101828 : 0x4060a0);
if (params.has('managed')) {
  scene.fog = new THREE.Fog(0x4060a0, 0.1, 0.2);
  const cloud = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
  cloud.position.set(0, 2.6, 0);
  scene.add(cloud);
}
if (params.has('lamps')) for (const x of [-1.2, 1.2]) {
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), new THREE.MeshBasicMaterial({ color: 0x20ff20 }));
  lamp.position.set(x, 2.3, 0);
  scene.add(lamp);
}
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 100);
const above = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 50), aside = new THREE.WebGLRenderTarget(128, 128); // a map of the world, for a page that waits
above.position.y = 20;
above.lookAt(0, 0, 0);
camera.position.set(0, 1.6, 3);
let foot = 0.05;
const builds = params.get('slant') === 'build', tall = builds ? 8 : 2, slant = params.has('slant') ? new THREE.OrthographicCamera((-tall * innerWidth) / innerHeight / 2, (tall * innerWidth) / innerHeight / 2, tall / 2, -tall / 2, 0.1, 60) : null;
if (slant) {
  const how = params.get('slant');
  if (how === 'map') slant.up.set(0, 0, -1);
  slant.position.set(how === 'on' ? 8 : 0, how === 'up' ? 1.6 : 11.6, how === 'map' ? 1.8 : 11.8);
  if (builds) slant.position.set(8, 10, 11.8);
  slant.lookAt(0, builds ? 0 : 1.6, 1.8);
}
if (slant && builds) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: 0x406040 })), built: number[][] = [], mouse = new THREE.Raycaster();
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    const half = (tall * innerWidth) / innerHeight / 2;
    Object.assign(slant, { left: -half, right: half });
    slant.updateProjectionMatrix();
  });
  renderer.domElement.addEventListener('click', (e) => {
    mouse.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), slant);
    const at = mouse.intersectObject(floor)[0]?.point;
    if (!at) return;
    scene.worldToLocal(at);
    built.push(at.toArray());
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0x00ffff }));
    block.position.copy(at);
    scene.add(block);
  });
  Object.assign(window, { __built: built, __slant: slant });
}
if (params.has('dots')) { // a point beside a plane of about the same width: of three.js, or of the page's own shader with a number for this window or with the height of the picture
  const kind = params.get('dots'), height = { value: 0 }, size = new THREE.Vector2();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0xffff00, toneMapped: false }));
  plane.position.set(0, 2.35, 0.5);
  const own = kind === 'height' ? '0.15 * height * projectionMatrix[1][1]' : (0.15 * innerHeight / Math.tan(35 * Math.PI / 180)).toFixed(1);
  const dot = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([0.6, 2.35, 0.5]), 3)), kind === 'three' ? new THREE.PointsMaterial({ color: 0x00ffff, size: 0.4, toneMapped: false })
    : new THREE.ShaderMaterial({ uniforms: { height }, vertexShader: `uniform float height; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = ${own} / -p.z; gl_Position = projectionMatrix * p; }`, fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 1.0, 1.0, 1.0); }' }));
  dot.onBeforeRender = () => { height.value = renderer.getDrawingBufferSize(size).y; };
  scene.add(plane, dot);
  if (params.has('opens')) { // the page sees as much to the sides in a narrow picture as in a wide one
    const open = () => {
      requestAnimationFrame(open);
      const by = Math.max(1, 16 / 9 / camera.aspect), fov = (Math.atan(Math.tan((35 * Math.PI) / 180) * by) * 360) / Math.PI;
      if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    };
    requestAnimationFrame(open);
  }
  if (params.has('dotmap')) { // the same shader leaves a mark in a square map, which has its own size and lens
    const map = new THREE.WebGLRenderTarget(128, 128), marks = new THREE.Scene(), over = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10), px = new Uint8Array(128 * 128 * 4), page = window as { __mark?: number };
    const mark = new THREE.Points(dot.geometry.clone(), dot.material);
    mark.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -9]), 3));
    mark.frustumCulled = false;
    marks.add(mark);
    const tick = () => {
      requestAnimationFrame(tick);
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(map);
      renderer.clear();
      renderer.render(marks, over);
      renderer.readRenderTargetPixels(map, 0, 0, 128, 128, px);
      renderer.setRenderTarget(was);
      page.__mark = px.filter((v, i) => i % 4 === 1 && v > 180).length;
    };
    requestAnimationFrame(tick);
  }
}
scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, finished ? (mode === 'raf' && Number(THREE.REVISION) >= 152 ? 0.15 : mode === 'raf' ? 0.6 : 1) : 3)); // the others leave out the curve of the screen, which makes them darker

const box = (color: number, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color }));
  m.position.set(x, y, z);
  scene.add(m);
  return m;
};
// Red is straight ahead and close: its position differs between the eyes.
const red = box(0xff0000, 0, 1.6, 1.8);
const spinner = box(0x00ff00, -1.5, 1.6, 0);
// Yellow is behind the player: visible only after turning the head.
box(0xffff00, 0, 1.6, 4.5);
if (params.has('wall')) box(0x808080, 0, 1.6, -Number(params.get('wall'))).scale.set(60, 40, 1);
if (params.has('cap')) box(0x0000ff, 0, 2.1, 1.8);
// The portrait for a button: red with a blue hat, drawn in the upper left corner of the page's canvas before the world, and copied from there.
const face: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; copy: CanvasRenderingContext2D; drawn?: (() => void) | undefined } | null = params.has('face') ? { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(40, 1, 0.1, 10), copy: Object.assign(document.createElement('canvas'), { id: 'face', width: 200, height: 200 }).getContext('2d')! } : null;
if (face) {
  Object.assign(window, { __face: face });
  const part = (color: number, x: number, y: number, size: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial({ color })); m.position.set(x, y, -4); face.scene.add(m); };
  part(0xff0000, 0, -0.3, 1);
  part(0x0000ff, 0.3, 0.5, 0.4);
}
function drawFace({ scene: head, camera: eye, copy }: NonNullable<typeof face>): void {
  renderer.autoClear = false;
  renderer.setClearAlpha(0);
  renderer.clear();
  renderer.setViewport(0, innerHeight - 200, 200, 200);
  renderer.render(head, eye);
  copy.clearRect(0, 0, 200, 200);
  copy.drawImage(renderer.domElement, 0, 0);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
  renderer.setClearAlpha(1);
  renderer.autoClear = true;
  const { drawn } = face!;
  face!.drawn = undefined;
  drawn!();
}
if (params.has('photo')) Object.assign(window, { __photo: new THREE.WebGLRenderTarget(320, 180) });
if (params.has('lod')) {
  const lod = new THREE.LOD(), thing = (color: number, shape: THREE.BufferGeometry) => new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color }));
  lod.addLevel(thing(0x00ffff, new THREE.BoxGeometry(0.4, 0.4, 0.4)), 0);
  lod.addLevel(thing(0xffff00, new THREE.SphereGeometry(0.2)), Number(params.get('lod')));
  lod.position.set(-0.8, 1.6, 1.8);
  lod.name = 'lod';
  scene.add(lod);
}
const mirror = new Reflector(new THREE.PlaneGeometry(3, 1), { textureWidth: 128, textureHeight: 128 });
mirror.position.set(0, 0.6, -1);
if (params.get('mirror') !== 'off') scene.add(mirror);

// A flat overlay drawn over the finished picture.
if (new URLSearchParams(location.search).get('asks') === 'eye') {
  const asker = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3)), new THREE.MeshBasicMaterial()), to = new THREE.Vector3();
  let turn = false;
  asker.onBeforeRender = (_r, _s, camera) => { if ((turn = !turn)) return; camera.getWorldDirection(to); };
  asker.frustumCulled = false;
  asker.renderOrder = -100;
  scene.add(asker);
}
const hud = new THREE.Scene();
const hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xff00ff }));
badge.position.set(-0.85, -0.85, 0);
hud.add(badge);

const partly = params.get('reversed') === 'world', turns = params.get('reversed') === 'draw' || partly;
/** three.js remembers the depth that it wipes with the wrong way round after a turn: two other values set that right. */
function turnDepth(on: boolean): void {
  const { depth } = renderer.state.buffers as unknown as { depth: { setReversed(on: boolean): void; setClear(to: number): void } };
  depth.setReversed(on); depth.setClear(0.5); depth.setClear(1);
}
if (partly) { turnDepth(false); (camera as unknown as { _reversedDepth: boolean })._reversedDepth = true; camera.updateProjectionMatrix(); }
/** A finer depth for one draw: the renderer itself was made with the usual one. */
function turned(draw: () => void): void {
  if (partly) { turnDepth(true); try { draw(); } finally { turnDepth(false); } return; }
  const { depth } = renderer.state.buffers as unknown as { depth: { setReversed(on: boolean): void } }, e = camera.projectionMatrix.elements, own = [2, 6, 10, 14].map((i) => e[i]!);
  const mark = (on: boolean) => { (camera as unknown as { _reversedDepth: boolean })._reversedDepth = on; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); depth.setReversed(on); };
  for (const i of [2, 6, 10, 14]) e[i] = (e[i + 1]! - e[i]!) / 2;
  mark(true);
  try { draw(); } finally { [2, 6, 10, 14].forEach((i, k) => { e[i] = own[k]!; }); mark(false); }
}

const shine = params.get('shine') === 'live' ? new THREE.CubeCamera(0.1, 100, new THREE.WebGLCubeRenderTarget(16)) : null;
if (shine) {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1), new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.2, envMap: shine.renderTarget.texture }));
  ball.position.set(0, 1.2, 1);
  ball.renderOrder = -1;
  shine.position.copy(ball.position);
  scene.add(ball);
}
const gauges = params.has('flat') ? { scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(-innerWidth / 2, innerWidth / 2, innerHeight / 2, -innerHeight / 2, 0, 10) } : null;
for (const side of gauges ? [-1, 1] : []) {
  const mark = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff00ff }));
  mark.position.set((side * innerWidth) / 4, 0, -1);
  mark.scale.set(80, 80, 1);
  gauges!.scene.add(mark);
}

const inset = params.has('inset') ? ((other: THREE.PerspectiveCamera, size: number) => () => {
  other.position.copy(camera.position);
  other.quaternion.copy(camera.quaternion);
  if (params.get('inset') === 'map') { other.position.y += 30; other.rotateX(-Math.PI / 2); } else other.rotateY(Math.PI);
  renderer.setClearColor(0xff00ff, 1);
  renderer.clearDepth();
  renderer.setScissorTest(true);
  renderer.setScissor(20, 20, size, size);
  renderer.setViewport(20, 20, size, size);
  const { autoClear } = renderer;
  if (params.has('wipes')) { renderer.autoClear = false; renderer.clear(); }
  renderer.render(scene, other);
  renderer.autoClear = autoClear;
  renderer.setScissorTest(false);
}) (new THREE.PerspectiveCamera(60, 1, 0.1, 200), innerHeight / 4) : null;
if (inset || params.has('behind')) scene.background = null;
if (params.has('behind')) {
  const how = params.get('behind');
  if (how === 'solid') scene.background = new THREE.Color(0x4060a0);
  if (how === 'picture') {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, sheet = document.createElement('div');
    c.width = 64; c.height = 36;
    ['#00f', '#0f0', '#f0f', '#ff0'].forEach((color, i) => { g.fillStyle = color; g.fillRect((i % 2) * 32, i > 1 ? 18 : 0, 32, 18); });
    sheet.style.cssText = 'position:fixed;inset:0;z-index:-1;background-size:cover';
    c.toBlob((b) => { sheet.style.backgroundImage = `url("${URL.createObjectURL(b!)}")`; });
    document.body.append(sheet);
  }
  if (how !== 'dark') document.body.style.background = 'linear-gradient(rgb(0, 0, 255) 40%, rgb(0, 255, 0) 60%) no-repeat';
}

const call = params.has('call') ? ((world: THREE.Scene, face: THREE.PerspectiveCamera, frame: HTMLElement, view: THREE.Vector4, cut: THREE.Vector4) => {
  frame.style.cssText = 'position:fixed;left:65%;top:14%;width:100px;height:100px';
  document.body.append(frame);
  world.add(new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ color: 0xff00ff })));
  face.position.z = 2;
  return () => {
    const r = frame.getBoundingClientRect(), y = innerHeight - r.bottom, tested = renderer.getScissorTest();
    renderer.getViewport(view);
    renderer.getScissor(cut);
    renderer.setViewport(r.x, y, r.width, r.height);
    renderer.setScissor(r.x, y, r.width, r.height);
    renderer.setScissorTest(true);
    renderer.render(world, face);
    renderer.setScissorTest(tested);
    renderer.setScissor(cut);
    renderer.setViewport(view);
  };
})(new THREE.Scene(), new THREE.PerspectiveCamera(30, 1, 0.1, 10), document.createElement('div'), new THREE.Vector4(), new THREE.Vector4()) : null;

let composer: EffectComposer | null = null;
const shooter = mode === 'shooter', behind = Number(params.get('behind') ?? 0);
const handScene = new THREE.Scene(), handCamera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 5);
const held = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xff00ff }));
handScene.add(held);
const near = params.get('hand') === 'range', over = near || params.get('hand') === 'over';
const layer = params.get('hand') === 'layer' ? { buffer: new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), pane: new THREE.Mesh(new THREE.PlaneGeometry(2, 2)) } : null;
if (layer) handScene.onBeforeRender = (_r, _s, _c, target) => { (window as unknown as { __own?: boolean }).__own ??= target as unknown === layer.buffer; };
if (layer) layer.pane.material = new THREE.MeshBasicMaterial({ map: layer.buffer.texture, transparent: true, depthTest: false, depthWrite: false });
if (over || layer) held.position.set(0.1, -0.08, -0.6);
if (mode === 'composer' || mode === 'normals' || mode === 'game' || shooter) {
  composer = params.has('mask') ? new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { stencilBuffer: true, type: THREE.HalfFloatType })) : params.has('samples') ? new EffectComposer(renderer, Object.assign(new THREE.WebGLRenderTarget(innerWidth, innerHeight, { samples: Number(params.get('samples')), type: THREE.HalfFloatType }), { storeMultisampledDepthBuffer: false })) : new EffectComposer(renderer);
  const world = new RenderPass(scene, slant ?? camera);
  if (turns) { const { render } = world; world.render = function (...a) { turned(() => render.apply(this, a)); }; }
  composer.addPass(world);
  if (shooter) {
    const hand = new RenderPass(handScene, handCamera);
    hand.clear = false;
    hand.clearDepth = true;
    composer.addPass(hand);
  }
  if (mode === 'normals') {
    const normals = new THREE.WebGLRenderTarget(innerWidth, innerHeight), material = new THREE.MeshNormalMaterial();
    const pass = new Pass();
    pass.needsSwap = false;
    pass.render = () => {
      scene.overrideMaterial = material;
      renderer.setRenderTarget(normals);
      renderer.clear();
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
    };
    composer.addPass(pass);
  }
  if (params.has('sun')) {
    // Where the sun would have to be for the eye that is drawn is known at each draw, so it is noted how far off the page's place is.
    const sun = new THREE.Vector3(-0.25, 0.3, -1).normalize(), uSun = { value: new THREE.Vector3() }, off: number[] = [], pass = new Pass(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, uSun }, depthTest: false,
      vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 uSun; varying vec2 st; void main() { gl_FragColor = texture2D(map, st) + uSun.z * vec4(0.3, 0.25, 0.1, 0.0) * exp(-60.0 * dot(st - uSun.xy, st - uSun.xy)); }',
    }));
    Object.assign(window, { __sunOff: off });
    quad.frustumCulled = false;
    quad.onBeforeRender = () => {
      const is = sun.clone().transformDirection(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      off.push(Math.hypot(uSun.value.x - 0.5 - is.x / 2, uSun.value.y - 0.5 - is.y / 2));
      off.splice(0, off.length - 60);
    };
    pass.render = (r, write, read) => {
      if (params.get('sun') === 'angle') {
        const d = sun.clone().transformDirection(camera.matrixWorldInverse), up = Math.tan((camera.fov * Math.PI) / 360);
        uSun.value.set(d.x / -d.z / up / camera.aspect / 2 + 0.5, d.y / -d.z / up / 2 + 0.5, 1);
      } else {
        const p = sun.clone().multiplyScalar(1e5).add(camera.position).project(camera);
        uSun.value.set(p.x / 2 + 0.5, p.y / 2 + 0.5, 1);
      }
      (quad.material as THREE.ShaderMaterial).uniforms['map']!.value = read.texture;
      r.setRenderTarget(write);
      r.render(quad, flat);
    };
    composer.addPass(pass);
  }
  if (params.get('blur') === 'on') {
    // Like motion blur: its shader gets a matrix from the picture of this frame to the one before. What that would have to be for the
    // eye that is drawn is known at each draw, so it is noted how far a near point ends up from its right place.
    const past = new THREE.Matrix4(), now = new THREE.Matrix4(), moved = { value: new THREE.Matrix4() };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, moved }, depthTest: false,
      vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 st; void main() { gl_FragColor = texture2D(map, st); }',
    }));
    const views: THREE.Matrix4[] = [], smears: Array<{ off: number; moved: number; smear: number }> = [];
    Object.assign(window, { __smears: smears });
    quad.frustumCulled = false;
    quad.onBeforeRender = () => {
      const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), before = views.at(-2); // the same eye, a frame ago
      const near = new THREE.Vector3(0.3, 0.2, 0.2), is = near.clone().applyMatrix4(moved.value);
      if (before) {
        const right = near.clone().applyMatrix4(view.clone().invert()).applyMatrix4(before);
        smears.push({ off: Math.hypot(is.x - right.x, is.y - right.y), moved: Math.hypot(right.x - near.x, right.y - near.y), smear: Math.hypot(is.x - near.x, is.y - near.y) });
      }
      views.push(view);
      views.splice(0, views.length - 2);
      smears.splice(0, smears.length - 200);
    };
    const pass = new Pass(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    pass.render = (r, write, read) => {
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      moved.value.multiplyMatrices(past, now.clone().invert());
      (quad.material as THREE.ShaderMaterial).uniforms['map']!.value = read.texture;
      r.setRenderTarget(write);
      r.render(quad, flat);
      past.copy(now);
    };
    composer.addPass(pass);
  }
  if (turns) { // its next step reads the depth of the world. Cyan: that was the usual one, where what is near is far for the page
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), pass = new Pass(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    for (const t of [composer.renderTarget1, composer.renderTarget2]) t.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.FloatType);
    const uniforms: Record<string, THREE.IUniform> = { map: { value: null }, depth: { value: null } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms, depthTest: false, vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map, depth; varying vec2 st; void main() { gl_FragColor = texture2D(depth, st).x > 0.9 ? vec4(0.0, 1.0, 1.0, 1.0) : texture2D(map, st); }',
    }));
    quad.frustumCulled = false;
    pass.render = (r, write, read) => {
      uniforms['map']!.value = read.texture;
      uniforms['depth']!.value = read.depthTexture;
      r.setRenderTarget(write);
      r.render(quad, flat);
    };
    composer.addPass(pass);
  }
  if (params.get('depth') === 'kept') {
    // Like pages with an atmosphere: the depth of the world is copied past three.js, for the steps after it. Cyan: the copy is not of this picture.
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), withDepth = (t: THREE.WebGLRenderTarget) => { t.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType); return t; };
    withDepth(composer.renderTarget1); withDepth(composer.renderTarget2);
    const kept = withDepth(new THREE.WebGLRenderTarget(size.x, size.y)), pass = new Pass(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms: Record<string, THREE.IUniform> = { map: { value: null }, depth: { value: null }, kept: { value: kept.depthTexture } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms, depthTest: false, vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map, depth, kept; varying vec2 st; void main() { gl_FragColor = abs(texture2D(depth, st).x - texture2D(kept, st).x) > 1e-5 ? vec4(0.0, 1.0, 1.0, 1.0) : texture2D(map, st); }',
    }));
    quad.frustumCulled = false;
    pass.setSize = (w, h) => { kept.setSize(w, h); };
    pass.render = (r, write, read) => {
      r.setRenderTarget(kept);
      const gl = r.getContext() as WebGL2RenderingContext, buffer = (t: THREE.WebGLRenderTarget) => (r.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(read));
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, buffer(kept));
      gl.blitFramebuffer(0, 0, read.width, read.height, 0, 0, kept.width, kept.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      r.setRenderTarget(null);
      uniforms['map']!.value = read.texture;
      uniforms['depth']!.value = read.depthTexture;
      r.setRenderTarget(write);
      r.render(quad, flat);
    };
    composer.addPass(pass);
  }
  if (params.has('corners')) {
    for (const side of [-1, 1]) { const wall = box(0x808080, side, 1.6, 3.1); wall.scale.set(8, 40, 0.02); wall.rotation.y = -side * Math.PI / 4; }
    addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer!.setSize(innerWidth, innerHeight); });
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), pass = new Pass(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    for (const t of [composer.renderTarget1, composer.renderTarget2]) t.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
    const uniforms = { map: { value: null as THREE.Texture | null }, zMap: { value: null as THREE.Texture | null }, span: { value: new THREE.Vector2() }, clipZ: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2(1 / size.x, 1 / size.y) } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms, depthTest: false, vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D map, zMap; uniform vec2 span, clipZ, px; varying vec2 st;
        vec3 place(vec2 q) { return vec3((q-.5)*span, -1.) * (clipZ.x / (clipZ.y - texture2D(zMap, q).r)); }
        void main() {
          vec3 p = place(st), n = normalize(cross(place(st + vec2(px.x, 0.)) - p, place(st + vec2(0., px.y)) - p));
          float found = 0.;
          for (int i = 0; i < 16; i++) {
            float a = float(i) * 2.4;
            vec3 aim = p + vec3(cos(a), sin(a), 0.) * (-p.z * .02 * float(i + 1));
            vec2 uv = .5-aim.xy/(aim.z*span), cell = (floor(uv/px)+.5)*px;
            vec3 delta = vec3((cell-.5)*span, -1.) * (clipZ.x / (clipZ.y - texture2D(zMap, uv).r)) - p;
            if (dot(n, normalize(delta)) > .15) found++;
          }
          gl_FragColor = found > 5. ? vec4(1., 0., 1., 1.) : texture2D(map, st);
        }`,
    }));
    quad.frustumCulled = false;
    pass.setSize = (w, h) => { uniforms.px.value.set(1 / w, 1 / h); };
    pass.render = (r, write, read) => {
      const e = camera.projectionMatrix.elements, { near, far } = camera;
      uniforms.span.value.set(2 / e[0]!, 2 / e[5]!);
      uniforms.clipZ.value.set(near * far / (far - near), far / (far - near));
      uniforms.map.value = read.texture;
      uniforms.zMap.value = read.depthTexture;
      r.setRenderTarget(write);
      r.render(quad, flat);
    };
    composer.addPass(pass);
  }
  if (params.get('trail') === 'on') composer.addPass(new AfterimagePass(0.85));
  if (params.has('mask')) {
    const shape = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(0.25, 32, 16), new THREE.MeshBasicMaterial());
    ball.position.set(0, 1.6, 0);
    shape.add(ball);
    composer.addPass(new MaskPass(shape, camera));
    const paint = new THREE.Scene(), wall = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.MeshBasicMaterial({ color: 0xff00ff, depthTest: false }));
    wall.position.z = -1;
    paint.add(wall);
    const inside = new RenderPass(paint, camera);
    inside.clear = false;
    composer.addPass(inside);
    composer.addPass(new ClearMaskPass());
  }
  composer.addPass(new ShaderPass(CopyShader));
  if (params.get('spot') === 'drops') {
    const of = new THREE.PlaneGeometry(2, 2), shape = new THREE.InstancedBufferGeometry(), drops = new THREE.WebGLRenderTarget(640, 360, { depthBuffer: false }), glass = new THREE.Scene(), none = new THREE.Camera();
    shape.index = of.index;
    shape.setAttribute('position', of.attributes.position!);
    shape.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array([-0.02, 0, 0.05, 0.02, 0, 0.05]), 3));
    shape.instanceCount = 2;
    const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { wide: { value: 1.78 } }, vertexShader: 'attribute vec3 aAt; uniform float wide; void main() { vec2 p = position.xy * aAt.z + aAt.xy; gl_Position = vec4(p.x / wide, p.y, 0.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }));
    mesh.frustumCulled = false;
    glass.add(mesh);
    const step = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tDrops: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse, tDrops; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDrops, vUv).a > 0.5 ? vec4(0.0, 1.0, 1.0, 1.0) : texture2D(tDiffuse, vUv); }' }), draw = step.render, was = new THREE.Color(), size = new THREE.Vector2();
    step.uniforms.tDrops!.value = drops.texture; // a step makes copies of what it is given, and that of a buffer is empty
    step.render = function (r, write, read, ...more) {
      const into = r.getRenderTarget(), alpha = r.getClearAlpha();
      r.getDrawingBufferSize(size);
      drops.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      r.getClearColor(was);
      r.setRenderTarget(drops);
      r.setClearColor(0, 0);
      r.clear();
      r.render(glass, none);
      r.setClearColor(was, alpha);
      r.setRenderTarget(into);
      draw.call(this, r, write, read, ...more);
    };
    composer.addPass(step);
  }
  if (params.get('spot') === 'on') composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec2 r = vUv - 0.5; gl_FragColor = dot(r, r) < 0.004 ? vec4(0.0, 1.0, 1.0, 1.0) : texture2D(tDiffuse, vUv); }' }));
}

// The same grey as on the wall comes out of the page's own shaders too, which know nothing about colour spaces.
let hdr: { world: THREE.WebGLRenderTarget; reflection: THREE.WebGLRenderTarget; below: THREE.PerspectiveCamera; quad: THREE.Mesh; steps?: () => void } | null = null;
if (mode === 'hdr' || mode === 'water') {
  const grey = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(vec3(0.18), 1.0); }',
  }));
  grey.position.set(0, 0, -10);
  scene.add(grey);
  const buffer = (k: number) => new THREE.WebGLRenderTarget(Math.round(innerWidth * k), Math.round(innerHeight * k), { type: THREE.HalfFloatType });
  const world = buffer(1);
  const below = camera.clone();
  below.position.y = -5;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: world.texture }, gain: { value: 1 } },
    vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float gain; varying vec2 st; void main() { gl_FragColor = vec4(pow(texture2D(map, st).rgb * gain, vec3(0.4545)), 1.0); }',
    depthTest: false,
  }));
  quad.frustumCulled = false;
  hdr = { world, reflection: buffer(0.7), below, quad };
  if (params.has('samples')) Object.assign(hdr.reflection, { samples: Number(params.get('samples')), storeMultisampledDepthBuffer: false });
  if (params.get('lays') === 'hud') { // a canvas that is nowhere in the page, with a mark in its corner, drawn again now and then
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(innerWidth / 2), height: Math.ceil(innerHeight / 2) }), ctx = canvas.getContext('2d')!;
    const over = new THREE.CanvasTexture(canvas), last = quad.material as THREE.ShaderMaterial;
    over.magFilter = over.minFilter = THREE.NearestFilter;
    const write = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#f0f'; ctx.fillRect(12, canvas.height - 42, 60, 30); over.needsUpdate = true; };
    write();
    setInterval(write, 200);
    last.uniforms['over'] = { value: over };
    last.fragmentShader = 'uniform sampler2D over; ' + last.fragmentShader.replace(/\}$/, 'vec4 o = texture2D(over, st); gl_FragColor.rgb = mix(gl_FragColor.rgb, o.rgb, o.a); }');
  }
  if (params.get('steps') === 'camera') { // one mesh for all steps, drawn with the camera of the world; the world's materials have the same uniforms
    const last = quad.material as THREE.ShaderMaterial, small = buffer(0.5), stage = new THREE.Scene().add(quad);
    const first = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, gain: { value: 1 } }, vertexShader: last.vertexShader, fragmentShader: last.fragmentShader, depthTest: false });
    grey.material.uniforms = last.uniforms;
    hdr.steps = () => {
      renderer.setRenderTarget(small);
      quad.material = first;
      first.uniforms['map']!.value = world.texture;
      renderer.render(stage, camera);
      renderer.setRenderTarget(null);
      quad.material = last;
      renderer.render(stage, camera);
    };
  }
}

//   ?mode=hdr&river=on&straight        … and the world itself goes straight to the screen
// A river (?mode=hdr&river=on) shows what stands above it: a yellow box that is only in the reflection. A cyan one is as deep below the water, beside it.
let river: { water: THREE.Mesh; box: THREE.Mesh; twin: THREE.Mesh; mirror: THREE.Matrix4 } | null = null;
if (hdr && params.get('river') === 'on') {
  const mirror = new THREE.Matrix4(), water = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShaderMaterial({
    uniforms: { shown: { value: hdr.reflection.texture }, mirror: { value: mirror } },
    vertexShader: 'uniform mat4 mirror; varying vec4 at; void main() { vec4 p = modelMatrix * vec4(position, 1.0); at = mirror * p; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: 'uniform sampler2D shown; varying vec4 at; void main() { gl_FragColor = vec4(texture2D(shown, at.xy / at.w * 0.5 + 0.5).rgb, 1.0); }',
  }));
  water.rotation.x = -Math.PI / 2;
  const plain = (color: number, x: number, y: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, -1);
    scene.add(m);
    return m;
  };
  river = { water, box: plain(0xffff00, -0.5, 0.8), twin: plain(0x00ffff, 0.5, -0.8), mirror };
  (river.twin.material as THREE.Material).depthTest = false;
  (river.twin.material as THREE.Material).transparent = true; // after the water
  river.box.onBeforeRender = (_r, _s, seen) => { if (seen === hdr.below) state.reflected = (state.reflected ?? 0) + 1; }; // the scene has a mirror of its own, too
  scene.add(water);
}
function reflect(): void {
  const { below, reflection } = hdr!, { water, box, twin, mirror } = river!, ahead = camera.getWorldDirection(new THREE.Vector3());
  camera.updateMatrixWorld();
  below.position.setFromMatrixPosition(camera.matrixWorld);
  below.position.y *= -1;
  below.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  below.up.y *= -1;
  ahead.y *= -1;
  below.lookAt(ahead.add(below.position));
  below.updateMatrixWorld();
  below.projectionMatrix.copy(camera.projectionMatrix);
  mirror.copy(below.matrixWorld).invert().premultiply(below.projectionMatrix);
  water.visible = twin.visible = false;
  box.visible = true;
  renderer.setRenderTarget(reflection);
  renderer.render(scene, below);
  water.visible = twin.visible = true;
  box.visible = false;
}

// Cyan while the page's camera sees something red straight ahead: known from a picture of the scene drawn before the frame.
let before: THREE.WebGLRenderTarget | null = null;
const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.ShaderMaterial({
  uniforms: { seen: { value: null } },
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D seen; void main() { vec4 c = texture2D(seen, vec2(0.5)); gl_FragColor = vec4(0.0, vec2(c.r > 0.3 && c.g < 0.1 ? 1.0 : 0.2), 1.0); }',
}));
if (mode === 'water') {
  before = new THREE.WebGLRenderTarget(Math.round(innerWidth * 0.75), Math.round(innerHeight * 0.75), { type: THREE.HalfFloatType });
  before.depthTexture = new THREE.DepthTexture(before.width, before.height);
  lamp.material.uniforms['seen']!.value = before.texture;
  lamp.position.set(0.8, 1.9, 1);
  scene.add(lamp);
  const boat = new THREE.Group();
  boat.position.set(0, 1, 3);
  camera.position.set(0, 0.6, 0);
  scene.add(boat.add(camera));
}

// Red and what flies are on layers of their own; magenta is hidden from the camera. The second part goes over a flat copy of the first.
if (mode === 'layers') {
  camera.layers.enable(1);
  red.layers.set(1);
  box(0xff00ff, -0.4, 1.6, 1).layers.set(2);
  box(0xffff00, 0.6, 1.6, 1).layers.set(3);
  const flat = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(vec3(0.1), 1.0); }',
    depthTest: false, depthWrite: false,
  }));
  flat.frustumCulled = false;
  flat.renderOrder = -100;
  flat.layers.set(3);
  scene.add(flat);
}

// A buffer that comes to its size in two steps when the page is told one size and the renderer has another.
const engine = container && (() => {
  const world = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(innerWidth, innerHeight) });
  const fog = new THREE.WebGLRenderTarget(16, 16), size = new THREE.Vector2(), corner = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = (map: THREE.Texture) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { map: { value: map } }, depthTest: false,
      vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 st; void main() { gl_FragColor = vec4(texture2D(map, st).rgb, 1.0); }',
    }));
    m.frustumCulled = false;
    return m;
  };
  const reader = quad(world.depthTexture!), final = quad(world.texture);
  const setSize = (w: number, h: number) => {
    if (world.width === w && world.height === h) return;
    Object.assign(world.depthTexture!.image, { width: w, height: h });
    world.depthTexture!.needsUpdate = true;
    world.setSize(w, h);
  };
  return {
    setSize,
    render() {
      renderer.setRenderTarget(fog);
      renderer.render(reader, corner);
      renderer.getDrawingBufferSize(size);
      setSize(size.x, size.y);
      renderer.setRenderTarget(world);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(final, corner);
    },
  };
})();

// Two worlds put together by the page's own shader.
const cabin = mode === 'cockpit' ? (() => {
  const inner = new THREE.Scene(), driver = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 12);
  driver.position.set(-0.3, 1.1, 0.2); // in the car
  const part = (color: number, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    inner.add(m);
  };
  part(0x302018, 2, 0.1, 0.4, 0, 0.55, -0.5);
  part(0x302018, 0.05, 0.6, 3, -1, 0.4, 0.5);
  part(0x302018, 0.05, 0.6, 3, 1, 0.4, 0.5);
  const crowd = new THREE.Scene(), beam = new THREE.PerspectiveCamera(55, 2, 0.1, 40), pale = new THREE.MeshBasicMaterial();
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 24), pale);
    m.position.set((i % 8) - 4, Math.floor(i / 8) - 2, -8);
    crowd.add(m);
  }
  const target = (w: number, h: number) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  const outside = target(innerWidth, innerHeight), inside = target(innerWidth, innerHeight), light = target(2560, 1280), flow = target(640, 360);
  const hands = new THREE.Scene().add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.1), pale));
  hands.children[0]!.position.set(-0.3, 0.8, -0.3);
  // `exact=ray`: the page asks the visible part of the window and WebGL for its sizes, and its last step finds out from the lens which way a pixel looks.
  const ray = params.get('exact') === 'ray', resolution = new THREE.Vector2(innerWidth, innerHeight);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { resolution: { value: resolution }, far: { value: outside.texture }, near: { value: inside.texture }, flow: { value: flow.texture }, bend: { value: Number(params.get('bend') ?? 0) } }, depthTest: false,
    vertexShader: `varying vec2 st; varying vec3 way; void main() { st = uv; ${ray ? 'way = vec3((position.xy + projectionMatrix[2].xy) / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -1.0);' : ''} gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D far, near, flow; uniform vec2 resolution; uniform float bend; varying vec2 st; varying vec3 way;
      void main() {
        ${ray ? 'vec2 off = abs(gl_FragCoord.xy / resolution - st); gl_FragColor = max(off.x, off.y) > 0.01 ? vec4(1.0, 0.0, 0.0, 1.0) : vec4(0.0, 1.0, 1.0, 1.0) + 1e-6 * way.xyzz; return;' : ''}
        ${params.has('exact') ? 'vec2 many = vec2(textureSize(far, 0)); if (max(abs(dFdx(st.x) * many.x - 1.0), abs(st.y * many.y - gl_FragCoord.y)) > 0.02) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; } gl_FragColor = vec4(0.0, 1.0, 1.0, 1.0); return;' : ''}
        vec2 p = st - 0.5;
        p = 0.5 + p * (1.0 - bend + bend * 4.0 * dot(p, p));
        vec4 c = texture2D(near, p);
        gl_FragColor = vec4(mix(texture2D(far, p).rgb, c.rgb, c.a) + 0.02 * texture2D(flow, p).rgb, 1.0);
      }`,
  }));
  quad.frustumCulled = false;
  scene.background = new THREE.Color(0x203050);
  let waits = 0, asked = innerHeight;
  const glass = new THREE.Scene(), far = Object.assign(new THREE.FramebufferTexture(256, 256), { type: THREE.HalfFloatType }), pane = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: far }));
  const late = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0xc000c0 }));
  late.position.set(-0.5, 1.6, 1.6);
  pane.position.set(0.6, 1.6, 1.6);
  glass.add(late, pane);
  const glow = params.has('glow') ? (() => {
    const flat = 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', small = target(80, 80);
    const rooted = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 st; void main() { gl_FragColor = vec4(0.1, 0.3 * pow(st.x, 0.45) * pow(1.0 - st.x, 0.45), 0.3 * sqrt(st.y), 1.0); }',
    });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), rooted);
      m.position.set((i % 8) - 3.5, 2.2 + Math.floor(i / 8), -4);
      m.rotation.set(i, i * 2, i * 3);
      scene.add(m);
    }
    const step = (from: THREE.Texture, fragmentShader: string, o: object = {}) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { from: { value: from } }, vertexShader: flat, fragmentShader, depthTest: false, depthWrite: false, ...o }));
      m.frustumCulled = false;
      return m;
    };
    const near = 'uniform sampler2D from; varying vec2 st; void main() { vec3 sum = vec3(0.0); for (int i = 0; i < 256; i++) sum += texture2D(from, st + (vec2(i % 16, i / 16) / 15.0 - 0.5) * 0.1).rgb; gl_FragColor = vec4(sum / 256.0, 1.0); }';
    return { small, take: step(outside.texture, near), add: step(small.texture, 'uniform sampler2D from; varying vec2 st; void main() { gl_FragColor = vec4(texture2D(from, st).rgb * 0.05 - vec3(st.y < 0.1 ? 1.0 : 0.0, 0.0, 0.0), 1.0); }', { transparent: true, blending: THREE.AdditiveBlending }) };
  })() : null;
  // `limit`: as many pixels at most along the longer side, made for a monitor.
  // `kept`: with the `min` that it has taken out of `Math` when it started.
  // `same=skip`: a window that is as large as before is no reason to do anything.
  let fitted = '';
  if (ray) resolution.copy(renderer.getDrawingBufferSize(resolution));
  const limit = Number(params.get('limit') ?? 0), fit = () => {
    if (params.get('same') === 'skip' && fitted === `${innerWidth} ${innerHeight}`) return;
    fitted = `${innerWidth} ${innerHeight}`;
    if (ray) {
      const { width, height } = visualViewport!, gl = renderer.getContext();
      if (renderer.domElement.width !== width || renderer.domElement.height !== height) renderer.setSize(width, height, false);
      resolution.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
      for (const t of [outside, inside]) t.setSize(resolution.x, resolution.y);
      for (const c of [camera, driver]) { c.aspect = width / height; c.updateProjectionMatrix(); }
      asked = height;
      return;
    }
    const long = Math.max(innerWidth, innerHeight), k = ((limit ? (params.has('kept') ? kept : Math.min)(limit, long) : long) / long) * (params.has('dpr') ? Math.min(devicePixelRatio, 2) : 1);
    // `exact`: that limits the canvas, too, and the last step wants to meet each pixel once.
    if (params.has('exact')) renderer.setSize(Math.round(innerWidth * k), Math.round(innerHeight * k), false); else renderer.setSize(innerWidth, innerHeight);
    asked = innerHeight;
    const holder = params.has('holder') ? renderer.domElement.parentElement : null; // it asks what its canvas is in at that moment
    for (const t of [outside, inside]) t.setSize(Math.round((holder?.clientWidth ?? innerWidth) * k), Math.round((holder?.clientHeight ?? innerHeight) * k));
    for (const c of [camera, driver]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
  };
  // `puts=canvas`: it looks in every frame whether its canvas is as large as its window, and all its buffers are as large as the canvas.
  // `puts=now`: it looks as soon as its window has changed, and never else.
  // `puts=frame`: the new size waits for the next frame, not for the window to come to rest. `puts=note`: the page's own next frame sees to it.
  // `puts=always`: nobody hears of it, and each frame asks for the window anew. Another function of the page puts a word into the middle of it.
  let noted = false;
  const always = params.get('puts') === 'always', word = document.createElement('i');
  if (always) document.body.append(word);
  const measure = () => {
    const w = Math.round(innerWidth * Math.min(devicePixelRatio, 1.5)), h = Math.round(innerHeight * Math.min(devicePixelRatio, 1.5)), { width, height } = renderer.domElement;
    if (width !== w || height !== h) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); }
    asked = innerHeight;
    for (const t of [outside, inside]) t.setSize(w, h);
    for (const c of [camera, driver]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
  };
  const byCanvas = () => {
    const { domElement: c } = renderer;
    if (c.width !== innerWidth || c.height !== innerHeight) renderer.setSize(innerWidth, innerHeight, false);
    for (const t of [outside, inside]) if (t.width !== c.width || t.height !== c.height) t.setSize(c.width, c.height);
    for (const by of [camera, driver]) { by.aspect = innerWidth / innerHeight; by.updateProjectionMatrix(); }
  };
  const mark = () => { word.dataset['at'] = `${innerWidth / 2} ${innerHeight / 2}`; };
  if (!always) addEventListener('resize', () => {
    if (params.get('puts') === 'note') { noted = true; return; }
    if (params.get('puts') === 'canvas') return;
    if (params.get('puts') === 'now') { byCanvas(); return; }
    if (params.get('puts') === 'frame') { waits ||= requestAnimationFrame(() => { waits = 0; fit(); }); return; }
    clearTimeout(waits); waits = window.setTimeout(() => { fit(); }, 100);
  });
  return {
    asked: () => asked,
    outside, fit, bend: quad.material.uniforms['bend']!,
    render() {
      if (noted) { noted = false; fit(); }
      if (params.get('puts') === 'canvas') byCanvas();
      if (always) { mark(); measure(); }
      renderer.setClearColor(0, 0);
      for (const [to, world, by] of [[light, crowd, beam], [outside, scene, camera], [inside, inner, driver]] as const) {
        renderer.setRenderTarget(to);
        renderer.clear();
        renderer.render(world, by);
        if (to === outside && glow) {
          const { autoClear } = renderer;
          renderer.setRenderTarget(glow.small);
          renderer.render(glow.take, hudCamera);
          renderer.setRenderTarget(outside);
          renderer.autoClear = false;
          renderer.render(glow.add, hudCamera);
          renderer.autoClear = autoClear;
        }
        if (to !== outside || !params.has('later')) continue;
        const at = new THREE.Vector2(0, 0);
        if (params.get('later') !== 'plain') if (Number(THREE.REVISION) < 165) (renderer.copyFramebufferToTexture as unknown as (p: THREE.Vector2, t: THREE.Texture) => void)(at, far); else renderer.copyFramebufferToTexture(far, at);
        const { autoClear } = renderer;
        renderer.autoClear = false;
        renderer.render(glass, by);
        renderer.autoClear = autoClear;
      }
      if (params.get('hands') === 'move' && performance.now() % 2000 < 1000) {
        renderer.setRenderTarget(flow);
        renderer.render(hands, driver);
      }
      renderer.setRenderTarget(null);
      renderer.render(quad, hudCamera);
    },
  };
})() : null;

const state = mountPage(params);
Object.assign(state, { red });
// `race`: composer only. Its menu goes through buffers, the game itself straight to the screen, with another camera.
const chase = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.1, 100);
chase.position.set(0.4, 1.5, 1);
if (cabin) Object.assign(state, { cabin });

// What a game does with its camera and its window.
const game = { last: 0, steps: 0, sizes: [] as string[], mark: document.createElement('div') };
if (mode === 'game' || shooter) {
  game.mark.id = 'mark';
  document.body.append(game.mark);
  addEventListener('resize', () => {
    const w = container?.clientWidth ?? innerWidth, h = container?.clientHeight ?? innerHeight;
    renderer.setSize(w, h);
    composer!.setSize(w, h);
    const k = renderer.getPixelRatio();
    engine?.setSize(Math.floor(w * k), Math.floor(h * k));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    game.sizes.push(w + 'x' + h);
  });
  Object.assign(state, { game, camera });
}
const own = params.get('matrices') === 'own', apart = params.get('hand') === 'apart', carried = params.get('hand') === 'carried';
if (own) camera.matrixAutoUpdate = handCamera.matrixAutoUpdate = false;
if (params.get('hang') === 'on') handScene.add(handCamera.add(held));
if (params.get('hand') === 'hung') { scene.add(camera.add(held)); held.position.set(0, 0, -0.6); held.material.color.set(0x00ffff); }
if (params.has('zup')) { // the same place in a world with z up
  for (const [world, eye] of [[scene, camera], [handScene, handCamera]] as const) { world.rotation.x = Math.PI / 2; world.up.set(0, 0, 1); world.add(eye); eye.up.set(0, 0, 1); }
  if (slant) { scene.add(slant); slant.up.set(0, 0, 1); }
}
const look = { clock: 0, yaw: 0, pitch: 0, shots: 0, skipped: 0, fire: 0 };
if (shooter) {
  const canvas = renderer.domElement;
  Object.assign(state, { look });
  // As on a phone: with `touch=load` the page finds out once whether it has a touch screen, with `touch=live` each time.
  const touch = () => navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches, onPhone = touch(), way = params.get('touch');
  if (way) document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) look.skipped++; });
  canvas.addEventListener('mousedown', (e) => {
    if (way === 'load' ? onPhone : way === 'live' && touch()) return;
    if (document.pointerLockElement !== canvas) void canvas.requestPointerLock();
    else if (e.button === 0) look.shots++;
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    look.yaw -= e.movementX * 0.002;
    look.pitch -= e.movementY * 0.002;
  });
}
// `through`: the red box is in a world of its own, and is seen through a pane, in magenta. The page draws that world with a copy of its camera that sees more, and finds the place in the picture by how wide that one is.
let lookThrough: (() => void) | null = null;
if (params.has('through')) {
  const box = new THREE.Mesh(red.geometry, new THREE.MeshBasicMaterial({ color: 0xff0000 })), far = new THREE.Scene().add(box), wide = new THREE.PerspectiveCamera(), room = new THREE.WebGLRenderTarget(1024, 1024), opened = new THREE.Vector2(), size = new THREE.Vector2();
  box.position.copy(red.position);
  red.visible = false;
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.ShaderMaterial({ uniforms: { beyond: { value: room.texture }, opened: { value: opened } },
    vertexShader: 'varying vec3 at; void main() { at = (modelViewMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * vec4(at, 1.0); }',
    fragmentShader: 'uniform sampler2D beyond; uniform vec2 opened; varying vec3 at; void main() { vec3 c = texture2D(beyond, at.xy * opened / -at.z * 0.5 + 0.5).rgb; gl_FragColor = vec4(c.r, 0.0, c.r > 0.4 ? 1.0 : 0.0, 1.0); }' }));
  pane.position.set(0, 1.6, 2.2);
  scene.add(pane);
  lookThrough = () => {
    camera.updateMatrixWorld(); // it is where the page wants it, and only then copied
    wide.copy(camera);
    wide.projectionMatrix.elements[0]! /= 1.4;
    wide.projectionMatrix.elements[5]! /= 1.4;
    wide.projectionMatrixInverse.copy(wide.projectionMatrix).invert();
    opened.set(wide.projectionMatrix.elements[0]!, wide.projectionMatrix.elements[5]!);
    renderer.getDrawingBufferSize(size);
    if (room.width !== size.x || room.height !== size.y) room.setSize(size.x, size.y);
    renderer.setRenderTarget(room);
    renderer.render(far, wide);
    renderer.setRenderTarget(null);
  };
}

let wetAfter: (() => void) | null = null, wetRoom: (() => void) | null = null;
// `wet`: a pane in front of the red box shows, in magenta, what the page has copied from the screen in the middle of drawing its world. As wide as the drawing buffer says. `wet=after`: copied when the world is finished, and drawn over it. `wet=buffer`: the same in a buffer of its own, which a last step brings to the screen.
if (params.has('wet')) {
  scene.remove(mirror); // it draws the pane into a small picture of its own with several samples, and there is no copying from that
  const size = new THREE.Vector2(), seen = { value: null as THREE.FramebufferTexture | null };
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.ShaderMaterial({ uniforms: { seen }, depthWrite: false,
    vertexShader: 'varying vec4 at; void main() { gl_Position = at = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D seen; varying vec4 at; void main() { vec3 c = pow(texture2D(seen, at.xy / at.w * 0.5 + 0.5).rgb, vec3(' + (params.get('wet') === 'buffer' ? '0.4545' : '1.0') + ')); gl_FragColor = vec4(c.r, 0.0, c.r > 0.4 && c.g < 0.25 ? 1.0 : 0.0, 1.0); }' }));
  pane.position.set(0, 1.6, 2.2);
  pane.renderOrder = 9;
  const take = (r: THREE.WebGLRenderer) => {
    r.getDrawingBufferSize(size);
    if (seen.value?.image.width !== size.x || seen.value.image.height !== size.y) { seen.value?.dispose(); seen.value = new THREE.FramebufferTexture(size.x, size.y); if (params.get('wet') === 'buffer') seen.value.type = THREE.HalfFloatType; } // as the buffer that it comes from
    if (Number(THREE.REVISION) < 165) (r.copyFramebufferToTexture as unknown as (p: THREE.Vector2, t: THREE.Texture) => void)(new THREE.Vector2(), seen.value); else r.copyFramebufferToTexture(seen.value);
  };
  if (params.get('wet') === 'buffer') {
    const own = new THREE.Scene().add(pane), room = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const last = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { picture: { value: room.texture } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }', fragmentShader: 'uniform sampler2D picture; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(picture, at).rgb, 1.0); }' }));
    last.frustumCulled = false;
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    wetRoom = () => {
      renderer.getDrawingBufferSize(size);
      if (room.width !== size.x || room.height !== size.y) room.setSize(size.x, size.y);
      const { autoClear } = renderer;
      renderer.setRenderTarget(room);
      renderer.render(scene, camera);
      take(renderer);
      renderer.autoClear = false;
      renderer.render(own, camera);
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(null);
      renderer.render(last, flat);
    };
  } else if (params.get('wet') !== 'after') { pane.onBeforeRender = take; scene.add(pane); } else {
    const own = new THREE.Scene();
    own.add(pane);
    wetAfter = () => { take(renderer); const { autoClear } = renderer; renderer.autoClear = false; renderer.render(own, camera); renderer.autoClear = autoClear; };
  }
}

const drive = params.get('drive'), keys = new Set<string>(), car = { speed: 0, yaw: 0, turns: 0 };
const unit = +(params.get('unit') ?? 1); // ?drive=above&unit=12: the same world with larger numbers
if (drive) {
  Object.assign(state, { keys, car });
  addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyD') car.turns++; });
  addEventListener('keyup', (e) => keys.delete(e.code));
}
// It flies towards the cursor, and never catches the mouse.
const cursor = { x: 0, y: 0, dives: 0 };
if (drive === 'bird') {
  Object.assign(state, { cursor, look });
  addEventListener('mousemove', (e) => { cursor.x = (e.clientX / innerWidth) * 2 - 1; cursor.y = (e.clientY / innerHeight) * 2 - 1; });
  renderer.domElement.addEventListener('pointerdown', (e) => { if (e.button === 0) cursor.dives++; });
}
// A shooting range: it reads a gamepad, and shoots where the cursor is. Nobody walks or turns there.
const range = { x: 0, y: 0, shots: [] as { x: number; y: number }[] };
if (drive === 'range') {
  Object.assign(state, { range, camera });
  document.addEventListener('pointerlockchange', () => {}); // as three's own controls do; it never catches the mouse
  document.body.append(Object.assign(document.createElement('p'), { innerText: 'Left click: Fire \u00b7 Right click: Aim' }));
  addEventListener('pointermove', (e) => { range.x = (e.clientX / innerWidth) * 2 - 1; range.y = 1 - (e.clientY / innerHeight) * 2; });
  addEventListener('pointerdown', (e) => { if (e.button === 0) range.shots.push({ x: range.x, y: range.y }); });
}
// The mouse turns the view while it drags the picture, and is never caught. drag=0 is a page that only counts the presses.
const drag = { presses: 0, held: false };
if (drive === 'drag') {
  Object.assign(state, { drag, look });
  const by = Number(params.get('drag') ?? 0.005), canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (e) => { drag.presses++; drag.held = e.button === 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag.held) look.yaw += e.movementX * by; });
  canvas.addEventListener('pointerup', () => { drag.held = false; });
}
// A board: a click picks a square, a drag turns the camera round it.
const board = { clicks: 0, turned: 0 };
if (drive === 'board') {
  Object.assign(state, { board });
  const el = renderer.domElement, down = { x: 0, y: 0, at: 0, on: false };
  el.addEventListener('pointerdown', (e) => { Object.assign(down, { x: e.clientX, y: e.clientY, at: e.clientX, on: true }); });
  el.addEventListener('pointermove', (e) => { if (!down.on) return; board.turned += Math.abs(e.clientX - down.at); look.yaw -= (e.clientX - down.at) * 0.005; down.at = e.clientX; });
  el.addEventListener('pointerup', (e) => { down.on = false; if (Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 6) board.clicks++; });
}
// The world from above, on a large field.
if (unit !== 1) { camera.far *= unit; camera.updateProjectionMatrix(); }
const bare = params.get('bare'); // ?drive=above&bare: nothing is painted where the world ends, and that is at the horizon; bare=table: a short way off already
if (bare !== null) { scene.background = null; camera.far = 8000; camera.updateProjectionMatrix(); }
if (drive === 'above' && bare !== null && bare !== 'table') scene.add(new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x40a060 })));
else if (drive === 'above') scene.add(new THREE.Mesh(new THREE.PlaneGeometry(200 * unit, 200 * unit).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x305030 })));
function move(): void {
  if (!drive) return;
  if (drive === 'range') return;
  if (drive === 'above' && 'cue' in window) { camera.position.set(-9 * unit, 4 * unit, 0); camera.rotation.set(0, -Math.PI / 2, 0); camera.rotateX(-0.3); return; } // along the cue
  if (drive === 'above') { camera.position.set(0, 20 * unit, (20 * unit) / Math.tan(Math.PI / 3)); camera.rotation.set(-Math.PI / 3, 0, 0); return; }
  if (drive === 'board') { camera.rotation.set(0, look.yaw, 0); return; }
  const way = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b));
  if (drive === 'steps') { camera.translateZ(-way('KeyW', 'KeyS') * 0.05); return; } // the player is nowhere but in the camera
  if (drive === 'walk') { camera.position.z -= way('KeyW', 'KeyS') * 0.05; red.position.x -= way('KeyD', 'KeyA') * 0.05; return; }
  if (drive === 'bird') { look.yaw -= cursor.x * 0.02; look.pitch = -cursor.y * 0.6; camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ'); camera.translateZ(-0.05); return; }
  if (drive === 'drag') { camera.rotation.set(0, look.yaw, 0); camera.translateZ(-way('KeyW', 'KeyS') * 0.05); return; }
  if (drive === 'plane') { camera.rotateX(way('KeyS', 'KeyW') * 0.01); camera.rotateY(way('KeyA', 'KeyD') * 0.01); camera.translateZ(-0.03); return; }
  car.speed += (way('KeyW', 'KeyS') * 0.2 - car.speed) * 0.05;
  car.yaw -= way('KeyD', 'KeyA') * car.speed * 0.1;
  camera.rotation.set(0, car.yaw, 0);
  camera.position.z -= Math.cos(car.yaw) * car.speed;
  camera.position.y = 1.6;
}
const culls = params.has('culls') ? { frustum: new THREE.Frustum(), view: new THREE.Matrix4() } : null;
function play(time: number): void {
  if (culls) {
    camera.updateWorldMatrix(true, false);
    culls.frustum.setFromProjectionMatrix(culls.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    scene.traverse((o) => { if (o instanceof THREE.Mesh) o.visible = culls.frustum.intersectsObject(o); });
  }
  if (own) camera.position.set(0, 1.6, 3);
  if (shooter) {
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    held.position.set(0, 0, -0.6);
    if (!apart && params.get('hand') !== 'hung') held.position.applyEuler(camera.rotation).add(camera.position);
  }
  move();
  look.clock += time - game.last || 1000;
  if (time > game.last) { game.last = time; game.steps++; }
  if (drive !== 'steps' && drive !== 'bird') camera.position.x = 0; // y and z stay as they are
  if (behind) camera.position.set(0, 1.6, 0).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(-behind));
  const eye = { position: camera.position.clone(), quaternion: camera.quaternion.clone() };
  if (own) camera.updateMatrix();
  camera.updateMatrixWorld();
  look.fire = Math.atan2(camera.matrixWorld.elements[8]!, camera.matrixWorld.elements[10]!); // it shoots that way: the kick of the gun is added there
  if (!apart) {
    handCamera.position.copy(own ? eye.position : camera.position);
    handCamera.quaternion.copy(own ? eye.quaternion : camera.quaternion);
  }
  // It is carried along by the camera, after the camera has got its place.
  if (carried) {
    held.quaternion.copy(camera.quaternion);
    held.position.set(0, 0, -0.6).applyQuaternion(camera.quaternion).add(camera.position);
  }
  if (own) handCamera.updateMatrix();
  handCamera.updateMatrixWorld();
  const p = params.get('tags') === 'own' ? worked(red.position, camera) : red.position.clone().project(title ?? camera);
  const size = renderer.getSize(new THREE.Vector2());
  // Names over things as most pages have them: HTML, moved to where three.js says the thing is.
  if (tag?.localName === 'button') { // out of sight, it stays in the window
    const inside = (v: number, most: number) => Math.min(Math.max(v, 130), most - 130).toFixed(1);
    tag.style.transform = `translate(${inside(((p.x + 1) / 2) * innerWidth - tag.offsetWidth / 2, innerWidth - tag.offsetWidth)}px, ${inside(((1 - p.y) / 2) * innerHeight - tag.offsetHeight / 2, innerHeight - tag.offsetHeight)}px)`;
  }
  else if (tag) tag.style.transform = `translate(-50%, -300%) translate(${(((p.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - p.y) / 2) * innerHeight).toFixed(1)}px)`;
  if (sheet) { // from the corners of the thing, in %
    const at = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => red.localToWorld(new THREE.Vector3(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, i & 4 ? half.z : -half.z)).project(camera));
    const xs = at.map((c) => (c.x + 1) * 50), ys = at.map((c) => (1 - c.y) * 50), [x, y] = [Math.min(...xs), Math.min(...ys)];
    Object.assign(sheet.style, { left: `${x.toFixed(3)}%`, top: `${y.toFixed(3)}%`, width: `${(Math.max(...xs) - x).toFixed(3)}%`, height: `${(Math.max(...ys) - y).toFixed(3)}%` });
  }
  if (ring) { const s = params.get('ring') === 'eye' ? size : { x: innerWidth, y: innerHeight }; ring.setAttribute('transform', `translate(${((p.x + 1) / 2) * s.x} ${((1 - p.y) / 2) * s.y})`); }
  game.mark.style.transform = `translate3d(${((p.x + 1) / 2) * size.x}px, ${((1 - p.y) / 2) * size.y}px, 0)`;
}

// A mark on the red box, drawn over the whole window. `tags=press`: it can be pressed. `tags=own`: the page works its place out by itself, without three.js.
function worked({ x, y, z }: THREE.Vector3, { matrixWorldInverse: { elements: m }, projectionMatrix: { elements: l } }: THREE.PerspectiveCamera): { x: number; y: number } {
  const [a, b, c] = [0, 1, 2].map((i) => m[i]! * x + m[4 + i]! * y + m[8 + i]! * z + m[12 + i]!) as [number, number, number];
  return { x: (l[0]! * a + l[8]! * c) / -c, y: (l[5]! * b + l[9]! * c) / -c };
}
if (params.has('tags')) document.body.insertAdjacentHTML('beforeend', `<div class="tags" style="position:fixed;inset:0;overflow:hidden;pointer-events:none">${params.get('tags') === 'press' ? '<button style="pointer-events:auto;cursor:pointer;border:0;font:inherit;' : '<div style="'}position:absolute;background:#0ff;border-radius:12px;padding:6px 14px;color:#0ff"><span>Matterhorn</span></${params.get('tags') === 'press' ? 'button' : 'div'}></div>`);
const tag = document.querySelector<HTMLElement>('.tags > *');
// `title`: the page shows its title with a camera of its own, until `__fixture.begin()`.
let title = params.has('title') ? camera.clone() : null;
Object.assign(state, { begin: () => { title = null; } });
// `sheet`: stretched over the red box, as words are over a screen in a cockpit. `canvas`, `video`: a picture instead of a colour, a film.
if (params.has('sheet')) document.body.insertAdjacentHTML('beforeend', `<div class="sheets" style="position:fixed;inset:0;overflow:hidden;pointer-events:none"><div style="position:absolute;${/canvas|video/.test(params.get('sheet')!) ? '' : 'background:#0ff'}">${params.get('sheet') === 'canvas' ? '<canvas width="64" height="64" style="width:100%;height:100%;display:block"></canvas>' : params.get('sheet') === 'video' ? '<video muted playsinline style="width:100%;height:100%;display:block;object-fit:cover"></video>' : ''}</div></div>`);
const sheet = document.querySelector<HTMLElement>('.sheets > *'), half = new THREE.Vector3();
if (sheet) {
  red.geometry.computeBoundingBox();
  half.copy(red.geometry.boundingBox!.max);
  const film = sheet.querySelector('video'), canvas = film ? Object.assign(document.createElement('canvas'), { width: 64, height: 64 }) : sheet.querySelector('canvas'), ctx = canvas?.getContext('2d');
  if (ctx) { ctx.fillStyle = '#0ff'; ctx.fillRect(0, 0, 64, 64); }
  if (film) { film.srcObject = canvas!.captureStream(10); setInterval(() => ctx!.fillRect(0, 0, 64, 64), 100); void film.play(); }
}
const ring = params.has('ring') ? (document.body.insertAdjacentHTML('beforeend', '<svg style="position:fixed;left:0;top:0;width:100vw;height:100vh;overflow:visible;pointer-events:none"><g><circle r="24" fill="none" stroke="#0ff" stroke-width="16"/><text y="60" text-anchor="middle">12 m</text></g><g style="display:none" transform="translate(300 300)"><circle r="50" fill="#0ff"/></g></svg>'), document.querySelector('svg:last-of-type g')!) : null;

const still = params.get('pause') === 'still';
let redraws = 0;
addEventListener('resize', () => { redraws = 4; });

// `shadows`: like a page with shadows of its own: the map for what is near and the one for what is far lie side by side in one buffer. A card shows
// magenta where the near map has a shadow, on its right half, and cyan elsewhere. `told`: the page tells the renderer the place, not the buffer.
const shadows = params.has('shadows') ? (() => {
  const maps = new THREE.WebGLRenderTarget(256, 128), told = params.get('shadows') === 'told', casters = new THREE.Scene();
  const suns = [0, 1].map((i) => { const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); c.position.set(i * 50, 0, 5); return c; });
  const caster = new THREE.Mesh(new THREE.PlaneGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  caster.position.x = 0.5;
  casters.add(caster);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.ShaderMaterial({
    uniforms: { maps: { value: maps.texture } },
    vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D maps; varying vec2 st; void main() { gl_FragColor = texture2D(maps, vec2(st.x * 0.5, st.y)).r > 0.5 ? vec4(1.0, 0.0, 1.0, 1.0) : vec4(0.0, 1.0, 1.0, 1.0); }',
  }));
  card.position.set(0.8, 1.6, 1);
  scene.add(card);
  return () => {
    renderer.setClearColor(0x000000, 1);
    suns.forEach((sun, i) => {
      if (told) {
        renderer.setRenderTarget(maps);
        renderer.setViewport(i * 128, 0, 128, 128);
        renderer.setScissor(i * 128, 0, 128, 128);
        renderer.setScissorTest(true);
      } else {
        maps.viewport.set(i * 128, 0, 128, 128);
        renderer.setRenderTarget(maps);
      }
      if (told || !i) renderer.clear(); // without a scissor that is all of it
      renderer.autoClear = false;
      renderer.render(casters, sun);
      renderer.autoClear = true;
    });
    if (told) { renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); }
    renderer.setRenderTarget(null);
  };
})() : null;

const due = Number(params.get('due') ?? 0), rest = Number(params.get('every') ?? 0), copy = params.get('copy');
const flash = params.get('flash') === 'on';
let nextDue = 0, drawnAt = -Infinity, asked = 0, askedAt = NaN;
const gaps: number[] = [], steered = params.get('own') === 'plane' ? new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.2), new THREE.MeshBasicMaterial({ color: 0xffffff })) : null;
if (steered) {
  new THREE.Scene().add(steered);
  steered.onBeforeRender = (_, __, eye) => { gaps.push(eye.matrixWorld.elements[12]! - steered.matrixWorld.elements[12]!); };
  Object.assign(window, { __gaps: gaps });
}
const leaves = Number(params.get('leaves') ?? 0);
const goal = new THREE.Vector3(0, 1.6, 3);
Object.assign(state, { goal });
const frustum = params.get('cull') === 'own' ? new THREE.Frustum() : null, inView = new THREE.Matrix4();
if (params.has('shadows')) {
  const sun = new THREE.DirectionalLight(0xffffff, 0.1), map = renderer.shadowMap;
  sun.position.set(0, 10, 0);
  sun.castShadow = map.enabled = true;
  map.type = THREE.PCFShadowMap;
  scene.add(sun);
  scene.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true; });
  addEventListener('shadows-rest', () => { map.enabled = false; });
  for (const [name, on] of [['shadows-off', false], ['shadows-on', true]] as const) addEventListener(name, () => {
    map.enabled = on; // and tells no material
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  });
}
if (frustum) scene.add(new THREE.DirectionalLight(0xffffff, 0.1));
// `loads`: the scene is empty until the test says that it has loaded.
if (params.has('loads')) {
  const all = [...scene.children];
  scene.remove(...all);
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 1.8, 1, 2, 0, -1, 2, 0], 3)), new THREE.PointsMaterial({ size: 0.1 }));
  if (params.get('loads') === 'stars') scene.add(stars, new THREE.AmbientLight());
  if (!mountTitle(params, () => { scene.add(...all); })) addEventListener('fixture:loaded', () => { scene.add(...all); }, { once: true });
}
// Like a game that draws only when something changes: its race stands still until the gas is pressed.
const two = mode === 'two' ? (() => {
  const sky = params.get('how') === 'sky', how = sky ? 'over' : params.get('how') ?? 'hide', // sky: over, and behind the near world a sky by where the camera looks: green below the horizon, blue above it
     apart = how === 'camera' ? 50 : how === 'over' ? 60 : 0;
  const box = (color: number, x: number, y = 0) => {
    const material = how === 'number' ? new THREE.ShaderMaterial({
      uniforms: { which: shown, mine: { value: x < 0 ? 1 : 0 }, color: { value: new THREE.Color(color) } },
      vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float which, mine; uniform vec3 color; void main() { if (which != mine) discard; gl_FragColor = vec4(color, 1.0); }',
    }) : new THREE.MeshBasicMaterial({ color });
    const mesh = how === 'count' ? new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), material, 1) : new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), material);
    if (how === 'count') { (mesh as InstanceType<typeof THREE.InstancedMesh>).setMatrixAt(0, new THREE.Matrix4()); mesh.frustumCulled = false; }
    const world = new THREE.Group().add(mesh);
    mesh.position.set(x, 1.6 + y, 0);
    return world;
  };
  const shown = { value: 0 };
  const near = box(0xff0000, -0.8), far = how === 'over' ? box(0xffff00, -0.8, 2 * camera.position.y + apart - 3.2) : box(0xffff00, 0.8, apart), own = new THREE.Scene(), second = camera.clone();
  const buffer = () => new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType });
  const world = buffer(), kept = buffer(), planes = [1, -1].map((x) => [new THREE.Plane(new THREE.Vector3(x, 0, 0), 0)]);
  scene.background = null;
  for (const o of [...scene.children]) if ((o as { isMesh?: boolean }).isMesh) o.visible = false;
  const first = how === 'scenes' || how === 'cameras' ? own : scene;
  scene.add(near); first.add(far);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: world.texture }, more: { value: how === 'turns' ? kept.texture : null }, cw: { value: new THREE.Matrix4() }, ip: { value: new THREE.Matrix4() }, sky: { value: sky ? 1 : 0 } },
    vertexShader: 'varying vec2 st; void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D map, more; uniform mat4 cw, ip; uniform float sky; varying vec2 st; void main() {
      vec4 v = ip * vec4(st * 2.0 - 1.0, 0.0, 1.0); vec3 c = max(texture2D(map, st).rgb, texture2D(more, st).rgb);
      if (sky > 0.5 && max(c.r, c.g) < 0.3) c = (mat3(cw) * (v.xyz / v.w)).y < 0.0 ? vec3(0.0, 0.4, 0.0) : vec3(0.0, 0.0, 0.6);
      gl_FragColor = vec4(c, 1.0); }`,
    depthTest: false,
  }));
  quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), lift = camera.position.y;
  const turn = (n: number) => {
    const [show, hide] = n ? [near, far] : [far, near];
    if (how === 'hide' || how === 'turns') { show.visible = true; hide.visible = false; }
    if (how === 'take') { scene.remove(hide); scene.add(show); }
    if (how === 'move') { show.position.y = 0; hide.position.y = 1000; }
    if (how === 'camera') camera.position.y = lift + (n ? 0 : apart);
    if (how === 'over') { camera.position.y = lift + (n ? 0 : apart); camera.rotation.set(0, 0, n ? 0 : Math.PI); if (!sky || !n) camera.updateMatrixWorld(); }
    if (how === 'count') { (show.children[0] as InstanceType<typeof THREE.InstancedMesh>).count = 1; (hide.children[0] as InstanceType<typeof THREE.InstancedMesh>).count = 0; }
    if (how === 'clip') renderer.clippingPlanes = planes[1 - n]!;
    shown.value = n;
  };
  return () => {
    renderer.setClearColor(0x203038, 1);
    renderer.autoClear = false;
    renderer.setRenderTarget(world);
    renderer.clear();
    if (how !== 'turns' || state.frames % 2) {
      if (how === 'turns') { renderer.setRenderTarget(kept); renderer.clear(); }
      turn(0);
      renderer.render(first, how === 'cameras' ? second : camera);
      renderer.setRenderTarget(world);
    }
    renderer.clearDepth();
    turn(1);
    renderer.render(scene, camera);
    if (sky) { quad.material.uniforms['cw']!.value.copy(camera.matrixWorld); quad.material.uniforms['ip']!.value.copy(camera.projectionMatrixInverse); }
    renderer.clippingPlanes = [];
    renderer.setRenderTarget(null);
    renderer.autoClear = true;
    renderer.render(quad, flat);
  };
})() : null;
const quiet = params.has('quiet');
let since = 0, changes = 0;
if (quiet) addEventListener('resize', () => { changes = 2; });
function frame(time = 0): void {
  if (due) {
    if (time !== drawnAt && time + 0.88 < nextDue) return;
    if (time !== drawnAt) nextDue = nextDue < time - due ? time + due : nextDue + due;
  }
  if (quiet && time - (since ||= time) > 500 && --changes < 0) return;
  if (state.loading || time - drawnAt < rest || (leaves && (time === askedAt ? asked : (askedAt = time, ++asked)) % leaves === 0)) return;
  drawnAt = time;
  if (shooter && !document.pointerLockElement && (still ? --redraws < 0 : ++look.skipped % 3)) return;
  if (mode === 'game' || shooter) play(time);
  state.frames++;
  if (params.get('pad') !== 'off' && document.getElementById('map')?.hidden !== false) readPad(state, params.get('pad') === 'keys');
  if (params.has('stage')) { // two fighters, both always in the picture: in a narrow one the camera stands further away
    camera.position.z = 3 * Math.max(1, 1.6 / camera.aspect);
    document.documentElement.dataset.stage = `${camera.position.z.toFixed(1)}`;
    scene.onBeforeRender = (_, __, by) => { if (by === camera) document.documentElement.dataset.drawn = camera.aspect < 1.5 ? 'eye' : 'window'; };
  }
  if (params.get('matrices') === 'world') {
    camera.matrixAutoUpdate = camera.matrixWorldAutoUpdate = false;
    camera.matrixWorld.makeTranslation(0, 1.6, 3);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    if (shooter) { // what it holds: right ahead, a second camera in the same place
      handCamera.matrixAutoUpdate = handCamera.matrixWorldAutoUpdate = false;
      handCamera.matrixWorld.copy(camera.matrixWorld);
      handCamera.matrixWorldInverse.copy(camera.matrixWorldInverse);
      held.position.set(0, 1.6, 2);
    }
  }
  if (['late', 'walk'].includes(params.get('matrices') ?? '')) {
    camera.updateMatrixWorld();
    camera.position.set(params.get('matrices') === 'walk' ? (foot = -foot) : 0, 1.6, 3);
    camera.quaternion.set(0, 0, 0, 1);
  }
  if (params.get('matrices') === 'steps') { // it walks round, two steps a second
    const t = performance.now() / 1000;
    camera.position.set(4 * Math.sin(t / 2), 1.6 + 0.05 * Math.sin(t * 4 * Math.PI), 4 * Math.cos(t / 2));
  }
  if (params.get('matrices') === 'ahead') { // slowly past the boxes, by the clock of the frame
    const n = Number(params.get('steps') ?? 0), t = time / 1000;
    camera.position.x = ((n ? Math.floor(t * n) / n : t) % 20) * Number(params.get('pace') ?? 0.05);
  }
  if (params.get('matrices') === 'chase') { // it asks where the camera is (what stands in its way), and then moves it a part of the way
    camera.updateMatrixWorld();
    camera.position.lerp(goal, 0.04);
  }
  if (frustum) {
    camera.rotation.x = 1.5;
    camera.updateWorldMatrix(true, false);
    red.visible = frustum.setFromProjectionMatrix(inView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsObject(red);
  }
  if (flash) red.visible = state.frames % 2 === 1;
  spinner.rotation.y += 0.02;
  shadows?.();
  if (state.waits) {
    renderer.setRenderTarget(aside);
    renderer.render(scene, above);
    renderer.setRenderTarget(null);
    return;
  }
  lookThrough?.();
  if (two) two();
  else if (wetRoom) wetRoom();
  else if (cabin) cabin.render();
  else if (engine) engine.render();
  else if (composer && (state as { race?: boolean }).race) renderer.render(scene, chase);
  else if (composer && title) renderer.render(scene, title);
  else if (composer) {
    if (params.get('call') === 'resized' && renderer.getViewport(new THREE.Vector4()).height !== innerHeight) renderer.setDrawingBufferSize(innerWidth, innerHeight, 0.9);
    composer.renderToScreen = !state.astray;
    composer.render();
    call?.();
    if (inset) { inset(); renderer.setClearColor(0x203040, 1); renderer.setViewport(0, 0, innerWidth, innerHeight); }
    if (state.astray) return;
  }
  else if (hdr) {
    if (before) {
      lamp.visible = false;
      renderer.setRenderTarget(before);
      renderer.render(scene, camera);
      lamp.visible = true;
    }
    if (params.get('mirror') === 'looks') { // the water shows what a camera sees that looks up as steeply as the player's looks down
      const ahead = camera.getWorldDirection(new THREE.Vector3()).toArray(); // which way is the player to go? Before the camera is placed
      camera.rotation.x = 0.5;
      camera.updateMatrixWorld();
      const { below } = hdr, way = camera.getWorldDirection(new THREE.Vector3());
      below.copy(camera);
      below.position.y = -camera.position.y;
      way.y *= -1;
      below.lookAt(below.position.clone().add(way));
      below.updateMatrixWorld();
      Object.assign(state, { ahead, mirror: way.toArray(), mirrorLens: below.projectionMatrix.elements.slice(), lens: camera.projectionMatrix.elements.slice() });
    }
    if (river) reflect();
    if (params.has('straight')) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    if (!river) {
      renderer.setRenderTarget(hdr.reflection);
      renderer.render(scene, hdr.below);
    }
    renderer.setRenderTarget(hdr.world);
    renderer.render(scene, camera);
    if (steered) {
      steered.position.set(camera.position.x, 1.2, 0);
      renderer.autoClear = false;
      renderer.render(steered.parent as THREE.Scene, camera);
      renderer.autoClear = true;
    }
    renderer.setRenderTarget(null);
    if (hdr.steps) hdr.steps(); else renderer.render(hdr.quad, hudCamera);
  }
  else if (turns) turned(() => renderer.render(scene, camera));
  else {
    if (inset) { renderer.setClearColor(0x203040, 1); renderer.setViewport(0, 0, innerWidth, innerHeight); }
    shine?.update(renderer, scene);
    if (face?.drawn) drawFace(face); // only when somebody asks for a new one
    renderer.render(scene, slant ?? camera);
    inset?.();
  }
  wetAfter?.();
  if (gauges) {
    const small = params.get('flat') === 'corner';
    renderer.autoClear = false;
    renderer.clearDepth();
    if (small) renderer.setViewport(10, 10, 120, 120);
    renderer.render(gauges.scene, gauges.camera);
    if (small) renderer.setViewport(0, 0, innerWidth, innerHeight);
    renderer.autoClear = true;
  }
  if (over) { // straight to the screen, with no buffer
    renderer.autoClear = false;
    if (near) renderer.getContext().depthRange(0, 0.05); else renderer.clearDepth();
    renderer.render(handScene, handCamera);
    if (near) renderer.getContext().depthRange(0, 1);
    renderer.autoClear = true;
  }
  if (layer && (window as unknown as { __armed?: boolean }).__armed) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), alpha = renderer.getClearAlpha(), was = renderer.getRenderTarget();
    layer.buffer.setSize(size.x, size.y);
    renderer.setRenderTarget(layer.buffer);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.render(handScene, handCamera);
    renderer.setRenderTarget(was);
    renderer.setClearAlpha(alpha);
    renderer.autoClear = false;
    renderer.render(layer.pane, hudCamera);
    renderer.autoClear = true;
  }
  if (mode === 'layers') {
    const { mask } = camera.layers;
    camera.layers.set(3);
    renderer.autoClear = false;
    renderer.render(scene, camera);
    camera.layers.mask = mask;
  }
  renderer.autoClear = false;
  if (params.get('hud') !== 'off') renderer.render(hud, hudCamera);
  renderer.autoClear = true;
  beside?.();
  if (!copy || !renderer.xr.isPresenting) finish?.drawImage(renderer.domElement, 0, 0); // slow without a graphics card
  if (finish && params.get('lamps') === 'glow' && !renderer.xr.isPresenting) {
    Object.assign(finish, { filter: 'brightness(0.55) contrast(3) brightness(1.8) blur(14px)', globalCompositeOperation: 'lighter' });
    finish.drawImage(renderer.domElement, 0, 0);
    Object.assign(finish, { filter: 'brightness(4)', globalCompositeOperation: 'source-over' });
  }
  if (copy && cabin!.asked() > (Number(copy) || renderer.domElement.height)) throw new Error('Copy rect is out of bounds of external image');
}

// Like the cards of a menu, or a map: drawn by a second renderer, on a canvas of its own over the game.
let beside: (() => void) | null = null;
if (params.get('ui') === 'closed') { // a globe in a dialog: drawn once in advance, larger than the game, and then hidden
  const globe = new THREE.WebGLRenderer(), world = new THREE.Scene(), eye = new THREE.PerspectiveCamera(12, 1, 0.1, 220);
  world.background = new THREE.Color(0); eye.position.z = 114;
  globe.domElement.id = 'globe'; globe.setSize(innerWidth * 2, innerHeight * 2, false);
  document.body.append(globe.domElement);
  globe.render(world, eye);
  globe.domElement.style.display = 'none';
}
if (params.get('ui') === 'beside') {
  const second = new THREE.WebGLRenderer({ alpha: true }), world = new THREE.Scene(), eye = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 10);
  second.setPixelRatio(1.5); // sharper than the game
  second.setSize(innerWidth, innerHeight);
  Object.assign(second.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
  document.body.append(second.domElement);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshBasicMaterial({ color: 0x00ffff }));
  card.position.set(-0.8, 0.3, -3);
  world.add(card);
  beside = () => second.render(world, eye);
  // From the hero who moves to a weapon that stands there: drawn once, when it has been loaded.
  state.shop = () => {
    beside = null;
    setTimeout(() => { card.material.color.set(0xffff00); second.render(world, eye); }, 300);
  };
}

// Like a story before the game: its pictures are drawn without three.js, on a canvas of their own over the whole window.
state.story = (on: boolean) => {
  document.querySelector('#film')?.remove();
  beside = null;
  if (!on) return;
  document.body.insertAdjacentHTML('beforeend', '<div id="film" style="position:fixed;inset:0"><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas><button style="position:absolute;right:20px;bottom:20px">Skip</button></div>');
  const canvas = document.querySelector<HTMLCanvasElement>('#film canvas')!, gl = canvas.getContext('webgl')!, program = gl.createProgram()!;
  Object.assign(canvas, { width: innerWidth, height: innerHeight });
  for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, 'void main() { gl_FragColor = vec4(0.0, 1.0, 1.0, 1.0); }']] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, canvas.width, canvas.height);
  beside = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
};

// Like a game that makes a new renderer for each of its worlds: this one is over.
let closed = false;
state.close = () => {
  closed = true;
  renderer.setAnimationLoop(null);
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.remove();
};

if (copy) { const tick = (time?: number) => { frame(time); requestAnimationFrame(tick); }; tick(); }
else if (mode === 'animloop') renderer.setAnimationLoop(frame);
else {
  // r3f: like React Three Fiber, which hands its loop to renderer.xr for the time of a session.
  const tick = (time?: number) => { if (closed) return; requestAnimationFrame(tick); if ((mode !== 'r3f' && !params.has('stops')) || !renderer.xr.isPresenting) frame(time); };
  tick();
}
if (mode === 'r3f') {
  renderer.xr.addEventListener('sessionstart', () => renderer.xr.setAnimationLoop(frame));
  renderer.xr.addEventListener('sessionend', () => renderer.xr.setAnimationLoop(null));
}

/** A level that is loaded while the game goes on: the light of its sky is drawn once, into a picture of its own. Returns how bright it came out, sharp and blurred. */
Object.assign(window, { loadSky: () => {
  const sky = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide })));
  const light = pmrem.fromScene(sky, 0, 0.1, 100);
  // One of the six views, and a blurred copy of it: rough things take their light from there. New versions keep them in the levels of a cube, old ones side by side in a flat picture.
  const gl = renderer.getContext() as WebGL2RenderingContext, cube = !!(light as { isWebGLCubeRenderTarget?: boolean }).isWebGLCubeRenderTarget;
  const texture = (renderer.properties.get(light.texture) as { __webglTexture: WebGLTexture }).__webglTexture, old = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, own = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, own);
  const at = (y: number, level: number) => {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, cube ? gl.TEXTURE_CUBE_MAP_POSITIVE_X : gl.TEXTURE_2D, texture, cube ? level : 0);
    const pixel = new Float32Array(4);
    gl.readPixels(cube ? 4 : 64, cube ? 4 : y, 1, 1, gl.RGBA, gl.FLOAT, pixel);
    return pixel[0]!;
  };
  const bright = [at(64, 0), at(576, 3)];
  gl.bindFramebuffer(gl.FRAMEBUFFER, old);
  gl.deleteFramebuffer(own);
  pmrem.dispose();
  return bright;
} });
