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
    expect(choosePicture({ ...facts, copied: true }, true, null), 'each eye needs a copy of its own').toMatchObject({ mode: 'full', profile: { eyeFrames: true } });
    expect(choosePicture({ ...facts, gpu: true, copied: true }, true, null).mode).toBe('simple');
  });
  it('is simple when the player wants that, or after trouble, and says why', () => {
    expect(choosePicture({ ...facts, buffered: true }, false, null)).toEqual({ profile: null, mode: 'simple', why: 'chosen in the settings' });
    expect(choosePicture({ ...facts, buffered: true }, true, 'it was empty').why).toBe('it was empty');
  });
});

describe('watching the full picture', () => {
  const run = (n: number, ms: number, ...frame: [boolean, boolean, boolean]) => { const w = new AutoWatch(); let out: string | null = null, i = 0; while (i < n && !out) out = w.frame(...frame, ++i * ms); return { out, ms: i * ms }; };
  it('gives up when nothing comes, though the page draws', () => {
    expect(run(400, 14, true, false, false).out).toMatch(/empty/);
    expect(run(5000, 14, false, false, false).out, 'the page is loading, or waits in its menu').toBeNull();
    expect(run(5000, 14, true, true, false).out).toBeNull();
  });
  it('waits as long on a fast computer as on a slow one', () => {
    for (const ms of [4, 8, 14, 30]) expect(run(5000, ms, true, false, false).ms).toBeGreaterThanOrEqual(2700);
    expect(run(80, 200, true, false, false).out, 'few frames, however long').toBeNull();
  });
  it('one long frame does not count for many', () => {
    const w = new AutoWatch();
    for (let i = 0; i < 100; i++) expect(w.frame(true, false, false, 6000 + i * 8)).toBeNull();
  });
  it('gives up after many errors, not after a few', () => {
    expect(run(5, 14, false, false, true).out).toBeNull();
    expect(run(100, 14, false, false, true).out).toMatch(/errors/);
  });
  it('a menu that draws nothing for long is no trouble once there was a picture', () => {
    const w = new AutoWatch();
    w.frame(true, true, false, 14);
    for (let i = 0; i < 500; i++) expect(w.frame(true, false, false, i * 14 + 28)).toBeNull();
  });
});
