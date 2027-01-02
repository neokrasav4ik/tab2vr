import { describe, expect, it } from 'vitest';
import { fillPositions, type ThreeNode } from '../../src/core/eye-position';

/** As in three.js r185: `onUpdate` puts the page's step where the one that fills the list was. */
function make(own: object = {}) {
  class Node { name = ''; update(_frame?: unknown): void {} onUpdate(step: (frame?: unknown, self?: unknown) => unknown): this { this.update = (frame) => { step.call(this, frame, this); }; return this; } }
  class List extends Node {
    isArrayBufferNode = true;
    array = [1, 2];
    value = [0, 0];
    constructor(name: string) { super(); this.name = name; Object.assign(this, own); }
    override update(_frame?: unknown): void { this.value = [...this.array]; }
  }
  return { Node, List };
}
const node = (n: unknown) => n as ThreeNode;
const step = (frame: unknown, self: unknown) => { (self as { array: number[] }).array = (frame as { at: number[] }).at; };

describe('where each eye is, for shaders', () => {
  it('fills the list after the places are worked out, and does not ask without a frame', () => {
    const { Node, List } = make();
    expect(fillPositions(node(new Node()))).toBe(true);
    const list = new List('cameraPositions').onUpdate(step);
    list.update();
    expect(list.value).toEqual([1, 2]);
    (list as unknown as ThreeNode).update({ at: [3, 4] });
    expect(list.value).toEqual([3, 4]);
  });

  it('leaves other lists and other nodes as they were', () => {
    const { Node, List } = make();
    fillPositions(node(new Node()));
    const list = new List('mine').onUpdate(step);
    (list as unknown as ThreeNode).update({ at: [3, 4] });
    expect(list.value).toEqual([0, 0]);
    let told: unknown = null;
    new Node().onUpdate((frame) => { told = frame; }).update('frame');
    expect(told).toBe('frame');
  });

  it('leaves a three.js alone that fills the list by itself', () => {
    const { Node, List } = make({ updateBuffer: () => {} });
    fillPositions(node(new Node()));
    const list = new List('cameraPositions').onUpdate(step);
    (list as unknown as ThreeNode).update({ at: [3, 4] });
    expect(list.value).toEqual([0, 0]);
  });

  it('once for each three.js', () => {
    const { Node } = make();
    expect(fillPositions(node(new Node()))).toBe(true);
    expect(fillPositions(node(new Node()))).toBe(false);
  });
});
