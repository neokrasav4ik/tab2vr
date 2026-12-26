// Test scene that behaves like a typical three.js game.
//   ?mode=raf | animloop | composer | normals | hdr | water | layers | r3f | game   how it draws its frames (hdr: a reflection, an HDR buffer, its own final shader;
//                                               normals: composer, which draws the world once more in the colours of its normals, as for ambient occlusion;
//                                               water: hdr, and before it the scene is drawn for a shader to read, from a camera in a boat;
//                                               layers: the world in two parts, by layers;
//                                               shooter: game, looks around with the mouse only, holds a magenta box, draws every 3rd frame when it has no mouse;
//                                               game: composer, moves by the time of the frame, follows the window's size, HTML mark on the red box)
//                                               cockpit: the view from a car: the world, and the car around the driver in a scene of its own with a second camera
//                                               near its zero point; a lamp's view of a heavier world goes into a larger buffer; it follows the window only after a while)
//   ?later=on                          cockpit: draws a magenta box into the buffer of the world afterwards, behind a pane that shows a copy of what is there so far
//   ?glow=on                            cockpit: things whose shader takes the root of what is zero at their edges, and a glow of the page's own: it makes
//                                               the picture small, smears it widely, and adds it to the buffer of the world,
//                                               where the red at the bottom gets below zero
//   ?hands=move                        cockpit: every other second the driver's hands move, and the page draws how fast with the camera of the car
//   ?mirror=looks                      hdr: its player looks up, and the camera of the reflection down as steeply: it asks the player's where it looks
//   ?bend=<n>                          cockpit: bends its finished picture like a lens
//   ?reversed                          any: the depth buffer the other way round, as games with far views ask for
//   ?reversed=draw                     raf, composer: the same, but the page turns it round itself, for its draws of the world only
//   ?stops                             raf, composer: the page's own loop stands still while three.js says that a headset is on
//   ?finish=canvas                     any: three.js draws a dark picture to a canvas that nobody sees, and the page makes it bright on another one
//   ?copy=canvas | <n>                 cockpit: copies as many pixels from the canvas of three.js as it has asked for, and like WebGPU fails when there are fewer;
//                                               <n>: when they are more than n high. It asks for its next frame at the end of each
//   ?matrices=own                     shooter: composes the cameras' matrices itself, places the held box's camera from its own numbers,
//                                               and takes a frame without any time for a whole step
//   ?matrices=world                   any: writes where its camera is in the world itself, and switches three.js's own calculation off
//   ?hud=off                          no magenta mark of a HUD in the corner: tab2vr hangs it before the player, wherever he looks
//   ?matrices=late                    any: updates its camera before it places it for the frame
//   ?matrices=walk                    the same, and it takes a step in each frame
//   ?culls=early                      game: draws only what its camera would see where it stood in the last frame, and asks for that place before it moves
//   ?lod=<n>                          any: from n units away the thing at the left is a yellow ball instead of a light blue box (THREE.LOD)
//   ?hand=apart                       shooter: the held box is in a scene of its own, around a camera that never moves
//   ?hand=over                        raf: the held box is a second scene that is drawn over the world, both straight to the screen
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
//   ?spot=on                            composer: its last step draws a spot in the middle of the picture
//   ?trail=on                           composer: what has been seen fades out over the next frames
//   ?drive=walk | steps | car | plane | board | above | range     game: W, A, S and D walk, drive a car, or steer what flies by itself
//   ?cull=own                           looks up, and leaves out the red box itself when that is not in view
//   ?flash=on                           the red box is there in every other frame only, like the flash of a shot
//   ?asks=eye                           before every second draw it asks the camera it gets where that looks
//   ?leaves=<n>                         leaves out every n-th frame, as a page does that keeps to less than the screen shows
//   ?steps=<n>                          with matrices=ahead: goes in steps, n of them in a second, as many as fit into the time gone by
//   ?pace=<m/s>                         with matrices=ahead: how fast it goes
//   ?every=<ms>                         keeps to that long between its frames, and does nothing when it is asked sooner
//   ?ui=menu | hud | form | list | column | tools | named | broad | icons | result | map | canvas | eye-hud | picture | dash | beside | closed      HTML interface over the canvas
//   ?shadows=switch                    any: a lamp with shadows; the events shadows-off and shadows-on switch them as a page does that finds itself slow, shadows-rest leaves their maps
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { AfterimagePass } from 'three/examples/jsm/postprocessing/AfterimagePass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mountPage, readPad } from './page';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') ?? 'raf';
const renderer = new THREE.WebGLRenderer({ antialias: true, reversedDepthBuffer: params.has('reversed') && params.get('reversed') !== 'draw' });
renderer.setSize(innerWidth, innerHeight);
const container = params.get('size') === 'container' ? document.createElement('div') : null;
if (container) container.style.cssText = 'position:fixed;inset:0';
const finished = params.get('finish') === 'canvas' ? document.createElement('canvas') : null;
if (finished) Object.assign(finished, { width: innerWidth, height: innerHeight });
document.body.append(finished ?? container ?? renderer.domElement);
const finish = finished?.getContext('2d', { alpha: false });
if (finish) finish.filter = 'brightness(4)';
container?.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(finished ? 0x101828 : 0x4060a0);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 100);
const above = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 50), aside = new THREE.WebGLRenderTarget(128, 128); // a map of the world, for a page that waits
above.position.y = 20;
above.lookAt(0, 0, 0);
camera.position.set(0, 1.6, 3);
let foot = 0.05;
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
scene.add(mirror);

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

