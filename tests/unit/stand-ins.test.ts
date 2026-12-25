import { setFlagsFromString } from 'node:v8';
import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { StandIns } from '../../src/core/eye-history';

setFlagsFromString('--allow-natives-syntax');
const sameShape = new Function('a', 'b', 'return %HaveSameMap(a, b)') as (a: object, b: object) => boolean;

describe('an object of the page for each eye', () => {
  it('is another one for each eye, always the same, and has what the page has set last', () => {
    const all = new StandIns(), mesh = new Mesh(), left = all.of(mesh, 0), right = all.of(mesh, 1);
    expect(new Set([mesh, left, right]).size).toBe(3);
    expect(all.of(mesh, 0)).toBe(left);
    mesh.position.x = 5;
    mesh.updateMatrixWorld();
    expect(right.matrixWorld).toBe(mesh.matrixWorld);
    expect(left.matrixWorld.elements[12]).toBe(5);
  });

  it('leaves the things of a scene alike to the browser: each with a shape of its own, a scene of hundreds is slow', () => {
    const all = new StandIns(), things = Array.from({ length: 5 }, () => new Mesh());
    for (const m of things) for (const eye of [0, 1]) expect(all.of(m, eye).matrixWorld).toBe(m.matrixWorld);
    expect(things.every((m) => sameShape(m, things[0]!))).toBe(true);
    Object.create(things[0]!); // what it was before
    expect(sameShape(things[0]!, things[1]!)).toBe(false);
  });
});
