// The last touches of a page (dark corners, drops on a visor, a haze towards the sun) are often worked out about the middle of the picture.
// On a monitor the player looks there. The headset's lenses look outwards, each to its own side, so the middle of a picture is another direction
// for each eye: one of them sees a side of the world darker than the other does. Here such a shader counts from where the eye looks straight
// ahead. What it reads from the page's pictures stays where it is.
import { onlyCovers } from './headset-layer';
import type { FlatCamera } from './overlays';
import type { Matrix4, Object3D, WebGLRenderTarget } from 'three';

export const MIDDLE = 'tab2vrMiddle';
const HALF = String.raw`(?:0?\.50*|vec2\s*\(\s*0?\.50*\s*(?:,\s*0?\.50*\s*)?\))(?![\w.]|\s*[*/])`, ONE = String.raw`(?:1\.0*|vec2\s*\(\s*1\.0*\s*(?:,\s*1\.0*\s*)?\))(?![\w.]|\s*[*/])`, TWO = String.raw`2\.0*(?![\w.])`;
const READ = /\btexture\w*\s*\(\s*\w+\s*,\s*(\w+)\b/g;

interface Fn { name: string; params: string[]; from: number; body: number; to: number }

/** Where the bracket that opens at `from` closes, and what is between its commas. */
function inside(code: string, from: number): { parts: string[]; end: number } | null {
  const parts: string[] = [];
  for (let i = from, depth = 0, last = from + 1; i < code.length; i++) {
    const c = code[i]!;
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { if (--depth === 0) { parts.push(code.slice(last, i)); return { parts, end: i }; } } else if (c === ',' && depth === 1) { parts.push(code.slice(last, i)); last = i + 1; }
  }
  return null;
}

function functions(code: string): Fn[] {
  return [...code.matchAll(/\b(?:void|float|int|bool|[iub]?vec[234]|mat[234]|[A-Z]\w*)\s+(\w+)\s*(\()[^(){};]*\)\s*\{/g)].flatMap((m) => {
    const open = m.index + m[0].indexOf('('), given = inside(code, open), body = m.index + m[0].length - 1, all = inside(code, body);
    return given && all ? [{ name: m[1]!, params: given.parts.map((p) => /\bvec2\s+(\w+)\s*$/.exec(p)?.[1] ?? ''), from: open, body, to: all.end }] : [];
  });
}

/** Steps on a smaller picture often have no place handed to them, and work it out of the pixel they draw: which uniform makes a share of the picture of it. */
function ofPixel(code: string, value: string): number | null {
  const by = /^[\s(]*(?:floor\s*\(\s*)?gl_FragCoord\s*\.\s*xy(?:[\s\d.()+*-]|\bfloor\b|\bvec2\b)*[*/]\s*([A-Za-z_]\w*)(?:\s*\.\s*xy)?\s*$/.exec(value)?.[1];
  const given = by && new RegExp(`\\buniform\\b[^;{}]*\\b${by}\\b[^;{}]*;`).exec(code);
  return given ? given.index + given[0].length : null;
}

/** No `#if` is open there: every branch of the shader has what is declared. */
const always = (code: string, at: number): boolean => { let open = 0; for (const [, end] of code.slice(0, at).matchAll(/^[ \t]*#[ \t]*(?:if|(endif))/gm)) open += end ? -1 : 1; return !open; };

/** The first line of the shader that is no instruction to the compiler and stands in every branch: whatever counts from the middle comes after it. */
function firstLine(code: string): number | null {
  let on = false;
  for (const { 0: line, index } of code.matchAll(/[^\n]+/g)) {
    const told: boolean = on || /^\s*#/.test(line);
    on = told && /\\\s*$/.test(line);
    if (!told && line.trim() && always(code, index)) return index;
  }
  return null;
}

/** What runs when `main` does: three.js puts many functions into every shader that nothing there calls. */
function running(code: string, fns: Fn[], main: Fn): string {
  const reached = new Set([main]);
  for (const f of reached) for (const [, name] of code.slice(f.body, f.to).matchAll(/\b(\w+)\s*\(/g)) for (const g of fns) if (g.name === name) reached.add(g);
  return [...reached].map((f) => code.slice(f.body, f.to)).join('\n');
}

/** The code without calls that make one number of a place: that is no place any more. */
function placesOnly(text: string): string {
  for (let m; (m = /\b(?:length|dot|distance)\s*\(/.exec(text));) {
    const end = inside(text, m.index + m[0].length - 1)?.end;
    if (end === undefined) break;
    text = text.slice(0, m.index) + ' 0 ' + text.slice(end + 1);
  }
  return text;
}

/** The shader `source` of a step over the whole picture, counting from `MIDDLE`. The same `source`: it does not count from there, or uses that in a way that has to stay. */
export function aboutMiddle(source: string): string {
  if (source.includes(MIDDLE) || !/\btexture/.test(source)) return source;
  const code = source.replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, ' ')); // every letter stays where it is
  const declared = [...code.matchAll(/\b(?:varying|in)\s+(?:(?:highp|mediump|lowp)\s+)?vec2\s+(\w+)\s*;/g)], varyings = declared.map((m) => m[1]!);
  const fns = functions(code), main = fns.find((f) => f.name === 'main');
  if (!main) return source;
  // The names of the pixel's place in each function.
  const names = new Map(fns.map((f) => [f, new Set(varyings.filter((v) => !f.params.includes(v)))]));
  let declare = declared[0] && declared[0].index + declared[0][0].length;
  for (const f of fns) for (const [, name, value] of code.slice(f.body, f.to).matchAll(/\bvec2\s+(\w+)\s*=\s*([^;]*\bgl_FragCoord\b[^;]*);/g)) {
    const at = ofPixel(code, value!);
    if (at !== null) { names.get(f)!.add(name!); declare ??= at; }
  }
  if (declare === undefined) return source;
  for (let more = true; more;) {
    more = false;
    for (const f of fns) {
      const mine = names.get(f)!, body = code.slice(f.body, f.to);
      for (const [, to, from] of body.matchAll(/\bvec2\s+(\w+)\s*=\s*(\w+)\s*;/g)) if (mine.has(from!) && !mine.has(to!)) { mine.add(to!); more = true; }
      f.params.forEach((p, i) => {
        if (!p || mine.has(p)) return;
        const calls = fns.flatMap((g) => [...code.slice(g.body, g.to).matchAll(new RegExp(`\\b${f.name}\\s*\\(`, 'g'))].map((m) => ({ g, arg: inside(code, g.body + m.index + m[0].length - 1)?.parts[i]?.trim() })));
        // Its neighbours are places of the picture as well.
        if (calls.length && calls.every(({ g, arg }) => arg && names.get(g)!.has(/^(\w+)\s*[-+]/.exec(arg)?.[1] ?? arg) && !new RegExp(`[-+]\\s*${HALF}\\s*$`).test(arg))) { mine.add(p); more = true; }
      });
    }
  }
  if (!fns.some((f) => [...code.slice(f.body, f.to).matchAll(READ)].some((m) => names.get(f)!.has(m[1]!)))) return source; // no step of the picture
  const found: Array<{ at: number; put: string }> = [];
  let rays = false;
  for (const f of fns) {
    const mine = [...names.get(f)!], body = code.slice(f.body, f.to);
    if (!mine.length) continue;
    const N = String.raw`(?<![\w.])(?:${mine.join('|')})(?:\.(xy|x|y))?(?![\w.])`, free = String.raw`(?<![*/-]\s*)`, here: typeof found = [];
    const add = (re: string, make: (m: RegExpExecArray, one: string) => [number, string]) => {
      for (const m of body.matchAll(new RegExp(re, 'g'))) { const one = m[1] === 'x' || m[1] === 'y' ? `${MIDDLE}.${m[1]}` : MIDDLE, [at, put] = make(m, one); here.push({ at: m.index + at, put }); }
    };
    add(`${free}(?:${N})(?=\\s*-\\s*${HALF})`, (m, one) => [m[0].length, `-${one}`]);
    add(`${free}${HALF}\\s*-\\s*${N}(?!\\s*[*/])`, (m, one) => [m[0].indexOf('-'), `+${one}`]);
    add(`\\bdistance\\s*\\(\\s*${N}(?=\\s*,\\s*${HALF})`, (m, one) => [m[0].length, `-${one}`]);
    const before = here.length;
    add(`${free}${N}\\s*\\*\\s*${TWO}(?=\\s*-\\s*${ONE})`, (m, one) => [m[0].length, `-2.0*${one}`]);
    add(`${free}(?<![\\w.])${TWO}\\s*\\*\\s*${N}(?=\\s*-\\s*${ONE})`, (m, one) => [m[0].length, `-2.0*${one}`]);
    rays ||= here.length > before;
    // Followed through the function: is it made a place in the picture again, or one for the camera's matrices? Then it has to stay.
    const places = new Set<string>(), holds = (t: string) => [...places].some((p) => new RegExp(`(?<![\\w.])${p}\\b`).test(t));
    let start = 0;
    for (const line of body.split(/[;{}]/)) {
      const own = here.some((h) => h.at >= start && h.at <= start + line.length), text = placesOnly(line);
      start += line.length + 1;
      if (!own && !holds(line)) continue;
      if (own && /\babs\s*\(/.test(line)) return source; // how far the edge is
      if ((own || holds(text)) && (/\bvec4\s*\(/.test(text) || new RegExp(`\\+\\s*${HALF}|(?<![\\w.])${HALF}\\s*\\+`).test(text))) return source;
      const set = /\bvec2\s+(\w+)\s*=/.exec(line) ?? /^\s*(\w+)\s*[-+*/]?=(?!=)/.exec(line);
      if (set && !mine.includes(set[1]!) && (own || holds(text)) && (/\bvec2\s+\w+\s*=/.test(line) || new RegExp(`\\bvec2\\s+${set[1]}\\b`).test(body))) places.add(set[1]!);
    }
    found.push(...here.map(({ at, put }) => ({ at: f.body + at, put })));
  }
  if (!found.length || (rays && new RegExp(String.raw`\*\s*0?\.50*\s*\+\s*${HALF}`).test(running(code, fns, main)))) return source; // it looks for places in the picture by itself
  // The page may have the first of its places only for some of its pictures, inside an `#ifdef`.
  if (!always(code, declare) || found.some((f) => f.at < declare!)) {
    const first = firstLine(code);
    if (first === null || found.some((f) => f.at < first)) return source;
    declare = first;
  }
  let out = source;
  for (const { at, put } of [...found, { at: declare, put: ` uniform highp vec2 ${MIDDLE};` }].sort((a, b) => b.at - a.at)) out = out.slice(0, at) + put + out.slice(at);
  return out;
}

type Gl = WebGL2RenderingContext;
interface Counted { place: WebGLUniformLocation | null; x: number; y: number }

/** The page's programs that count from the middle, and where that is now. */
class Middles {
  private readonly shaders = new WeakSet<WebGLShader>();
  private readonly programs = new WeakMap<WebGLProgram, Counted | null>();
  private readonly use: Gl['useProgram'];
  private now: WebGLProgram | null = null;
  private x = 0;
  private y = 0;

  constructor(private readonly gl: Gl) {
    const { shaderSource, attachShader, useProgram } = gl;
    this.use = useProgram;
    gl.shaderSource = (shader, source) => {
      const text = typeof source === 'string' ? aboutMiddle(source) : source;
      if (text !== source) this.shaders.add(shader);
      shaderSource.call(gl, shader, text);
    };
    gl.attachShader = (program, shader) => {
      if (this.shaders.has(shader)) this.programs.set(program, null);
      attachShader.call(gl, program, shader);
    };
    gl.useProgram = (program) => {
      useProgram.call(gl, program);
      this.now = program;
      this.tell();
    };
  }

  /** While `draw` runs, the eye looks straight ahead this far from the middle of the picture, in shares of it. */
  during(x: number, y: number, draw: () => void): void {
    const [a, b] = [this.x, this.y];
    [this.x, this.y] = [x, y];
    this.tell();
    try { draw(); } finally {
      [this.x, this.y] = [a, b];
      this.tell();
    }
  }

  private tell(): void {
    const { gl, now, x, y } = this;
    if (!now) return;
    let its = this.programs.get(now);
    if (its === undefined || (!its && !x && !y)) return;
    if (!its) this.programs.set(now, its = { place: gl.getUniformLocation(now, MIDDLE), x: 0, y: 0 });
    if (its.x === x && its.y === y) return;
    gl.uniform2f(its.place, x, y);
    [its.x, its.y] = [x, y];
  }
}

const watched = new WeakMap<object, Middles>();

/** Every shader the page hands to this context from now on. */
export function watchMiddles(gl: RenderingContext | null): void {
  if (gl && 'texStorage2D' in gl && !watched.has(gl)) watched.set(gl, new Middles(gl as Gl));
}

/** As large as the page's picture, or the same made smaller: glow, haze and shadows in corners are often worked out at half its size. */
function ofPicture({ width, height }: { width: number; height: number }, [w, h]: readonly [number, number]): boolean {
  const share = width / w;
  return share > 0.12 && width <= w + 1 && Math.abs(height - h * share) <= 1 + h / w;
}

/** `draw` is a step of the page for an eye with this lens. `size`: of the page's picture. */
export function aheadOf(gl: object, lens: Matrix4, size: readonly [number, number], step: { scene: Object3D; camera: FlatCamera; target: WebGLRenderTarget | null; toScreen: boolean }, draw: () => void): void {
  const m = watched.get(gl), { scene, camera, target, toScreen } = step, e = lens.elements;
  const whole = toScreen || (!!target && ofPicture(target, size));
  if (!m || !whole || (!e[8] && !e[9]) || (camera as { isPerspectiveCamera?: boolean }).isPerspectiveCamera || !onlyCovers(scene, camera)) return draw();
  m.during(-e[8]! / 2, -e[9]! / 2, draw);
}
