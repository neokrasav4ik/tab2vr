import { describe, expect, it } from 'vitest';
import { EyeSize, type Size } from '../../src/core/eye-size';

const EYE: Size = [2688, 2880], WIDE: Size = [3340, 3436];
const run = (e: EyeSize, frames: number, lens: Size, eye = EYE) => { let told = 0; for (let i = 0; i < frames; i++) told += +e.take([...eye], [...lens]); return told; };

describe('the size of an eye that a page hears of', () => {
  it('is that of the headset at once, and of a lens that is found early', () => {
    const e = new EyeSize();
    expect(run(e, 1, EYE)).toBe(1);
    expect(run(e, 20, EYE)).toBe(0);
    expect(run(e, 20, WIDE)).toBe(1);
    expect(e.size).toEqual(WIDE);
  });
  it('stays while the page bends its picture for some seconds', () => {
    const e = new EyeSize();
    run(e, 1000, EYE);
    for (const frames of [130, 330, 800]) { expect(run(e, frames, WIDE)).toBe(0); expect(run(e, 100, EYE)).toBe(0); }
    expect(e.size).toEqual(EYE);
  });
  it('changes once when that lasts, and when the headset has another one', () => {
    const e = new EyeSize();
    run(e, 1000, EYE);
    expect(run(e, 3000, WIDE)).toBe(1);
    expect(e.size).toEqual(WIDE);
    expect(run(e, 1, [3000, 3200], [2400, 2560])).toBe(1);
  });
});
