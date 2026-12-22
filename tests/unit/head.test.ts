import { BufferGeometry, Euler, Group, Mesh, MeshPhysicalMaterial, PerspectiveCamera, Quaternion, Scene, ShaderMaterial, Vector3, type ArrayCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { coverage, HeadCamera } from '../../src/core/head-camera';
import { LayerParts, withEyeLayers } from '../../src/core/layers';
import { Rig } from '../../src/core/rig';
import { DEFAULT_SETTINGS } from '../../src/core/settings';
import { ShaderPatches } from '../../src/core/shader-patches';
import { SolidGlass } from '../../src/core/solid-glass';

describe('HeadCamera', () => {
  const setup = () => {
    const cam = new PerspectiveCamera(50, 1.5, 0.1, 100);
    cam.position.set(1, 2, 3);
    cam.rotation.set(-0.3, 0.5, 0, 'YXZ');
    const rig = new Rig(cam);
    // The head is 0.2 m higher and looks to the left.
    const eye = new PerspectiveCamera(100, 1);
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1);
    eye.matrix.compose(new Vector3(0, 0.2, 0), q, new Vector3(1, 1, 1));
    rig.scaleEyes(Object.assign(eye, { cameras: [] }) as unknown as ArrayCamera, []);
    return { cam, rig, head: new HeadCamera(cam, rig, DEFAULT_SETTINGS, () => [eye.projectionMatrix]) };
  };

  it('looks where the head looks and sees at least as much, but only during the frame', () => {
    const { cam, head } = setup();
    const before = cam.quaternion.clone();
    cam.updateMatrixWorld();
    expect(cam.quaternion.equals(before), 'outside the frame').toBe(true);

    head.beginFrame();
    cam.updateMatrixWorld();
    cam.updateMatrixWorld(); // a second time changes nothing
    expect(head.applied).toBe(true);
    expect(cam.rotation.y).toBeCloseTo(1.5);
    expect(cam.rotation.x, 'the horizon is level').toBeCloseTo(0);
    expect(cam.position.toArray().map((n) => +n.toFixed(3))).toEqual([1, 2.2, 3]);
    expect(1 / cam.projectionMatrix.elements[5]!).toBeGreaterThan(Math.tan((50 * Math.PI) / 180));
    expect(1 / cam.projectionMatrix.elements[0]!).toBeGreaterThan(Math.tan((50 * Math.PI) / 180));

    head.endFrame();
    expect(cam.quaternion.equals(before)).toBe(true);
    expect([cam.position.toArray(), cam.zoom]).toEqual([[1, 2, 3], 1]);
    head.dispose();
    expect(Object.hasOwn(cam, 'updateMatrixWorld')).toBe(false);
  });

  it('works for a camera that sits in something that moves', () => {
    const { cam, head } = setup();
    const boat = new Group();
    boat.position.set(10, 0, 5);
    boat.rotation.y = 0.7;
    boat.add(cam);
    const before = [cam.position.toArray(), cam.quaternion.toArray()];
    head.beginFrame();
    boat.updateMatrixWorld(true);
    const position = new Vector3(), quaternion = new Quaternion();
    cam.matrixWorld.decompose(position, quaternion, new Vector3());
    const eye = new Vector3(1, 2.2, 3).applyMatrix4(boat.matrixWorld);
    expect(position.distanceTo(eye)).toBeLessThan(1e-6);
    expect(new Euler().setFromQuaternion(quaternion, 'YXZ').y, 'boat + camera + head').toBeCloseTo(0.7 + 1.5);
    head.endFrame();
    expect([cam.position.toArray(), cam.quaternion.toArray()]).toEqual(before);
  });

  it('coverage takes the wider side of a lopsided eye', () => {
    const e = new Array(16).fill(0);
    e[0] = 1; e[5] = 2; e[8] = -0.25; e[9] = 0.5;
    expect(coverage([{ elements: e }])).toEqual({ x: 1.25, y: 0.75 });
  });
});

describe('layers', () => {
  it('a frame drawn in parts comes in one go from the second frame on', () => {
    const p = new LayerParts();
    expect([p.next(3), p.next(8)]).toEqual([3, null]);
    p.endFrame();
    expect([p.next(3), p.next(8)]).toEqual([11, null]);
    p.endFrame();
    p.endFrame(); // the page skipped a frame
    expect(p.all(3)).toBe(11);
    expect(p.next(3)).toBe(11);
    p.endFrame();
    expect(p.next(3), 'the second part is gone').toBe(3);
  });
  it('the same layers twice are drawn twice, as before', () => {
    const p = new LayerParts();
    expect([p.next(1), p.next(1)]).toEqual([1, 1]);
  });
  it('both eyes see the layers of the page', () => {
    const scene = new Scene();
    const camera = Object.assign(new PerspectiveCamera(), { isArrayCamera: true, cameras: [new PerspectiveCamera(), new PerspectiveCamera()] });
    withEyeLayers(scene, 3, () => scene.onBeforeRender(null as never, scene, camera, null as never, null as never, null as never));
    expect([camera, ...camera.cameras].map((c) => c.layers.mask)).toEqual([3, 3, 3]);
    expect(Object.hasOwn(scene, 'onBeforeRender')).toBe(false);
  });
});

