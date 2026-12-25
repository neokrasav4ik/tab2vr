import { Vector2 } from 'three';
import { describe, expect, it } from 'vitest';
import { blurStep, BlurWidth, type Drawing } from '../../src/core/blur-width';

const lens = (n: number) => ({ elements: [1, 0, 0, 0, 0, n] });

describe('blurStep', () => {
  it('is shorter where a point of the eye shows more of the world', () => {
    expect(blurStep({ height: 2208, lens: 0.9 }, { height: 1080, lens: 4.5 })).toBeCloseTo(0.409, 2);
    expect(blurStep({ height: 1325, lens: 0.9 }, { height: 1080, lens: 4.5 })).toBeCloseTo(0.245, 2);
  });
  it('is never longer than the page has it, and never nothing', () => {
    expect(blurStep({ height: 2208, lens: 0.9 }, { height: 720, lens: 1.4 })).toBe(1);
    expect(blurStep({ height: 100, lens: 0.9 }, { height: 2000, lens: 9 })).toBe(0.1);
    expect(blurStep({ height: 0, lens: 1 }, { height: 0, lens: 1 })).toBe(1);
  });
});

describe('BlurWidth', () => {
  const setup = (name: string) => {
    const point = new Vector2(1 / 480, 1 / 270), way = new Vector2(1, 0), material = { name };
    const drawn = { material, getBindings: () => [{ bindings: [{ uniforms: [{ nodeUniform: { node: { value: point } } }, { nodeUniform: { node: { value: way } } }] }] }] };
    const backend: Drawing = { draw: () => {} }, own = backend.draw, blurs = new BlurWidth(1080), stop = blurs.listen(backend);
    backend.draw(drawn, null);
    blurs.look(540, lens(1), lens(1));
    return { blurs, material, point, way, backend, own, stop };
  };
  it('shortens the steps of a blur while it is drawn, and only them', () => {
    const { blurs, material, point, way } = setup('Gaussian_blur_horizontal');
    blurs.during({ material }, () => { expect(point.x * 480).toBeCloseTo(0.5); expect(point.y * 270).toBeCloseTo(0.5); expect(way.x).toBe(1); });
    expect(point.toArray()).toEqual([1 / 480, 1 / 270]);
  });
  it('gives them back when the draw fails', () => {
    const { blurs, material, point } = setup('Gaussian_blur_vertical');
    expect(() => blurs.during({ material }, () => { throw new Error('x'); })).toThrow();
    expect(point.x).toBe(1 / 480);
  });
  it('leaves other steps of the picture alone: sharpening needs whole points', () => {
    const { blurs, material, point } = setup('RCAS');
    blurs.during({ material }, () => { expect(point.x).toBe(1 / 480); });
  });
  it('gives the backend back', () => {
    const { backend, own, stop } = setup('Gaussian_blur_vertical');
    stop();
    expect(backend.draw).toBe(own);
  });
});
