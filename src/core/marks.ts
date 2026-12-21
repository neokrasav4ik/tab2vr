// A game's crosshair and target boxes are HTML over its canvas: the headset doesn't show them. When the page draws its frame
// for each eye, it also places them for each eye, so the same places in the headset's picture are at the right distance.
import type { Matrix4 } from 'three';
import type { WebGLRenderer, WebGLRenderTarget } from './three';

export interface Mark {
  /** CSS selector of elements that the page moves with `transform: translate`. */
  at: string;
  shape: 'plus' | 'box' | 'corners';
  /** Degrees. */
  size: number;
  /** 0..1 each, as in the finished picture. */
  color: [number, number, number];
  /** The page moves a corner of the element, not its middle. */
  corner?: boolean;
}

export interface Rect { x: number; y: number; w: number; h: number }

const LINE = 0.12; // degrees

/** Where the page has put an element, CSS pixels. */
export function placeOf(transform: string): { x: number; y: number } | null {
  const m = /translate(?:3d)?\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(transform);
  return m && { x: Number(m[1]), y: Number(m[2]) };
}

/** Straight strokes of a mark around its middle. `size` and `line` in pixels. */
export function strokes(shape: Mark['shape'], x: number, y: number, size: number, line: number): Rect[] {
  const a = size / 2, l = line;
  if (shape === 'plus') return [{ x: x - a, y: y - l / 2, w: size, h: l }, { x: x - l / 2, y: y - a, w: l, h: size }];
  if (shape === 'box') {
    return [{ x: x - a, y: y - a, w: size, h: l }, { x: x - a, y: y + a - l, w: size, h: l }, { x: x - a, y: y - a, w: l, h: size }, { x: x + a - l, y: y - a, w: l, h: size }];
  }
  const c = size / 4;
  return [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => {
    const cx = x + i * a, cy = y + j * a;
    return [{ x: i < 0 ? cx : cx - c, y: j < 0 ? cy : cy - l, w: c, h: l }, { x: i < 0 ? cx : cx - l, y: j < 0 ? cy : cy - c, w: l, h: c }];
  }));
}

/** Cuts a stroke to the picture of one eye, whole pixels. Null: nothing left. */
export function clip(r: Rect, width: number, height: number): Rect | null {
  const x = Math.max(0, Math.round(r.x)), y = Math.max(0, Math.round(r.y));
  const w = Math.min(width, Math.round(r.x + r.w)) - x, h = Math.min(height, Math.round(r.y + r.h)) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/** Draws the marks over the finished picture of one eye. */
export function drawMarks(doc: Document, r: WebGLRenderer, target: WebGLRenderTarget, eye: { x: number; y: number; z: number; w: number }, projection: Matrix4, marks: readonly Mark[]): void {
  if (!marks.length) return;
  const degree = (projection.elements[5]! * eye.w * Math.PI) / 360; // pixels, in the middle of the picture
  const line = Math.max(1, degree * LINE);
  const list: Array<{ color: Mark['color']; rects: Rect[] }> = [];
  for (const m of marks) {
    for (const el of doc.querySelectorAll<HTMLElement>(m.at)) {
      const { style } = el;
      const at = !el.hidden && style.opacity !== '0' ? placeOf(style.transform) : null;
      if (!at) continue;
      const half = m.corner ? { x: (parseFloat(style.width) || 0) / 2, y: (parseFloat(style.height) || 0) / 2 } : { x: 0, y: 0 };
      const rects = strokes(m.shape, at.x + half.x, at.y + half.y, m.size * degree, line).flatMap((s) => clip(s, eye.z, eye.w) ?? []);
      if (rects.length) list.push({ color: m.color, rects });
    }
  }
  drawStrokes(r, target, eye, list);
}

/** A point far ahead of the page's camera, where it aims: pixels of the eye's picture. Null: behind the eye. `p` is in the space of the eye. */
export function aimPoint(p: { x: number; y: number; z: number }, projection: { elements: ArrayLike<number> }, width: number, height: number): { x: number; y: number } | null {
  if (p.z >= -0.01) return null;
  const e = projection.elements;
  const x = (e[0]! * p.x + e[8]! * p.z) / -p.z, y = (e[5]! * p.y + e[9]! * p.z) / -p.z;
  return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height };
}

const AIM = { size: 1.1, color: [1, 1, 1] as Mark['color'] };

export function drawAim(r: WebGLRenderer, target: WebGLRenderTarget, eye: { x: number; y: number; z: number; w: number }, projection: Matrix4, p: { x: number; y: number; z: number }): void {
  const at = aimPoint(p, projection, eye.z, eye.w);
  if (!at) return;
  const degree = (projection.elements[5]! * eye.w * Math.PI) / 360;
  const rects = strokes('plus', at.x, at.y, AIM.size * degree, Math.max(1, degree * LINE)).flatMap((s) => clip(s, eye.z, eye.w) ?? []);
  drawStrokes(r, target, eye, [{ color: AIM.color, rects }]);
}

function drawStrokes(r: WebGLRenderer, target: WebGLRenderTarget, eye: { x: number; y: number; z: number; w: number }, list: ReadonlyArray<{ color: Mark['color']; rects: Rect[] }>): void {
  if (!list.length) return;
  // Plain rectangles: clearing a small part of the picture needs no shaders and nothing of the page's.
  const gl = r.getContext(), { state } = r;
  const before = r.getRenderTarget();
  r.setRenderTarget(target);
  state.setScissorTest(true);
  state.buffers.color.setMask(true);
  for (const { color, rects } of list) {
    state.buffers.color.setClear(...color, 1, false);
    for (const { x, y, w, h } of rects) {
      state.scissor({ x: eye.x + x, y: eye.y + eye.w - y - h, z: w, w: h } as never);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }
  // three.js remembers its own clear colour: hand it back.
  r.setClearAlpha(r.getClearAlpha());
  r.setRenderTarget(before);
}
