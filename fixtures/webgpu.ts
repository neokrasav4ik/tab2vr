// Test scene on WebGPURenderer.
//   ?mode=raf | animloop | pipeline     pipeline: the page draws through a RenderPipeline with bloom
//   ?ui=menu | hud | form               HTML interface over the canvas
//   ?webgl                              WebGPURenderer without WebGPU
import * as THREE from 'three/webgpu';
import { pass, reflector } from 'three/tsl';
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
if (mode === 'pipeline') {
  const world = pass(scene, camera).getTextureNode();
  pipeline = new THREE.RenderPipeline(renderer, world.add(bloom(world, 0.3)));
}

const state = mountPage(params);
function frame(): void {
  state.frames++;
  readPad(state);
  spinner.rotation.y += 0.02;
  if (pipeline) pipeline.render();
  else renderer.render(scene, camera);
}

await renderer.init();
if (mode === 'animloop') void renderer.setAnimationLoop(frame);
else {
  const tick = () => { requestAnimationFrame(tick); frame(); };
  tick();
}
