import { describe, expect, it } from 'vitest';
import { AutoWatch, choosePicture } from '../../src/core/auto-mode';

describe('the picture of a page without a profile', () => {
  const facts = { gpu: false, buffered: false, inside: false };
  it('is chosen from how the page draws', () => {
    expect(choosePicture(facts, true, null)).toMatchObject({ mode: 'simple', profile: null });
    expect(choosePicture({ ...facts, buffered: true }, true, null).profile).toMatchObject({ eyeFrames: true, eyeOnce: true });
    expect(choosePicture({ gpu: true, buffered: true, inside: true }, true, null).profile).toMatchObject({ eyePipeline: true, headCamera: true });
    expect(choosePicture({ gpu: true, buffered: true, inside: false }, true, null).profile).toMatchObject({ frameSteps: true });
    expect(choosePicture({ ...facts, gpu: true }, true, null).mode).toBe('simple');
  });
  it('is simple when the player wants that, or after trouble, and says why', () => {
    expect(choosePicture({ ...facts, buffered: true }, false, null)).toEqual({ profile: null, mode: 'simple', why: 'chosen in the settings' });
    expect(choosePicture({ ...facts, buffered: true }, true, 'it was empty').why).toBe('it was empty');
  });
});

describe('watching the full picture', () => {
  const run = (n: number, ...frame: [boolean, boolean, boolean]) => { const w = new AutoWatch(); let out: string | null = null; for (let i = 0; i < n && !out; i++) out = w.frame(...frame); return out; };
  it('gives up when nothing comes, though the page draws', () => {
    expect(run(200, true, false, false)).toMatch(/empty/);
    expect(run(500, false, false, false), 'the page is loading').toBeNull();
    expect(run(500, true, true, false)).toBeNull();
  });
  it('gives up after many errors, not after a few', () => {
    expect(run(5, false, false, true)).toBeNull();
    expect(run(100, false, false, true)).toMatch(/errors/);
  });
  it('a menu that draws nothing for long is no trouble once there was a picture', () => {
    const w = new AutoWatch();
    w.frame(true, true, false);
    for (let i = 0; i < 500; i++) expect(w.frame(true, false, false)).toBeNull();
  });
});
