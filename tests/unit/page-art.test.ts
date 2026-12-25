import { expect, it } from 'vitest';
import { denseSide, fillsOf, gradientColor, shownPart } from '../../src/core/page-art';
import { drawPageUi, type Box } from '../../src/core/page-ui';

it('a gradient becomes a plate of its average colour', () => {
  expect(gradientColor('linear-gradient(160deg, rgb(40, 40, 100), rgb(20, 20, 40))')).toBe('rgba(30, 30, 70, 1)');
  expect(gradientColor('linear-gradient(90deg, rgba(200, 0, 0, 0.5), rgba(0, 0, 0, 0))')).toBe('rgba(200, 0, 0, 0.25)');
  expect(gradientColor('none')).toBeNull();
  expect(gradientColor('url("a.webp")')).toBeNull();
});

it('a gradient that is dense at one side: that side is a pane', () => {
  const right = denseSide('linear-gradient(270deg, rgba(6, 17, 29, 0.98) 0px, rgba(9, 23, 39, 0.92) 311px, rgba(9, 23, 35, 0.8) 423px, rgba(7, 21, 35, 0.36) 564px, rgba(7, 21, 35, 0.06) 88%), linear-gradient(0deg, rgba(2, 11, 26, 0.38), rgba(0, 0, 0, 0) 51%)', 1280, 720)!;
  expect([right.x, right.y, right.w, right.h].map(Math.round)).toEqual([793, 0, 487, 720]);
  expect(right.color).toBe('rgba(8, 21, 34, 0.9)');
  expect(denseSide('linear-gradient(to right, rgb(0, 0, 0) 30%, rgba(0, 0, 0, 0) 80%)', 1000, 500)).toMatchObject({ x: 0, w: 500, h: 500 });
  expect(denseSide('linear-gradient(rgba(0, 0, 0, 0) 50%, rgb(0, 0, 0))', 1000, 500)).toMatchObject({ x: 0, y: 400, w: 1000, h: 100 });
  expect(denseSide('linear-gradient(90deg, rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0))', 1000, 500), 'thin all over').toBeNull();
  expect(denseSide('linear-gradient(90deg, rgb(0, 0, 0), rgb(9, 9, 9))', 1000, 500), 'dense all over').toBeNull();
  expect(denseSide('linear-gradient(rgb(0, 0, 0), rgba(0, 0, 0, 0) 40%, rgb(0, 0, 0))', 1000, 500), 'both edges').toBeNull();
});

it('a line under the words is not what they stand on', () => {
  const gold = 'linear-gradient(rgb(217, 184, 102), rgb(217, 184, 102))', dark = 'linear-gradient(rgb(0, 0, 0), rgb(9, 9, 9))';
  const fills = (backgroundImage: string, backgroundSize: string, backgroundRepeat: string) => fillsOf({ backgroundImage, backgroundSize, backgroundRepeat });
  expect(fills(gold, '100% 1px', 'no-repeat')).toBe('none');
  expect(fills(gold, '100% 1px', 'repeat-x')).toBe('none');
  expect(fills(gold, '0% 100%', 'no-repeat')).toBe('none'); // it comes in from the side under the mouse
  expect(fills(gold, '100% 4px', 'repeat')).toBe(gold); // stripes all over it
  expect(fills(gold, 'auto', 'repeat')).toBe(gold);
  expect(fills(`${gold}, ${dark}`, '100% 2px, auto', 'no-repeat, repeat')).toBe(dark);
});

it('one picture out of a sheet of many', () => { // six in a row, three rows
  const at = (position: string) => shownPart({ w: 50, h: 50 }, { w: 1200, h: 600 }, '600% 300%', position);
  expect(at('0% 0%')).toMatchObject({ w: 200, h: 200 });
  const last = at('100% 50%');
  expect([last.x, last.y, last.w, last.h].map(Math.round)).toEqual([1000, 200, 200, 200]);
});

