// A point of the page's picture may come out as "not a number": its shader has divided nothing by nothing. On the flat screen that is one dark
// point for one frame. But a glow is made of ever smaller copies of the picture, and one such point grows there until it covers all of it:
// a flash in a wrong colour. In VR it comes more often, and in one eye only. So the glow doesn't take these points in.

/** Where a glow begins: the bright parts of the picture are picked out. three.js's own, and the one of the library "postprocessing". */
const BEGINS = /(\bvec4\s+(\w+)\s*=\s*texture2D\(\s*\w+\s*,\s*vUv\s*\)\s*;)(?=\s*(?:float\s+\w+\s*=\s*luminance\(\s*\2\.(?:rgb|xyz)\s*\)|vec3\s+luma\s*=))/;
const PICKS = /\bsmoothstep\(\s*(?:luminosityThreshold|threshold)\b/;

/** The shader `source` with a black point instead of one that is not a number, and with numbers that can be stored. three.js does the same itself since r188. */
export function clearGlow(source: string): string {
  // WebGL 1 can't ask for it
  if (!source.startsWith('#version 300 es') || !PICKS.test(source)) return source;
  return source.replace(BEGINS, (all, _read, texel: string) => `${all} if (any(isnan(${texel}))) ${texel} = vec4(0.0); ${texel} = clamp(${texel}, 0.0, 65504.0);`);
}

const seen = new WeakSet<object>();

/** Every shader the page hands to this context from now on. */
export function keepGlowClear(gl: RenderingContext | null): void {
  if (!gl || !('texStorage2D' in gl) || seen.has(gl)) return;
  seen.add(gl);
  const g = gl as WebGL2RenderingContext, before = g.shaderSource;
  g.shaderSource = function (this: WebGL2RenderingContext, shader, source) {
    before.call(this, shader, typeof source === 'string' ? clearGlow(source) : source);
  };
}
