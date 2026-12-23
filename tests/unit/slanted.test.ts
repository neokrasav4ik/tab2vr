import { beforeEach, describe, expect, it } from 'vitest';
import { SlantedTextures } from '../../src/core/slanted';

const T2 = 0x0de1, MAG = 0x2800, MIN = 0x2801, LINEAR = 0x2601, NEAREST = 0x2600, TRILINEAR = 0x2703, ANISO = 0x84fe;
type Tex = { aniso: number; deleted?: boolean };

function fakeGl() {
  let bound: Tex | null = null;
  const gl = {
    getExtension: () => ({}), isContextLost: () => false, texParameteri() {},
    getParameter: (n: number) => (n === 0x84ff ? 16 : n === 0x8069 ? bound : null),
    bindTexture(kind: number, t: Tex | null) { if (t?.deleted) throw new Error('deleted'); if (kind === T2) bound = t; },
    texParameterf(_: number, n: number, v: number) { if (n === ANISO) bound!.aniso = v; },
    deleteTexture(t: Tex) { t.deleted = true; },
  };
  return { gl: gl as unknown as WebGL2RenderingContext, bound: () => bound };
}
let gl: WebGL2RenderingContext, bound: () => Tex | null, s: SlantedTextures;
/** as three.js does it */
const make = (mag = LINEAR, min = TRILINEAR, own = 1): Tex => {
  const t: Tex = { aniso: 1 };
  gl.bindTexture(T2, t as never);
  gl.texParameteri(T2, MAG, mag);
  gl.texParameteri(T2, MIN, min);
  if (own > 1) gl.texParameterf(T2, ANISO, own);
  return t;
};
beforeEach(() => { const f = fakeGl(); gl = f.gl; bound = f.bound; s = new SlantedTextures(gl); });

describe('textures at a slant', () => {
  it('get clear in VR, and are as the page has made them afterwards', () => {
    const [a, b, c] = [make(), make(LINEAR, TRILINEAR, 4), make(LINEAR, TRILINEAR, 16)];
    expect([a.aniso, b.aniso, c.aniso]).toEqual([1, 4, 16]);
    expect(s.turn(true)).toBe(2);
    expect([a.aniso, b.aniso, c.aniso]).toEqual([8, 8, 16]);
    expect(bound()).toBe(c);
    s.turn(false);
    expect([a.aniso, b.aniso, c.aniso]).toEqual([1, 4, 16]);
  });
  it('those that come later as well', () => {
    s.turn(true);
    expect(make().aniso).toBe(8);
    const own = make(LINEAR, TRILINEAR, 2);
    expect(own.aniso).toBe(8);
    s.turn(false);
    expect(own.aniso).toBe(2);
  });
  it('hard pixels stay hard, and textures without smaller copies are left alone', () => {
    const all = [make(NEAREST), make(LINEAR, LINEAR)];
    s.turn(true);
    expect(all.map((t) => t.aniso)).toEqual([1, 1]);
    expect(make(NEAREST).aniso).toBe(1);
  });
  it('deleted ones are forgotten', () => { gl.deleteTexture(make() as never); make(); expect(s.turn(true)).toBe(1); });
});
