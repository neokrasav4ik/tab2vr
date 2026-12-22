import { expect, it } from 'vitest';
import { LateReads } from '../../src/core/late-reads';

it('LateReads: never waits for the card, and gets every number in the end', () => {
  const PACK = 0x88eb;
  let bound: object | null = null, drawn = 0;
  const done = new Set<object>(), held = new Map<object, number>();
  class Gl {
    fenceSync() { return { }; }
    deleteSync() {}
    getSyncParameter(sync: object) { return done.has(sync) ? 0x9119 : 0x9118; }
    getParameter() { return bound; }
    readPixels(..._: unknown[]) { if (bound) held.set(bound, ++drawn); }
    getBufferSubData(_t: number, _o: number, out: number[]) { out[0] = held.get(bound!)!; }
  }
  const syncs: object[] = [];
  const gl = new Gl();
  gl.fenceSync = () => { const s = {}; syncs.push(s); return s; };
  const reads = new LateReads(gl as unknown as WebGL2RenderingContext);
  bound = {};
  const out = [0];
  const read = () => gl.readPixels(0, 0, 1, 1, 0, 0, 0), get = () => gl.getBufferSubData(PACK, 0, out);
  read();
  get();
  expect(out, 'not there yet').toEqual([0]);
  read();
  expect(syncs, 'the first read goes on').toHaveLength(1);
  done.add(syncs[0]!);
  get();
  expect(out).toEqual([1]);
  read();
  get();
  expect(out, 'the last number stays').toEqual([1]);
  bound = null;
  gl.readPixels(0, 0, 1, 1, 0, 0, new Uint8Array(4));
  expect(syncs, 'a read straight to the page is not ours').toHaveLength(2);
  reads.dispose();
  expect(Object.hasOwn(gl, 'readPixels')).toBe(false);
});