it('a picture that covers its box is cut, not stretched', () => {
  const p = shownPart({ w: 200, h: 100 }, { w: 400, h: 400 }, 'cover', '50% 50%');
  expect(p).toMatchObject({ y: 100, w: 400, h: 200 });
  expect(shownPart({ w: 100, h: 100 }, { w: 50, h: 20 }, 'auto', '10px 0px')).toMatchObject({ x: -10, w: 100, h: 100 });
});

it('a dark icon gets a light backing, unless it is on a plate', () => {
  const icon = (ink: string) => ({ x: 20, y: 20, w: 20, h: 20, src: 'a', ink, canvas: {} as HTMLImageElement });
  const backings = (ink: string, boxes: Box[] = []) => {
    let filled = 0;
    const ctx = new Proxy({ fillStyle: '' } as Record<string, unknown>, {
      get: (o, k: string) => k === 'fill' ? () => { if (o.fillStyle === 'rgba(255,255,255,0.75)') filled++; } : o[k] ?? (() => {}),
    }) as unknown as CanvasRenderingContext2D;
    drawPageUi(ctx, { x: 0, y: 0, w: 100, h: 100 }, { state: 'menu', items: [], boxes, pictures: [icon(ink)] }, '', 'none', { width: 100, height: 100 });
    return filled;
  };
  expect(backings('rgb(27, 22, 16)')).toBe(1);
  expect(backings('rgb(216, 208, 191)')).toBe(0);
  expect(backings('rgb(27, 22, 16)', [{ kind: 'plate', x: 0, y: 0, w: 90, h: 90, color: '#fc3' } as Box])).toBe(0);
});

it('faint grey words get no light strip, black ones do', () => {
  const fills = (color: string) => {
    const at: string[] = [], ctx = new Proxy({ fillStyle: '' } as Record<string, unknown>, {
      get: (o, k: string) => k === 'fill' || k === 'fillText' ? () => { at.push(String(o.fillStyle)); } : o[k] ?? (() => {}),
    }) as unknown as CanvasRenderingContext2D;
    const item = { x: 5, y: 5, w: 50, h: 9, text: 'WASD drive', color, style: 'normal', weight: '400', size: 9, family: 'mono', spacing: 0, opacity: 1, own: false };
    drawPageUi(ctx, { x: 0, y: 0, w: 100, h: 100 }, { state: 'hud', items: [item], boxes: [], pictures: [] }, '', 'none', { width: 100, height: 100 });
    return at;
  };
  expect(fills('rgb(75, 85, 99)')).toEqual(['rgba(0,0,0,0.55)', 'rgb(121,138,160)']);
  expect(fills('rgb(20, 20, 20)')).toEqual(['rgba(255,255,255,0.75)', 'rgb(20, 20, 20)']);
  expect(fills('rgb(240, 240, 240)')).toEqual(['rgba(0,0,0,0.55)', 'rgb(240, 240, 240)']);
});

it('a canvas in a button, a map to press, is painted over the colour of the button', () => {
  const order = (face?: true) => {
    const done: string[] = [], ctx = new Proxy({} as Record<string, unknown>, {
      get: (o, k: string) => k === 'fill' || k === 'drawImage' ? () => { done.push(k); } : o[k] ?? (() => {}),
    }) as unknown as CanvasRenderingContext2D;
    const map = { x: 13, y: 13, w: 74, h: 74, canvas: {} as HTMLCanvasElement, ...(face && { face }) };
    drawPageUi(ctx, { x: 0, y: 0, w: 100, h: 100 }, { state: 'hud', items: [], boxes: [{ kind: 'button', x: 10, y: 10, w: 80, h: 80, color: '#dcd8cc', round: 40 } as Box], pictures: [map] }, '', 'none', { width: 100, height: 100 });
    return done;
  };
  expect(order(true)).toEqual(['fill', 'drawImage']);
  expect(order()).toEqual(['drawImage', 'fill']);
});
