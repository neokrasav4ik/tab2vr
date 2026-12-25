import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial } from 'three';
import { coversPicture } from '../../src/core/overlays';

describe('what a page draws over its finished picture', () => {
  const unit = () => new OrthographicCamera(-1, 1, 1, -1, 0, 1), pixels = () => { const c = new OrthographicCamera(0, 1280, 720, 0, -1, 1); c.updateProjectionMatrix(); return c; };
  const triangle = () => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 3, 0, -1, -1, 0, 3, -1, 0]), 3)); return g; };
  const scene = (...m: Mesh[]) => { const s = new Scene(); s.add(...m); return s; };
  const at = (m: Mesh, x: number, y: number) => { m.position.set(x, y, 0); return m; };

  it('an effect over all of it', () => {
    expect(coversPicture(new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial()), unit())).toBe(true);
    expect(coversPicture(new Mesh(triangle(), new MeshBasicMaterial()), unit())).toBe(true);
    expect(coversPicture(scene(at(new Mesh(new PlaneGeometry(1280, 720)), 640, 360)), pixels())).toBe(true);
  });
  it('a shader that takes the corners as they are, whatever the camera', () => {
    const shader = new ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }' });
    expect(coversPicture(new Mesh(new PlaneGeometry(2, 2), shader), pixels())).toBe(true);
    expect(coversPicture(new Mesh(new PlaneGeometry(0.2, 0.2), shader), pixels())).toBe(false);
  });
  it('a shader that takes the corners as they are, and reads the lens for something else', () => {
    const look = 'vec3 way = vec3(position.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -1.0);';
    const covers = (end: string) => coversPicture(new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: `void main() { ${look} ${end} }` })), pixels());
    expect(covers('gl_Position = vec4(position.xy, 0., 1.);')).toBe(true);
    expect(covers('/* gl_Position = projectionMatrix * p; */ gl_Position=vec4( position, 1.0 );')).toBe(true);
    expect(covers('gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);')).toBe(false);
    expect(covers('gl_Position = vec4(position.xy * size, 0.0, 1.0);')).toBe(false);
    expect(covers('vec4 p = projectionMatrix * vec4(position, 1.0); gl_Position = p;')).toBe(false);
  });
  it('gauges, a map, a sight: only parts of it', () => {
    expect(coversPicture(scene(at(new Mesh(new PlaneGeometry(200, 200)), 1100, 120)), pixels())).toBe(false);
    expect(coversPicture(scene(...Array.from({ length: 9 }, (_, i) => at(new Mesh(new PlaneGeometry(60, 60)), 80 * i, 40))), pixels())).toBe(false);
    expect(coversPicture(new Scene(), unit())).toBe(false);
  });
});
