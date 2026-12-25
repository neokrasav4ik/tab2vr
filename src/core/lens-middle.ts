// The last touches of a page (drops on a visor, dark corners, coloured fringes) are worked out from the pixels of the picture, about its middle.
// The headset's lenses look a little to the side, each to another one, so the middle of an eye's picture is not where the eye looks straight ahead:
// drops at the same pixels of both pictures are seen double. Here such a shader counts its pixels from where the eye looks straight ahead, and
// reads the page's pictures of the world where they really are.

/** A shader's pixels, and those of its pictures, are moved by whole steps of so many: a picture of half or a quarter of the size is met exactly. */
const GRID = 4;
const COORDS = /@builtin\(\s*position\s*\)\s*(\w+)\s*:\s*vec4(?:<\s*f32\s*>|f)/g;
const READ = /\btexture(Load|Sample(?:Level|Bias|Grad|Compare|CompareLevel|BaseClampToEdge)?|Gather(?:Compare)?)\s*\(/;

export interface Shift { /** in pixels of the picture that is drawn */ x: number; y: number; width: number; height: number }

/** How far the middle of the page's picture is from where the eye looks straight ahead. Null: it is there. */
export function shiftOfLens(projection: ArrayLike<number>, width: number, height: number): Shift | null {
  const steps = (share: number, size: number) => Math.round((share * size) / 2 / GRID) * GRID || 0;
  const x = steps(projection[8]!, width), y = steps(-projection[9]!, height);
  return x || y ? { x, y, width, height } : null;
}

/** Where the bracket that opens at `from` closes, and the commas between its parts. */
function parts(code: string, from: number): { commas: number[]; end: number } | null {
  const commas: number[] = [];
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    const c = code[i]!;
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { if (--depth === 0) return { commas, end: i }; } else if (c === ',' && depth === 1) commas.push(i);
  }
  return null;
}

interface Fn { name: string; /** of `fn` itself, of the bracket of what it is given, of its body, and where that ends */ at: number; open: number; body: number; end: number }

/** The functions that `main` calls, by whatever way, and itself. */
function used(code: string, main: Fn, all: readonly Fn[]): Fn[] {
  const found = [main];
  for (const f of found) {
    const text = code.slice(f.body, f.end);
    for (const g of all) if (!found.includes(g) && new RegExp(`\\b${g.name}\\s*\\(`).test(text)) found.push(g);
  }
  return found;
}