const turns = params.get('reversed') === 'draw';
/** A finer depth for one draw: the renderer itself was made with the usual one. */
function turned(draw: () => void): void {
  const { depth } = renderer.state.buffers as unknown as { depth: { setReversed(on: boolean): void } }, e = camera.projectionMatrix.elements, own = [2, 6, 10, 14].map((i) => e[i]!);
  const mark = (on: boolean) => { (camera as unknown as { _reversedDepth: boolean })._reversedDepth = on; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); depth.setReversed(on); };
  for (const i of [2, 6, 10, 14]) e[i] = (e[i + 1]! - e[i]!) / 2;
  mark(true);
  try { draw(); } finally { [2, 6, 10, 14].forEach((i, k) => { e[i] = own[k]!; }); mark(false); }
}

let composer: EffectComposer | null = null;
const shooter = mode === 'shooter', behind = Number(params.get('behind') ?? 0);
const handScene = new THREE.Scene(), handCamera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 5);
const held = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xff00ff }));
handScene.add(held);
const near = params.get('hand') === 'range', over = near || params.get('hand') === 'over';
if (over) held.position.set(0.1, -0.08, -0.6);
if (mode === 'composer' || mode === 'normals' || mode === 'game' || shooter) {
  composer = new EffectComposer(renderer);
  const world = new RenderPass(scene, camera);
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
  if (params.get('trail') === 'on') composer.addPass(new AfterimagePass(0.85));
  composer.addPass(new ShaderPass(CopyShader));
  if (params.get('spot') === 'on') composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec2 r = vUv - 0.5; gl_FragColor = dot(r, r) < 0.004 ? vec4(1.0, 0.0, 1.0, 1.0) : texture2D(tDiffuse, vUv); }' }));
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
    const long = Math.max(innerWidth, innerHeight), k = (limit ? Math.min(limit, long) : long) / long;
    // `exact`: that limits the canvas, too, and the last step wants to meet each pixel once.
    if (params.has('exact')) renderer.setSize(Math.round(innerWidth * k), Math.round(innerHeight * k), false); else renderer.setSize(innerWidth, innerHeight);
    asked = innerHeight;
    const holder = params.has('holder') ? renderer.domElement.parentElement : null; // it asks what its canvas is in at that moment
    for (const t of [outside, inside]) t.setSize(Math.round((holder?.clientWidth ?? innerWidth) * k), Math.round((holder?.clientHeight ?? innerHeight) * k));
    for (const c of [camera, driver]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
  };
  // `puts=frame`: the new size waits for the next frame, not for the window to come to rest.
  addEventListener('resize', () => {
    if (params.get('puts') === 'frame') { waits ||= requestAnimationFrame(() => { waits = 0; fit(); }); return; }
    clearTimeout(waits); waits = window.setTimeout(() => { fit(); }, 100);
  });
  return {
    asked: () => asked,
    outside, fit, bend: quad.material.uniforms['bend']!,
    render() {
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
}
const look = { clock: 0, yaw: 0, pitch: 0, shots: 0, skipped: 0 };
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
let wetAfter: (() => void) | null = null;
// `wet`: a pane in front of the red box shows, in magenta, what the page has copied from the screen in the middle of drawing its world. As wide as the drawing buffer says. `wet=after`: copied when the world is finished, and drawn over it.
if (params.has('wet')) {
  scene.remove(mirror); // it draws the pane into a small picture of its own with several samples, and there is no copying from that
  const size = new THREE.Vector2(), seen = { value: null as THREE.FramebufferTexture | null };
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.ShaderMaterial({ uniforms: { seen }, depthWrite: false,
    vertexShader: 'varying vec4 at; void main() { gl_Position = at = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D seen; varying vec4 at; void main() { vec3 c = texture2D(seen, at.xy / at.w * 0.5 + 0.5).rgb; gl_FragColor = vec4(c.r, 0.0, c.r > 0.4 && c.g < 0.25 ? 1.0 : 0.0, 1.0); }' }));
  pane.position.set(0, 1.6, 2.2);
  pane.renderOrder = 9;
  const take = (r: THREE.WebGLRenderer) => {
    r.getDrawingBufferSize(size);
    if (seen.value?.image.width !== size.x || seen.value.image.height !== size.y) { seen.value?.dispose(); seen.value = new THREE.FramebufferTexture(size.x, size.y); }
    if (Number(THREE.REVISION) < 165) (r.copyFramebufferToTexture as unknown as (p: THREE.Vector2, t: THREE.Texture) => void)(new THREE.Vector2(), seen.value); else r.copyFramebufferToTexture(seen.value);
  };
  if (params.get('wet') !== 'after') { pane.onBeforeRender = take; scene.add(pane); } else {
    const own = new THREE.Scene();
    own.add(pane);
    wetAfter = () => { take(renderer); const { autoClear } = renderer; renderer.autoClear = false; renderer.render(own, camera); renderer.autoClear = autoClear; };
  }
}

