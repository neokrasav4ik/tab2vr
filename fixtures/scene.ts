// Test scene that behaves like a typical three.js game.
//   ?mode=raf | animloop | composer | hdr | layers   how it draws its frames (hdr: a reflection, an HDR buffer, its own final shader;
//                                               layers: the world in two parts, by layers)
//   ?ui=menu | hud | form               HTML interface over the canvas
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') ?? 'raf';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4060a0);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 1.6, 3);
scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 3));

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
const mirror = new Reflector(new THREE.PlaneGeometry(3, 1), { textureWidth: 128, textureHeight: 128 });
mirror.position.set(0, 0.6, -1);
scene.add(mirror);

// A flat overlay drawn over the finished picture.
const hud = new THREE.Scene();
const hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xff00ff }));
badge.position.set(-0.85, -0.85, 0);
hud.add(badge);

let composer: EffectComposer | null = null;
if (mode === 'composer') {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(CopyShader));
}

// The same grey as on the wall comes out of the page's own shaders too, which know nothing about colour spaces.
let hdr: { world: THREE.WebGLRenderTarget; reflection: THREE.WebGLRenderTarget; below: THREE.PerspectiveCamera; quad: THREE.Mesh } | null = null;
if (mode === 'hdr') {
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

// Cyan blocks are easy to find in a screenshot. The menu is in the middle, the HUD in the corner.
const ui = document.createElement('div');
ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:40px monospace;color:#0ff';
const place = (css: string, text: string, className = '') => {
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;' + css;
  el.className = className;
  el.textContent = text;
  ui.append(el);
};
if (params.get('ui') === 'menu') {
  place('left:560px;top:300px', '██████', 'selected');
  place('left:560px;top:400px;opacity:.2', 'fading');
  place('left:560px;top:450px;width:100px;height:0;overflow:hidden', 'clipped');
  place('left:560px;top:500px;display:none', 'hidden');
}
if (params.get('ui') === 'hud') place('left:300px;top:200px', '██████');
if (params.get('ui') === 'form') {
  // A menu that knows only the mouse. Above the emulator, which covers the page with its own layer.
  ui.style.zIndex = '1000';
  ui.insertAdjacentHTML('beforeend', `<div role="menu" style="position:absolute;left:400px;top:200px;pointer-events:auto;font-size:24px">
    <p aria-selected="true">Menu</p>
    <button id="start" style="width:300px;height:60px">Start</button><br><br>
    <select id="level" style="width:300px;height:50px"><option>Easy<option>Normal<option>Hard</select><br><br>
    <input id="volume" type="range" min="0" max="100" value="50" style="width:300px;height:40px">
    <div id="list" style="height:60px;width:300px;overflow:auto"><div style="height:400px">Long list</div></div></div>`);
}
document.body.append(ui);

const state = { frames: 0, connected: 0, pressed: [] as number[], axes: [] as number[], events: [] as string[] };
for (const type of ['click', 'change'] as const) {
  addEventListener(type, (e) => { state.events.push(type + ' ' + ((e.target as HTMLElement).id || (e.target as HTMLElement).localName)); });
}
Object.assign(window, { __fixture: state });
addEventListener('gamepadconnected', () => { state.connected++; });

function frame(): void {
  state.frames++;
  const pad = navigator.getGamepads()[0];
  state.pressed = pad ? pad.buttons.flatMap((b, i) => (b.pressed ? [i] : [])) : [];
  state.axes = pad ? [...pad.axes] : [];
  spinner.rotation.y += 0.02;
  if (composer) composer.render();
  else if (hdr) {
    renderer.setRenderTarget(hdr.reflection);
    renderer.render(scene, hdr.below);
    renderer.setRenderTarget(hdr.world);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(hdr.quad, hudCamera);
  }
  else renderer.render(scene, camera);
  if (mode === 'layers') {
    const { mask } = camera.layers;
    camera.layers.set(3);
    renderer.autoClear = false;
    renderer.render(scene, camera);
    camera.layers.mask = mask;
  }
  renderer.autoClear = false;
  renderer.render(hud, hudCamera);
  renderer.autoClear = true;
}

if (mode === 'animloop') renderer.setAnimationLoop(frame);
else {
  const tick = () => { requestAnimationFrame(tick); frame(); };
  tick();
}
