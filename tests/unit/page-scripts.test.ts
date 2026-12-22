import { expect, it } from 'vitest';
import abyssal from '../../profiles/abyssal-infinite.json';
import { patchText } from '../../src/core/page-scripts';

it('changes what fits exactly once, whatever the names are', () => {
  const p = { find: 'seen=(\\w+)>0;', replace: 'seen=ask()??$1>0;' };
  expect(patchText('a();seen=q>0;b()', p)).toBe('a();seen=ask()??q>0;b()');
  expect(patchText('seen=q>0;seen=r>0;', p)).toBeNull();
  expect(patchText('sees=q>0;', p)).toBeNull();
});

// The same sums as in the game, with names of our own.
const box = (x: string, y: string, z: string, e: string, h: string, way: string) => `${x}*fx+${y}*fy+${z}*fz+${e}*$a(fx)+${h}*$a(fy)+${e}*$a(fz);${way}`;
const TILE = `${box('p', 'q', 'r', 'e', 'h', 't.vis=')}w>=0&&$a(p*rx+r*rz)-e*($a(rx)+$a(rz))<=w*wide&&$a(p*ux+q*uy)-e*$a(ux)-h*$a(uy)<=w*high;`;
const CELL = `${box('p', 'q', 'r', 'e', 'h', '')}w>=0&&$a(p*rx+r*rz)-e*($a(rx)+$a(rz))<=w*wide&&(v=$a(p*ux+q*uy)-e*$a(ux)-h*$a(uy)<=w*high)`;
const START = 'const $a=Math.abs,[fx,fy,fz,rx,rz,ux,uy,wide,high]=[0,0,-1,1,0,0,1,1,1];';
const run = (code: string, args: Record<string, unknown>): unknown => new Function(...Object.keys(args), code)(...Object.values(args));

it.each([
  ['tiles', 0, `const t={};const w=${TILE}return t.vis`],
  ['parts of a tile', 1, `let v=false;{const w=${CELL}}return v`],
])('Abyssal Infinite, %s: the headset decides what is in view, without it the page does', (_n, i, code) => {
  const changed = patchText(START + code, abyssal.scripts[i]!)!;
  expect(changed).not.toBeNull();
  const at = (p: number, globalThis: object) => run(changed, { p, q: 2, r: -10, e: 3, h: 4, globalThis });
  for (const p of [0, 100]) expect(at(p, {})).toBe(run(START + code, { p, q: 2, r: -10, e: 3, h: 4 }));
  expect([at(0, {}), at(100, {})]).toEqual([true, false]);
  const asked: number[][] = [], says = (answer: unknown) => ({ __tab2vr: { sees: (...a: number[]) => { asked.push(a); return answer; } } });
  expect([at(0, says(false)), at(100, says(true)), at(0, says(undefined)), at(100, says(undefined))]).toEqual([false, true, true, false]);
  expect(asked[0]).toEqual([0, 2, -10, 3, 4, 3]);
});
