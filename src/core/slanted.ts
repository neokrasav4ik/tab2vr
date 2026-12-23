// Ground and walls seen at a slant: a texture with smaller copies of itself turns into a blur a few meters away, unless the graphics card takes
// several samples along the slant. three.js asks for one, and many pages leave it at that: on a monitor it hardly shows, in a headset the
// road ahead is the most of the picture. The card does it itself, at next to no cost.
type Gl = WebGL2RenderingContext;
const MIN_FILTER = 0x2801, MAG_FILTER = 0x2800, TRILINEAR = 0x2703, LINEAR = 0x2601, ANISOTROPY = 0x84fe, MOST = 0x84ff;
const BINDINGS = new Map([[0x0de1, 0x8069], [0x8c1a, 0x8c1d]]); // TEXTURE_2D, TEXTURE_2D_ARRAY
const SAMPLES = 8;

interface Seen { texture: WeakRef<WebGLTexture>; kind: number; own: number }

/** Knows the textures of a context from the way the page sets them up. */
export class SlantedTextures {
  private seen = new Map<WeakRef<WebGLTexture>, Seen>();
  private readonly refs = new WeakMap<WebGLTexture, WeakRef<WebGLTexture>>();
  /** what the page has just said about how the texture looks from close by: hard pixels must stay hard */
  private near: { texture: WebGLTexture | null; filter: number } = { texture: null, filter: 0 };
  private most = 0;
  private readonly raw: Gl['texParameterf'];
  isOn = false;

  constructor(private readonly gl: Gl) {
    const { texParameteri, texParameterf, deleteTexture } = gl;
    this.raw = texParameterf;
    gl.deleteTexture = (texture) => {
      const ref = texture && this.refs.get(texture);
      if (ref) this.seen.delete(ref);
      deleteTexture.call(gl, texture);
    };
    gl.texParameteri = (kind, name, value) => {
      texParameteri.call(gl, kind, name, value);
      if (name === MAG_FILTER || name === MIN_FILTER) this.note(kind, name, value);
    };
    gl.texParameterf = (kind, name, value) => {
      if (name !== ANISOTROPY) return texParameterf.call(gl, kind, name, value);
      const seen = this.find(kind);
      if (seen) seen.own = value;
      texParameterf.call(gl, kind, name, seen && this.isOn ? Math.max(value, this.most) : value);
    };
  }

  private bound(kind: number): WebGLTexture | null {
    const binding = BINDINGS.get(kind);
    return binding ? this.gl.getParameter(binding) as WebGLTexture | null : null; // the browser knows that without asking the card
  }
  private find(kind: number): Seen | undefined {
    const texture = this.bound(kind), ref = texture && this.refs.get(texture);
    return ref ? this.seen.get(ref) : undefined;
  }

  private note(kind: number, name: number, value: number): void {
    const texture = this.bound(kind);
    if (!texture) return;
    if (name === MAG_FILTER) { this.near = { texture, filter: value }; return; }
    let ref = this.refs.get(texture);
    if (value !== TRILINEAR || this.near.texture !== texture || this.near.filter !== LINEAR) { if (ref) this.seen.delete(ref); return; }
    if (!ref) this.refs.set(texture, ref = new WeakRef(texture));
    const seen = this.seen.get(ref) ?? { texture: ref, kind, own: 1 };
    this.seen.set(ref, seen);
    if (this.isOn && seen.own < this.most) this.raw.call(this.gl, kind, ANISOTROPY, this.most);
  }

  /** Returns how many textures it has changed. */
  turn(on: boolean): number {
    const { gl } = this;
    if (on === this.isOn || gl.isContextLost()) return 0;
    this.most ||= gl.getExtension('EXT_texture_filter_anisotropic') ? Math.min(SAMPLES, gl.getParameter(MOST) as number) : 1;
    if (this.most < 2) return 0;
    let count = 0;
    const before = [...BINDINGS.keys()].map((kind) => [kind, this.bound(kind)] as const);
    for (const [ref, s] of this.seen) {
      const texture = ref.deref();
      if (!texture) { this.seen.delete(ref); continue; }
      if (s.own >= this.most) continue;
      gl.bindTexture(s.kind, texture);
      this.raw.call(gl, s.kind, ANISOTROPY, on ? this.most : s.own);
      count++;
    }
    for (const [kind, texture] of before) gl.bindTexture(kind, texture);
    this.isOn = on;
    return count;
  }
}

const known = new WeakMap<object, SlantedTextures>();
/** The page has got a context. */
export function noteTextures(context: object | null): void {
  if (context && !known.has(context) && 'texStorage3D' in context) known.set(context, new SlantedTextures(context as Gl));
}
export const texturesOf = (context: object): SlantedTextures | undefined => known.get(context);