it('ShaderPatches: changes the shaders, reports what did not fit, puts everything back', () => {
  const material = new ShaderMaterial({ vertexShader: 'void main() { clip = own; }', fragmentShader: 'void main() {}' });
  const scene = new Scene().add(new Mesh(undefined, material));
  const view = new PerspectiveCamera().matrixWorld;
  const lost = { find: 'not there', replace: '' };
  const patches = new ShaderPatches([{ find: 'clip = own;', replace: 'clip = pageViewProjection * p;' }, lost], view);
  expect(patches.apply(scene)).toEqual([lost]);
  expect(patches.apply(scene), 'again, for a new scene').toEqual([lost]);
  expect(material.vertexShader).toBe('uniform mat4 pageViewProjection;\nvoid main() { clip = pageViewProjection * p; }');
  expect(material.uniforms['pageViewProjection']!.value).toBe(view);
  patches.restore();
  expect([material.vertexShader, Object.keys(material.uniforms)]).toEqual(['void main() { clip = own; }', []]);
});

it('ShaderPatches: a shader may use the projection of the eye', () => {
  const material = new ShaderMaterial({ vertexShader: 'to = at;' });
  const scene = new Scene().add(new Mesh(new BufferGeometry(), material));
  const { matrixWorldInverse, projectionMatrix } = new PerspectiveCamera();
  const patches = new ShaderPatches([{ find: 'to = at;', replace: 'to = at - pageProjection[2].xy;' }], matrixWorldInverse, projectionMatrix);
  expect(patches.apply(scene)).toEqual([]);
  expect(material.vertexShader).toBe('uniform mat4 pageProjection;\nto = at - pageProjection[2].xy;');
  expect(material.uniforms['pageProjection']!.value).toBe(projectionMatrix);
  patches.restore();
  expect(Object.keys(material.uniforms)).toEqual([]);
});

it('ShaderPatches: things the page adds later are changed too, and patches for them are not reported', () => {
  const shader = () => new ShaderMaterial({ vertexShader: 'void main() {}', fragmentShader: 'late = 1;' });
  const scene = new Scene();
  const patches = new ShaderPatches([{ find: 'late = 1;', replace: 'late = 2;', later: true }], new PerspectiveCamera().matrixWorld);
  expect(patches.apply(scene)).toEqual([]);
  const material = shader();
  scene.add(new Mesh(undefined, material));
  patches.apply(scene);
  const { version } = material;
  patches.apply(scene);
  expect([material.fragmentShader, material.version], 'changed once').toEqual(['late = 2;', version]);
  patches.restore();
  expect(material.fragmentShader).toBe('late = 1;');
});

it('a level horizon can keep a part of looking up, but never the tilt to the side', () => {
  const cam = new PerspectiveCamera();
  cam.rotation.set(0.8, 0.5, 0.3, 'YXZ');
  for (const [share, pitch] of [[0, 0], [0.75, 0.6]] as const) {
    const rig = new Rig(cam, share);
    rig.follow(cam, DEFAULT_SETTINGS);
    const e = new Euler().setFromRotationMatrix(rig.world, 'YXZ');
    expect(e.x).toBeCloseTo(pitch);
    expect(e.y).toBeCloseTo(0.5);
    expect(e.z).toBeCloseTo(0);
  }
});

it('SolidGlass: only the named glass becomes solid, and is glass again afterwards', () => {
  const glass = (name: string, transmission: number) => Object.assign(new MeshPhysicalMaterial({ transmission }), { name });
  const eyes = glass('eyes', 0.9), window = glass('window', 1);
  const scene = new Scene().add(new Mesh(undefined, eyes), new Mesh(undefined, [window, eyes]));
  const solid = new SolidGlass(['eyes']);
  solid.apply(scene);
  solid.apply(scene);
  expect([eyes.transmission, window.transmission]).toEqual([0, 1]);
  solid.restore();
  expect([eyes.transmission, window.transmission]).toEqual([0.9, 1]);
});
