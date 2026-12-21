import { describe, expect, it, vi } from 'vitest';
import { Entry, keepSize, stopLateStart } from '../../src/core/session';
import { GRAPHICS_LOST, isOutOfMemory, OUT_OF_MEMORY } from '../../src/core/trouble';

const win = { performance, setTimeout, clearTimeout } as unknown as Window;

describe('an attempt to enter VR', () => {
  it('passes on what comes in time', async () => {
    expect(await new Entry(win).wait(Promise.resolve(5), 50, 'late')).toBe(5);
    await expect(new Entry(win).wait(Promise.reject(new Error('refused')), 50, 'late')).rejects.toThrow('refused');
  });
  it('gives up after a while, and what comes later is taken care of', async () => {
    let answer!: (n: number) => void;
    const late = vi.fn();
    await expect(new Entry(win).wait(new Promise<number>((r) => { answer = r; }), 10, 'no answer', late)).rejects.toThrow('no answer');
    answer(7);
    await Promise.resolve();
    expect(late).toHaveBeenCalledWith(7);
  });
  it('can be cancelled, also between two steps', async () => {
    const entry = new Entry(win), waiting = entry.wait(new Promise(() => {}), 1000, 'no answer');
    entry.cancel('exit');
    await expect(waiting).rejects.toThrow('exit');
    expect(entry.cancelled).toBe(true);
    await expect(entry.wait(Promise.resolve(1), 1000, 'no answer')).rejects.toThrow('exit');
  });
});

it('three.js is stopped when the session is over before it is ready', async () => {
  class Session { requestReferenceSpace(type: string) { return Promise.resolve(type); } }
  const session = new Session();
  let over = false;
  const release = stopLateStart(session as never, () => over);
  expect(await session.requestReferenceSpace('local')).toBe('local');
  over = true;
  await expect(session.requestReferenceSpace('local')).rejects.toThrow('over');
  release();
  expect(Object.keys(session)).toEqual([]);
});

it('a canvas left without a size gets it back; one that the page has resized stays', () => {
  const r = { w: 800, h: 600, k: 2, getSize(v: { set(x: number, y: number): void }) { v.set(r.w, r.h); }, getPixelRatio: () => r.k, setPixelRatio(k: number) { r.k = k; }, setSize(w: number, h: number) { r.w = w; r.h = h; } };
  const restore = keepSize(r as never);
  r.w = 500;
  restore();
  expect(r.w).toBe(500);
  Object.assign(r, { w: 0, h: 0, k: null });
  restore();
  expect(r).toMatchObject({ w: 800, h: 600, k: 2 });
});

it('knows when the memory has run out', () => {
  class GPUOutOfMemoryError { message = 'createTexture failed'; }
  expect(isOutOfMemory(new GPUOutOfMemoryError())).toBe(true);
  expect(isOutOfMemory('WebGPU device lost: D3D11on12CreateDevice failed with E_OUTOFMEMORY (0x8007000E)')).toBe(true);
  expect(isOutOfMemory(new RangeError('Array buffer allocation failed'))).toBe(true);
  for (const other of [new Error('The specified session configuration is not supported.'), 'VR off', null, undefined, {}]) expect(isOutOfMemory(other)).toBe(false);
  for (const text of [GRAPHICS_LOST, OUT_OF_MEMORY]) expect(text).toContain('paging file');
});
