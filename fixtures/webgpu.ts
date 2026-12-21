// Test scene on WebGPURenderer.
//   ?mode=raf | animloop | pipeline | closed | r3f
//       pipeline: the page draws through a RenderPipeline with bloom; closed: the same, with a transparent sky,
//       a camera on its own layer and a pipeline that hides its nodes in a function; r3f: like React Three Fiber,
//       hands its loop to renderer.xr when a session starts, and keeps the usual one
//   ?ui=menu | hud | form               HTML interface over the canvas
//   ?webgl                              WebGPURenderer without WebGPU
import * as THREE from 'three/webgpu';
import { Fn, pass, reflector, vec4 } from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { mountPage, readPad } from './page';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') ?? 'raf';
const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.has('webgl') });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4060a0);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 1.6, 3);

const box = (color: number, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  scene.add(m);
  return m;
};
// Red is straight ahead and close: its position differs between the eyes. Tone mapping makes pure red pinkish, hence the darker ones.
box(0xc00000, 0, 1.6, 1.8);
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

let pipeline: THREE.RenderPipeline | null = null;
if (mode === 'pipeline' || mode === 'closed') {
  const world = pass(scene, camera).getTextureNode();
  const picture = world.add(bloom(world, 0.3));
  pipeline = new THREE.RenderPipeline(renderer, mode === 'closed' ? Fn(() => vec4(picture.rgb, world.a))() : picture);
}
if (mode === 'closed') {
  scene.background = null;
  renderer.setClearColor(0, 0);
  renderer.domElement.style.backgroundColor = 'rgb(0, 255, 255)';
  camera.layers.set(3);
  scene.traverse((o) => o.layers.enable(3));
}

const state = mountPage(params);
// While it loads, the page draws nothing, but gets the next scene ready between frames.
state.worlds = 0;
scene.onBeforeRender = () => { state.worlds!++; };
state.prepare = () => { pipeline?.render(); };
function frame(time?: number): void {
  state.frames++;
  if (typeof time !== 'number') state.events.push('a frame without a time');
  readPad(state);
  if (state.loading) return;
  spinner.rotation.y += 0.02;
  if (pipeline) pipeline.render();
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
