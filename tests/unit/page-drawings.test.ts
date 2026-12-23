import { describe, expect, it } from 'vitest';
import { dashes, outline, withAlpha } from '../../src/core/page-drawings';
import { contentIn } from '../../src/core/page-ui';

const of = (o: Record<string, number>) => (name: string) => o[name] ?? 0;

describe('drawings of a HUD as vectors', () => {
  it('basic shapes become paths, and what has no size is nothing', () => {
    expect(outline('circle', of({ cx: 10, cy: 5, r: 4 }))).toBe('M14 5A4 4 0 1 1 6 5A4 4 0 1 1 14 5Z');
    expect(outline('circle', of({ cx: 10 }))).toBe('');
    expect(outline('line', of({ x1: 1, y1: 2, x2: 3, y2: 4 }))).toBe('M1 2L3 4');
    expect(outline('rect', of({ x: 1, y: 2, width: 3, height: 4 }))).toBe('M1 2H4V6H1Z');
    expect(outline('rect', of({ width: 10, height: 4, rx: 9 }))).toContain('A2 2');
    expect(outline('polygon', of({}), ' 0,0 1,0 1,1 ')).toBe('M0,0 1,0 1,1Z');
    expect(outline('polyline', of({}), '0,0 1,0')).toBe('M0,0 1,0');
  });
  it('dashes are measured as the page measures its line', () => {
    expect(dashes('none')).toBeUndefined();
    expect(dashes('0, 0')).toBeUndefined();
    expect(dashes('3px, 4px')).toEqual([3, 4]);
    expect(dashes('50 100', 2.5)).toEqual([125, 250]);
  });
  it('what is half seen keeps its colour', () => {
    expect(withAlpha('rgb(1, 2, 3)', 1)).toBe('rgb(1, 2, 3)');
    expect(withAlpha('rgb(1, 2, 3)', 0.5)).toContain('50%');
  });
  it('a part of the screen gets only the drawings that are on it', () => {
    const drawing = { x: 0, y: 0, w: 50, h: 50, shapes: [] };
    const content = { state: 'hud' as const, items: [], boxes: [], drawings: [drawing] };
    expect(contentIn(content, { x: 0, y: 0, w: 100, h: 100 }).drawings).toHaveLength(1);
    expect(contentIn(content, { x: 600, y: 400, w: 100, h: 100 }).drawings).toBeUndefined();
    const wide = { ...content, drawings: [{ ...drawing, open: { x: 0, y: 0, w: 300, h: 60 } }] };
    expect(contentIn(wide, { x: 200, y: 0, w: 100, h: 100 }).drawings, 'it reaches over its edge').toHaveLength(1);
    expect(contentIn(wide, { x: 600, y: 400, w: 100, h: 100 }).drawings).toBeUndefined();
  });
});