function functions(code: string): Fn[] {
  return [...code.matchAll(/\bfn\s+(\w+)\s*\(/g)].flatMap((m) => {
    const open = m.index + m[0].length - 1, given = parts(code, open), body = given ? code.indexOf('{', given.end) : -1, end = body < 0 ? null : parts(code, body);
    return end ? [{ name: m[1]!, at: m.index, open, body, end: end.end + 1 }] : [];
  });
}

/** The code without its reads of pictures, or other calls. */
function without(calls: RegExp, text: string): string {
  let out = '';
  for (let m = calls.exec(text); m; m = calls.exec(text)) {
    const open = m.index + m[0].length - 1, found = parts(text, open);
    if (!found) break;
    out += text.slice(0, m.index) + '0.0';
    text = text.slice(found.end + 1);
  }
  return out + text;
}

/**
 * What the shader works out from the place of its pixel. 'edges': it stops at the edges of the picture by itself, and would do so in the wrong place.
 * 'reads': it only reads pictures there, as a blur does. 'draws': there is something about the place itself, as drops or dark corners.
 */
function usesPlace(code: string, main: Fn, all: readonly Fn[], name: string): 'edges' | 'reads' | 'draws' {
  /** `at`: names of what comes from the place, `held`: of what has been kept from going past a limit since. */
  const known = new Map(all.map((f) => [f, { at: new Set<string>(f === main ? [name] : []), held: new Set<string>() }]));
  const names = (text: string, set: Set<string>) => (text.match(/(?<!\.)\b[A-Za-z_]\w*/g) ?? []).some((w) => set.has(w));
  const calls = new RegExp(`\\b(?:${all.map((f) => f.name).join('|')})\\s*\\(`); // what they draw is found in them
  let draws = false;
  for (let more = true; more;) {
    more = false;
    const add = (set: Set<string>, word: string) => { if (!set.has(word)) { set.add(word); more = true; } };
    for (const f of all) {
      const { at, held } = known.get(f)!, whole = code.slice(f.body + 1, f.end - 1), text = without(READ, whole);
      if (!at.size) continue;
      const holds = (t: string) => names(t, held) || (/\b(?:clamp|saturate)\s*\(/.test(t) && names(t, at));
      for (let rest = whole, m = READ.exec(rest); m; m = READ.exec(rest)) {
        rest = rest.slice(m.index + m[0].length - 1);
        const cuts = parts(rest, 0);
        if (!cuts || holds(without(READ, rest.slice(1, cuts.end)))) return 'edges';
      }
      for (const line of text.split(/[;{}]/)) {
        if (names(line, at) && /[<>]=?\s*(?:vec2\S*?\(\s*)?[01](?:\.0*)?f?\s*(?:[),|&]|$)/.test(line)) return 'edges';
        const set = /^\s*(?:(?:let|var)\s+)?(\w+)\s*(?::[^=]*)?=(?!=)([\s\S]*)$/.exec(line);
        if (!names(set ? set[2]! : without(calls, line), at)) continue;
        if (!set) { draws = true; continue; }
        add(at, set[1]!);
        if (holds(set[2]!)) add(held, set[1]!);
      }
      for (const g of all) for (const m of text.matchAll(new RegExp(`\\b${g.name}\\s*\\(`, 'g'))) {
        const open = m.index + m[0].length - 1, found = parts(text, open), given = parts(code, g.open), its = known.get(g)!;
        if (!found || !given) continue;
        const cuts = [open, ...found.commas, found.end], asked = [g.open, ...given.commas, given.end];
        cuts.slice(1).forEach((end, i) => {
          const arg = text.slice(cuts[i]! + 1, end), param = asked[i + 1] === undefined ? undefined : /(\w+)\s*:/.exec(code.slice(asked[i]! + 1, asked[i + 1]))?.[1];
          if (!param || !names(arg, at)) return;
          add(its.at, param);
          if (holds(arg)) add(its.held, param);
        });
      }
    }
  }
  return draws ? 'draws' : 'reads';
}

/** The same shader for an eye. Null: it draws nothing about the middle of the picture, or not in a way that is known here. */
export function centred(source: string, { x, y, width, height }: Shift): string | null {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' '), inputs = [...code.matchAll(COORDS)];
  if (inputs.length !== 1 || /\btab2vr/.test(code)) return null;
  const [input] = inputs, name = input![1]!, all = functions(code), main = all.find((f) => f.open < input!.index && input!.index < f.body);
  if (!main) return null; // in a structure: not here
  const fns = used(code, main, all), outside = all.reduceRight((text, f) => text.slice(0, f.at) + text.slice(f.end), code);
  const kinds = new Map<string, Set<string>>();
  for (const text of [outside, ...fns.map((f) => code.slice(f.open, f.body))]) for (const [, picture, kind] of text.matchAll(/\b(\w+)\s*:\s*(texture_\w+)/g)) kinds.set(picture!, (kinds.get(picture!) ?? new Set()).add(kind!));
  let known = true, any = false;
  const reads = (text: string): string => {
    const m = READ.exec(text);
    if (!m) return text;
    const open = m.index + m[0].length - 1, found = parts(text, open), which = m[1]!;
    // Pixel by pixel they stop at the last one by themselves, and with the depth they work out places in the world.
    if (!found || which === 'Load' || which.includes('Gather') || which.includes('Compare')) { known = false; return text; }
    const cuts = [open, ...found.commas, found.end], args = cuts.slice(1).map((end, i) => text.slice(cuts[i]! + 1, end)), kind = [...kinds.get(args[0]!.trim()) ?? []];
    if (!kind.length || kind.some((k) => k.includes('depth')) || (kind.includes('texture_2d') && kind.length > 1)) known = false; // or out of a list, or by another name
    const inner = args.map(reads);
    if (kind[0] === 'texture_2d') { any = true; inner[2] = ` (${inner[2]!}) - tab2vrShare(textureDimensions(${args[0]!.trim()}, 0))`; }
    return `${text.slice(0, open)}(${inner.join(',')})${reads(text.slice(found.end + 1))}`;
  };
  let done = code;
  for (const f of [...fns].sort((a, b) => b.at - a.at)) {
    let head = done.slice(f.at, f.body + 1), body = reads(done.slice(f.body + 1, f.end));
    if (f === main) {
      const at = input!.index + input![0].indexOf(name, input![0].indexOf(')')) - f.at;
      head = `${head.slice(0, at)}tab2vrAt${head.slice(at + name.length)}\n  let ${name} = tab2vrAt + vec4<f32>(${x}.0, ${y}.0, 0.0, 0.0);`;
    }
    done = done.slice(0, f.at) + head + body + done.slice(f.end);
  }
  if (!known || !any || usesPlace(code, main, fns, name) !== 'draws') return null;
  // Only the page's pictures of the world are as long and as wide as the eye's: noise, or a picture that was loaded, belongs to the pixels as the page counts them.
  return `${done}
fn tab2vrIsWorld(size: vec2<u32>) -> bool { let s = vec2<f32>(size); return s.x > 1.0 && abs(s.x * ${height}.0 - s.y * ${width}.0) <= ${width + height}.0 + s.x + s.y; }
fn tab2vrShare(size: vec2<u32>) -> vec2<f32> { return select(vec2<f32>(0.0), vec2<f32>(${x / width}, ${y / height}), tab2vrIsWorld(size)); }
`;
}

type Win = Window & typeof globalThis;
interface Made { device: GPUDevice; descriptor: GPURenderPipelineDescriptor; code: string; eyes: Map<string, GPURenderPipeline | null>; /** the newest ready one of each eye */ last: Map<string, GPURenderPipeline> }

/** Remembers how the page's full-screen shaders were made, from the start: during the session it is too late to ask. */
export class LensMiddle {
  private readonly codes = new WeakMap<GPUShaderModule, string>();
  private readonly made = new WeakMap<GPURenderPipeline, Made>();
  private shift: (() => Shift | null) | null = null;
  private unhook: (() => void) | null = null;

  constructor(private readonly win: Win) {
    if (!('GPUDevice' in win)) return;
    const proto = win.GPUDevice.prototype, { createShaderModule, createRenderPipeline, createRenderPipelineAsync } = proto, self = this;
    proto.createShaderModule = function (d) {
      const module = createShaderModule.call(this, d);
      if (d.code.includes('@fragment') && READ.test(d.code) && d.code.search(COORDS) >= 0) self.codes.set(module, d.code);
      return module;
    };
    proto.createRenderPipeline = function (d) { const copy = self.copyOf(d), p = createRenderPipeline.call(this, d); self.note(this, p, copy); return p; };
    proto.createRenderPipelineAsync = function (d) {
      const copy = self.copyOf(d), asked = createRenderPipelineAsync.call(this, d);
      return copy ? asked.then((p) => { self.note(this, p, copy); return p; }) : asked;
    };
  }

  /** What is drawn in `draw` is a finishing touch in a picture that an eye sees with this shift. */
  during(shift: () => Shift | null, draw: () => void): void {
    const outer = this.shift;
    this.shift = shift;
    try { draw(); } finally { this.shift = outer; }
  }

  start(): void {
    if (this.unhook || !('GPURenderPassEncoder' in this.win)) return;
    const proto = this.win.GPURenderPassEncoder.prototype, own = proto.setPipeline, self = this;
    const mine = proto.setPipeline = function (p) { const shift = self.shift?.(); own.call(this, (shift && self.forEye(p, shift)) || p); };
    this.unhook = () => { if (proto.setPipeline === mine) proto.setPipeline = own; };
  }

  stop(): void { this.unhook?.(); this.unhook = null; this.shift = null; }

  /** three.js writes the next pipeline into the same description. */
  private copyOf(d: GPURenderPipelineDescriptor): GPURenderPipelineDescriptor | null {
    if (!d.fragment || !this.codes.has(d.fragment.module)) return null;
    const { GPUShaderModule, GPUPipelineLayout } = this.win;
    const copy = (v: unknown): unknown => {
      if (typeof v !== 'object' || !v || v instanceof GPUShaderModule || v instanceof GPUPipelineLayout) return v;
      return Array.isArray(v) ? v.map(copy) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)]));
    };
    return copy(d) as GPURenderPipelineDescriptor;
  }

  private note(device: GPUDevice, p: GPURenderPipeline, descriptor: GPURenderPipelineDescriptor | null): void {
    if (descriptor && descriptor.layout !== 'auto') this.made.set(p, { device, descriptor, code: this.codes.get(descriptor.fragment!.module)!, eyes: new Map(), last: new Map() });
  }

  /**
   * Until it is ready, and if the card refuses it, the page's own goes on. When only the size of the picture has changed, as it does again and
   * again while a card is busy, the one for the size before does: its drops are nearly in place, the page's own would jump.
   */
  private forEye(p: GPURenderPipeline, shift: Shift): GPURenderPipeline | null {
    const made = this.made.get(p);
    if (!made) return null;
    const { device, descriptor, code, eyes, last } = made, key = Object.values(shift).join(), eye = `${Math.sign(shift.x)},${Math.sign(shift.y)}`, ready = eyes.get(key);
    if (ready !== undefined) return ready ?? last.get(eye) ?? null;
    if (eyes.size > 7) eyes.clear(); // the size of the picture has changed again and again
    eyes.set(key, null);
    const own = centred(code, shift);
    if (!own) return null;
    device.pushErrorScope('validation');
    const module = device.createShaderModule({ code: own });
    device.popErrorScope().catch(() => null);
    device.createRenderPipelineAsync({ ...descriptor, fragment: { ...descriptor.fragment!, module } }).then((q) => { eyes.set(key, q); last.set(eye, q); }, () => { /* the page's own */ });
    return last.get(eye) ?? null;
  }
}
