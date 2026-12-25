import { describe, expect, it } from 'vitest';
import { Mesh, PlaneGeometry, ShaderMaterial, Texture } from 'three';
import { withWindow } from '../../src/core/eye-frames';
import { AskedSize } from '../../src/core/own-size';

describe('the size that a page is told', () => {
  it('is the same wherever it asks the window, and only for that time', () => {
    class Part { get width() { return 1280; } get height() { return 720; } get offsetTop() { return 5; } }
    const visualViewport = new Part(), win = { innerWidth: 1280, innerHeight: 725, devicePixelRatio: 2, visualViewport } as unknown as Window;
    const all = () => [win.innerWidth, win.innerHeight, win.devicePixelRatio, visualViewport.width, visualViewport.height, visualViewport.offsetTop];
    withWindow(win, 640, 700, 1, () => { expect(all()).toEqual([640, 700, 1, 640, 700, 0]); });
    expect(all()).toEqual([1280, 725, 2, 1280, 720, 5]);
    expect(Object.keys(visualViewport)).toEqual([]);
    expect(() => { withWindow(win, 1, 1, 1, () => { throw Error('page'); }); }).toThrow('page');
    expect(all()).toEqual([1280, 725, 2, 1280, 720, 5]);
  });

  it('fills the screen in VR when it did on the page, and only then', () => {
    class Display { get width() { return 1920; } get height() { return 1080; } }
    for (const [innerWidth, innerHeight] of [[1920, 1080], [1920, 950]]) {
      const screen = new Display(), win = { innerWidth, innerHeight, devicePixelRatio: 1, screen } as unknown as Window;
      const full = () => win.innerWidth >= screen.width - 2 && win.innerHeight >= screen.height - 2, before = full();
      for (const [w, h] of [[2688, 2880], [1289, 1381], [645, 691]] as const) withWindow(win, w, h, 1, () => { expect(full()).toBe(before); });
      expect([screen.width, screen.height, Object.keys(screen)]).toEqual([1920, 1080, []]);
    }
  });

  it('WebGL tells the size that the page has asked for, though the canvas stays as it was', () => {
    class Gl { get drawingBufferWidth() { return 1292; } get drawingBufferHeight() { return 692; } }
    const gl = new Gl(), renderer = { getContext: () => gl, setSize() {}, setPixelRatio() {}, setDrawingBufferSize() {} };
    const asked = new AskedSize(renderer as never), size = () => [gl.drawingBufferWidth, gl.drawingBufferHeight];
    expect(size()).toEqual([1292, 692]);
    (renderer.setSize as (w: number, h: number) => void)(646, 692);
    expect(size()).toEqual([646, 692]);
    (renderer.setPixelRatio as (n: number) => void)(0.5);
    expect(size()).toEqual([323, 346]);
    asked.dispose();
    expect(size()).toEqual([1292, 692]);
    expect(Object.keys(gl)).toEqual([]);
  });

  it('its last step gets a canvas as large as the picture that it has made, even of another shape', () => {
    const renderer = { getContext: () => null, setSize() {}, setPixelRatio() {}, setDrawingBufferSize() {} }, asked = new AskedSize(renderer as never);
    (renderer.setSize as (w: number, h: number) => void)(162, 121);
    const step = (width: number, height: number) => new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: { image: { value: new Texture({ width, height } as never) } } }));
    expect(asked.canvas([323, 346], step(162, 121))).toEqual([162, 121]);
    expect(asked.canvas([323, 346], step(323, 346)), 'the size is of before the session').toEqual([323, 346]);
  });
});