const drive = params.get('drive'), keys = new Set<string>(), car = { speed: 0, yaw: 0, turns: 0 };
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
if (drive === 'above') scene.add(new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x305030 })));
function move(): void {
  if (!drive) return;
  if (drive === 'range') return;
  if (drive === 'above') { camera.position.set(0, 20, 20 / Math.tan(Math.PI / 3)); camera.rotation.set(-Math.PI / 3, 0, 0); return; }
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
  const p = red.position.clone().project(camera);
  const size = renderer.getSize(new THREE.Vector2());
  // Names over things as most pages have them: HTML, moved to where three.js says the thing is.
  if (tag) tag.style.transform = `translate(-50%, -300%) translate(${(((p.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - p.y) / 2) * innerHeight).toFixed(1)}px)`;
  if (ring) { const s = params.get('ring') === 'eye' ? size : { x: innerWidth, y: innerHeight }; ring.setAttribute('transform', `translate(${((p.x + 1) / 2) * s.x} ${((1 - p.y) / 2) * s.y})`); }
  game.mark.style.transform = `translate3d(${((p.x + 1) / 2) * size.x}px, ${((1 - p.y) / 2) * size.y}px, 0)`;
}

// A mark on the red box, drawn over the whole window.
if (params.has('tags')) document.body.insertAdjacentHTML('beforeend', `<div class="tags" style="position:fixed;inset:0;overflow:hidden;pointer-events:none"><div style="position:absolute;background:#0ff;border-radius:12px;padding:6px 14px;color:#0ff"><span>Matterhorn</span></div></div>`);
const tag = document.querySelector<HTMLElement>('.tags > div');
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

const rest = Number(params.get('every') ?? 0), copy = params.get('copy');
const flash = params.get('flash') === 'on';
let drawnAt = -Infinity, asked = 0;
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
  addEventListener('fixture:loaded', () => { scene.add(...all); }, { once: true });
}
function frame(time = 0): void {
  if (state.loading || time - drawnAt < rest || (leaves && ++asked % leaves === 0)) return;
  drawnAt = time;
  if (shooter && !document.pointerLockElement && (still ? --redraws < 0 : ++look.skipped % 3)) return;
  if (mode === 'game' || shooter) play(time);
  state.frames++;
  if (params.get('pad') !== 'off' && document.getElementById('map')?.hidden !== false) readPad(state, params.get('pad') === 'keys');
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
  if (cabin) cabin.render();
  else if (engine) engine.render();
  else if (composer && (state as { race?: boolean }).race) renderer.render(scene, chase);
  else if (composer) {
    composer.renderToScreen = !state.astray;
    composer.render();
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
    renderer.setRenderTarget(hdr.reflection);
    renderer.render(scene, hdr.below);
    renderer.setRenderTarget(hdr.world);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    if (hdr.steps) hdr.steps(); else renderer.render(hdr.quad, hudCamera);
  }
  else if (turns) turned(() => renderer.render(scene, camera));
  else renderer.render(scene, camera);
  wetAfter?.();
  if (over) { // straight to the screen, with no buffer
    renderer.autoClear = false;
    if (near) renderer.getContext().depthRange(0, 0.05); else renderer.clearDepth();
    renderer.render(handScene, handCamera);
    if (near) renderer.getContext().depthRange(0, 1);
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
