// Chrome on Windows draws with Direct3D. There a shadow map that is read with textureLod in a vertex shader becomes an instruction that vertex
// shaders don't have (ANGLE makes it SampleCmp, and only for texture() SampleCmpLevelZero). The shader can't be made, and that takes the
// graphics card away from the whole page, with tab2vr or without. In a vertex shader texture() reads the same level: there is no other one to
// choose, as nothing is known about the neighbours of a pixel. So it is asked for like that.
const NAMES = /\bsampler2DShadow\s+([^;(){}]+)/g;
const READS = /\btextureLod\s*\(\s*(\w+)\s*,/g;
const ZERO = /^\s*(?:0+\.?0*|\.0+)f?\s*$/i;

/** The same shader, with `texture` where a shadow map is read at its first level. */
export function plainShadowReads(source: string): string {
  if (!source.includes('sampler2DShadow') || !source.includes('textureLod')) return source;
  // uniform sampler2DShadow a, b[2]; and also (sampler2DShadow a, vec3 at): what is no name by itself is another parameter
  const names = new Set([...source.matchAll(NAMES)].flatMap((m) => m[1]!.split(',').map((n) => n.trim())));
  const edits: Array<[number, number, string]> = [];
  let out = '', from = 0;
  for (const m of source.matchAll(READS)) {
    if (!names.has(m[1]!)) continue;
    const start = m.index + m[0].length, at = lastArgument(source, start);
    if (!at || !ZERO.test(source.slice(at.comma + 1, at.end))) continue;
    // What is inside may hold another one: only the word and the level go, each in its place.
    edits.push([m.index, m.index + 'textureLod'.length, 'texture'], [at.comma, at.end, '']);
  }
  for (const [a, b, text] of edits.sort((x, y) => x[0] - y[0])) { out += source.slice(from, a) + text; from = b; }
  return out + source.slice(from);
}

/** The last comma of a call's own arguments, and its closing bracket. */
function lastArgument(s: string, start: number): { comma: number; end: number } | null {
  let depth = 0, comma = -1;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' && !depth) return comma < 0 ? null : { comma, end: i };
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && !depth) comma = i;
  }
  return null;
}

const seen = new WeakSet<object>();

/** Every vertex shader the page hands to this context from now on. */
export function keepVertexShadows(gl: RenderingContext | null): void {
  if (!gl || !('texStorage2D' in gl) || seen.has(gl)) return; // WebGL 1 has no such samplers
  seen.add(gl);
  const g = gl as WebGL2RenderingContext, before = g.shaderSource;
  g.shaderSource = function (this: WebGL2RenderingContext, shader, source) {
    let text = source;
    try { if (typeof source === 'string' && source.includes('sampler2DShadow') && this.getShaderParameter(shader, this.SHADER_TYPE) === this.VERTEX_SHADER) text = plainShadowReads(source); } catch { text = source; }
    return before.call(this, shader, text);
  };
}
