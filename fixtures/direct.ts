// Test scene that draws with WebGPU itself, without three.js.
//   ?zup                 the page's world has z up, not y
//   ?still               the camera is written only when it changes, and it doesn't
//   ?limit=20            the page skips frames to stay at this rate
//   ?origin              the camera starts in the middle of the world, looking along an axis, and then goes to its place
//   ?preview             a second canvas shows something small, too
//   ?swim                the mouse turns the view, arrows and other keys swim; the menu that says so is back when the mouse is let go
//   ?older               a spot in the sky that is blended with the picture of the last frame, as clouds are
//   ?ui=menu | hud | form   HTML interface over the canvas
import { mountPage, readPad } from './page';

type V = [number, number, number];
const params = new URLSearchParams(location.search);
const zup = params.has('zup'), limit = +(params.get('limit') ?? 0);
const world = ([x, y, z]: V): V => (zup ? [x, -z, y] : [x, y, z]);

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; };
const mul = (a: DOMMatrix, b: DOMMatrix) => a.multiply(b);
/** Right-handed, depth 0…1. */
function perspective(fov: number, aspect: number, near: number, far: number): DOMMatrix {
  const f = 1 / Math.tan((fov * Math.PI) / 360);
  return new DOMMatrix([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, far / (near - far), -1, 0, 0, (near * far) / (near - far), 0]);
}
function lookAt(eye: V, at: V, up: V): DOMMatrix {
  const b = unit(sub(eye, at)), r = unit(cross(up, b)), u = cross(b, r);
  return new DOMMatrix([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, eye), -dot(u, eye), -dot(b, eye), 1]);
}

const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
document.body.append(canvas);
const adapter = await navigator.gpu.requestAdapter();
const device = await adapter!.requestDevice();
const context = canvas.getContext('webgpu')!;
const format = navigator.gpu.getPreferredCanvasFormat();
context.configure({ device, format });

const preview = params.has('preview') ? document.createElement('canvas') : null, small = preview?.getContext('webgpu');
if (preview) { preview.width = 64; preview.height = 72; preview.style.cssText = 'position:fixed;left:0;bottom:0'; document.body.append(preview); }
small?.configure({ device, format });

const module = device.createShaderModule({ code: `
struct Camera { toScreen: mat4x4f, toWorld: mat4x4f, eye: vec4f, ball: vec4f }
struct Box { at: vec4f, color: vec4f }
@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage> boxes: array<Box>;
struct Point { @builtin(position) at: vec4f, @location(0) color: vec4f }
@vertex fn box(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> Point {
  let side = v / 6u;
  let corners = array(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  let c = vec3f(corners[v % 6u], select(-1.0, 1.0, side > 2u)) * 0.25;
  let p = select(select(c.zxy, c.yzx, side % 3u == 1u), c, side % 3u == 0u);
  return Point(camera.toScreen * vec4f(p + boxes[n].at.xyz, 1), boxes[n].color);
}
@fragment fn plain(p: Point) -> @location(0) vec4f { return p.color; }

@group(0) @binding(2) var picture: texture_2d<f32>;
@vertex fn whole(@builtin(vertex_index) i: u32) -> Point {
  let p = vec2f(f32(i & 1u) * 4 - 1, f32(i >> 1u) * 4 - 1);
  return Point(vec4f(p, 0, 1), vec4f(p, 0, 0));
}
// A ball that only this shader knows of: it needs the inverse matrix and where the camera is.
@fragment fn finish(p: Point) -> @location(0) vec4f {
  let far = camera.toWorld * vec4f(p.color.xy, 1, 1);
  let ray = normalize(far.xyz / far.w - camera.eye.xyz);
  let to = camera.ball.xyz - camera.eye.xyz;
  let near = dot(to, ray);
  if (near > 0 && length(to - ray * near) < 0.2) { return vec4f(0.8, 0, 0.8, 1); }
  return textureLoad(picture, vec2i(p.at.xy), 0);
}
struct Older { right: vec4f, up: vec4f, ahead: vec4f }
@group(0) @binding(3) var<uniform> older: Older;
@group(0) @binding(4) var soft: sampler;
// White where the page looks to (0.35, 0.25, -1), but it takes many frames that agree on where that is.
@fragment fn sky(p: Point) -> @location(0) vec4f {
  let far = camera.toWorld * vec4f(p.color.xy, 1, 1);
  let ray = normalize(far.xyz / far.w - camera.eye.xyz);
  let now = vec4f(select(0.0, 1.0, dot(ray, normalize(SPOT)) > 0.998));
  let before = vec2f(dot(ray, older.right.xyz), dot(ray, older.up.xyz)) / max(dot(ray, older.ahead.xyz), 0.0001);
  return mix(now, textureSampleLevel(picture, soft, before * vec2f(0.5, -0.5) + 0.5, 0), 0.9);
}
@group(0) @binding(5) var skies: texture_2d<f32>;
@fragment fn paint(p: Point) -> @location(0) vec4f {
  if (textureLoad(skies, vec2i(p.at.xy / 2), 0).r < 0.5) { discard; }
  return vec4f(0, 1, 1, 1);
}`.replace('SPOT', `vec3f(${world([0.35, 0.25, -1]).join()})`) });
const boxes: Array<[V, number[]]> = [[[0, 1.6, 1.8], [0.75, 0, 0, 1]], [[0, 1.6, 4.5], [0.6, 0.6, 0, 1]], [[-1.5, 1.6, 0], [0, 0.75, 0, 1]]];
const { UNIFORM, COPY_DST, STORAGE } = GPUBufferUsage;
const boxBuffer = device.createBuffer({ size: boxes.length * 32, usage: STORAGE | COPY_DST });
device.queue.writeBuffer(boxBuffer, 0, new Float32Array(boxes.flatMap(([at, color]) => [...world(at), 1, ...color])));
const depthStencil: GPUDepthStencilState = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' };
const pipeline = (vertex: string, fragment?: string, depth = true) => device.createRenderPipeline({
  layout: 'auto', vertex: { module, entryPoint: vertex }, ...(depth && { depthStencil }),
  ...(fragment && { fragment: { module, entryPoint: fragment, targets: [{ format }] } }),
});
const draw = pipeline('box', 'plain'), shade = pipeline('box'), finish = pipeline('whole', 'finish', false);
const { RENDER_ATTACHMENT, TEXTURE_BINDING } = GPUTextureUsage;
const texture = (w: number, h: number, f: GPUTextureFormat) => device.createTexture({ size: [w, h], format: f, usage: RENDER_ATTACHMENT | TEXTURE_BINDING });

/** The player, a map from above and a lamp use the same shader. */
const view = (p: GPURenderPipeline) => {
  const buffer = device.createBuffer({ size: 160, usage: UNIFORM | COPY_DST });
  return { buffer, group: device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: { buffer: boxBuffer } }] }) };
};
const player = view(draw), map = view(draw), lamp = view(shade);
const mapColor = texture(128, 128, format), mapDepth = texture(128, 128, 'depth32float'), shadow = texture(512, 512, 'depth32float');
const withSky = params.has('older'), sky = withSky ? pipeline('whole', 'sky', false) : null, paint = withSky ? pipeline('whole', 'paint', false) : null;
const olderBuffer = device.createBuffer({ size: 48, usage: UNIFORM | COPY_DST }), soft = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
let skies: GPUTexture[] = [], rows = new Float32Array(12);
let color: GPUTexture | null = null, depth: GPUTexture, last: GPUBindGroup;

const state = mountPage(params);
const keys = new Set<string>(), swimmer = { yaw: 0, pitch: 0, at: [0, 1.6, 3] as V, light: 0 };
if (params.has('swim')) {
  Object.assign(state, { keys, swimmer });
  const menu = document.createElement('div');
  menu.id = 'menu';
  menu.style.cssText = 'position:fixed;inset:0;z-index:1000;display:grid;place-content:center;background:#0128;color:#fff;font:20px sans-serif';
  menu.innerHTML = '<style>#menu p{display:grid;grid-template-columns:auto auto;gap:.5em .9em}#menu i{display:flex;gap:.25em;font-style:normal}#menu b{min-width:1.1em;padding:.2em .5em;border-radius:.35em;background:#e8fbff;color:#03222d;text-align:center}</style><button id="dive" style="font-size:40px">Dive</button><p><i><b>←</b><b>↑</b><b>↓</b><b>→</b></i>Swim <i><b>Q</b><b>E</b></i>Down / up <i><b>Shift</b></i>Faster</p>'
    + '<p><i><b>T</b></i>Torch <i><b>Esc</b></i>Menu</p>';
  document.body.append(menu);
  const show = (on: boolean) => { menu.style.display = on ? 'grid' : 'none'; };
  const dive = () => { show(false); void canvas.requestPointerLock(); };
  menu.querySelector('button')!.addEventListener('click', dive);
  canvas.addEventListener('click', dive);
  document.addEventListener('pointerlockchange', () => { show(document.pointerLockElement !== canvas); if (!document.pointerLockElement) keys.clear(); });
  addEventListener('keydown', (e) => { switch (e.code) { case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight': case 'KeyE': case 'KeyQ': case 'ShiftLeft': keys.add(e.code); break; case 'KeyT': if (!e.repeat) swimmer.light++; break; case 'Escape': show(true); break; } });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { swimmer.yaw -= e.movementX * 0.0022; swimmer.pitch = Math.max(-1.4, Math.min(1.4, swimmer.pitch - e.movementY * 0.0022)); } });
}
function swim(): { eye: V; at: V } {
  const { yaw, pitch, at } = swimmer, ahead: V = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], side: V = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const way = (a: string, b: string) => (Number(keys.has(a)) - Number(keys.has(b))) * 0.01, [f, s] = [way('ArrowUp', 'ArrowDown'), way('ArrowRight', 'ArrowLeft')];
  for (const k of [0, 1, 2] as const) at[k] += ahead[k] * f + side[k] * s;
  at[1] += way('KeyE', 'KeyQ');
  return { eye: at, at: [at[0] + ahead[0], at[1] + ahead[1], at[2] + ahead[2]] };
}
let written = '', drawnAt = -Infinity, turns = 0;
const point = (to: { buffer: GPUBuffer }, eye: V, at: V, up: V, projection: DOMMatrix) => {
  const matrix = mul(projection, lookAt(world(eye), world(at), world(up)));
  device.queue.writeBuffer(to.buffer, 0, new Float32Array([...matrix.toFloat32Array(), ...matrix.inverse().toFloat32Array(), ...world(eye), 1, ...world([0, 2.2, 1.8]), 1]));
};

function frame(time: number): void {
  requestAnimationFrame(frame);
  state.frames++;
  if (!params.has('swim')) readPad(state);
  if (state.loading || (limit && time - drawnAt < 1000 / limit)) return;
  drawnAt = time;
  turns++;
  const w = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio)), h = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
  if (canvas.width !== w || canvas.height !== h || !color) {
    canvas.width = w; canvas.height = h;
    color?.destroy(); depth?.destroy();
    color = texture(w, h, format); depth = texture(w, h, 'depth32float');
    last = device.createBindGroup({ layout: finish.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: player.buffer } }, { binding: 2, resource: color.createView() }] });
  }
  if (withSky && (skies[0]?.width !== Math.ceil(w / 2) || skies[0].height !== Math.ceil(h / 2))) {
    for (const t of skies) t.destroy();
    skies = [0, 1].map(() => texture(Math.ceil(w / 2), Math.ceil(h / 2), format));
  }
  const early = params.has('origin') && turns < 5;
  const diver = params.has('swim') ? swim() : null;
  const eye: V = diver ? diver.eye : early ? [0, 0, 0] : params.has('still') ? [0, 1.6, 3] : [Math.sin(turns / 40) * 0.02, 1.6, 3];
  const key = [w, h, ...eye].join();
  if (key !== written || !params.has('still')) {
    written = key;
    point(player, eye, diver ? diver.at : early ? [0, 0, -1] : [0, 1.6, 0], [0, 1, 0], perspective(70, w / h, 0.1, 100));
  }
  point(map, [0, 9, 1.8], [0, 0, 1.8], [0, 0, -1], perspective(50, 1, 0.1, 100));
  point(lamp, [-1.5, 6, 0.1], [-1.5, 0, 0], [0, 0, -1], perspective(60, 1, 0.1, 100));

  const encoder = device.createCommandEncoder({ label: 'frame' });
  const cover = (p: GPURenderPipeline, target: GPUTextureView, loadOp: GPULoadOp, entries: GPUBindGroupEntry[]) => {
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: target, loadOp, storeOp: 'store' }] });
    pass.setPipeline(p);
    pass.setBindGroup(0, device.createBindGroup({ layout: p.getBindGroupLayout(0), entries }));
    pass.draw(3);
    pass.end();
  };
  if (sky) {
    device.queue.writeBuffer(olderBuffer, 0, rows);
    const m = mul(perspective(70, w / h, 0.1, 100), lookAt(world(eye), world(early ? [0, 0, -1] : [0, 1.6, 0]), world([0, 1, 0]))).toFloat32Array();
    rows = new Float32Array([0, 1, 3].flatMap((r) => [m[r]!, m[4 + r]!, m[8 + r]!, 0]));
    cover(sky, skies[turns % 2]!.createView(), 'clear', [{ binding: 0, resource: { buffer: player.buffer } }, { binding: 2, resource: skies[1 - (turns % 2)]!.createView() }, { binding: 3, resource: { buffer: olderBuffer } }, { binding: 4, resource: soft }]);
  }
  const scene = (p: GPURenderPipeline, group: GPUBindGroup, depthView: GPUTexture, target?: GPUTexture) => {
    const pass = encoder.beginRenderPass({
      colorAttachments: target ? [{ view: target.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0.2, g: 0.3, b: 0.4, a: 1 } }] : [],
      depthStencilAttachment: { view: depthView.createView(), depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'store' },
    });
    pass.setPipeline(p);
    pass.setBindGroup(0, group);
    pass.draw(36, boxes.length);
    pass.end();
  };
  scene(shade, lamp.group, shadow);
  scene(draw, map.group, mapDepth, mapColor);
  scene(draw, player.group, depth, color);
  if (paint) cover(paint, color.createView(), 'load', [{ binding: 5, resource: skies[turns % 2]!.createView() }]);
  if (small) encoder.beginRenderPass({ colorAttachments: [{ view: small.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 1, g: 1, b: 1, a: 1 } }] }).end();
  const pass = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] });
  pass.setPipeline(finish);
  pass.setBindGroup(0, last);
  pass.draw(3);
  pass.end();
  device.queue.submit([encoder.finish()]);
  state.worlds = (state.worlds ?? 0) + 1;
}
requestAnimationFrame(frame);
