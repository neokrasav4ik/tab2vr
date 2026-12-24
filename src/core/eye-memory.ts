// Pages smooth their picture with the one of the frame before. When each eye gets a picture of its own, each needs a memory
// of its own: what is left in the page's buffers is the picture of the eye drawn last.
import type { GpuRenderer } from './webgpu';

/** A texture of the page, as three.js knows it. */
export interface PageTexture { isTexture?: boolean; image?: { width?: number; height?: number } | null }
/** `before`: what was in there until the page's last frame, for textures that a step both reads and then draws over. */
interface Kept { from: GPUTexture; copies: Array<GPUTexture | undefined>; before: Array<GPUTexture | undefined>; over: boolean }

const FEW = 16; // pixels: too small for a picture of the view

/** So small that it only says something about the whole view, like how bright it is. That has to be the same for both eyes. */
export const isSummary = (t: PageTexture): boolean => { const { width = 0, height = 0 } = t.image ?? {}; return width * height > 0 && width * height <= FEW; };

/** three.js hands its work in at the end of each pass: this goes before the one that is being recorded. No `to`: into a new one. */
export function copyPicture(device: GPUDevice, from: GPUTexture, to?: GPUTexture): GPUTexture {
  to ??= device.createTexture({
    label: 'tab2vr memory', size: [from.width, from.height, from.depthOrArrayLayers], format: from.format, sampleCount: from.sampleCount,
    mipLevelCount: from.mipLevelCount, usage: 3, // COPY_SRC | COPY_DST
  });
  const encoder = device.createCommandEncoder({ label: 'tab2vr memory' });
  for (let level = 0; level < from.mipLevelCount; level++) {
    const side = (n: number) => Math.max(1, n >> level);
    encoder.copyTextureToTexture({ texture: from, mipLevel: level }, { texture: to, mipLevel: level }, [side(from.width), side(from.height), from.depthOrArrayLayers]);
  }
  device.queue.submit([encoder.finish()]);
  return to;
}

export class EyeMemory {
  /** textures that the page's own steps draw to */
  private readonly own = new WeakSet<object>();
  private readonly remembered = new Map<PageTexture, Kept>();
  private readonly written = new Set<PageTexture>();
  private readonly given = new Set<PageTexture>();
  private eye = 0;
  /** which step drew it last: many pages smooth with two textures that change places */
  private readonly drawnBy = new WeakMap<PageTexture, { by: object; k: number }>();
  /** What each step has drawn to in the page's last frame. Null: to several, one after another. */
  private newest = new Map<object, readonly PageTexture[] | null>();
  private older = this.newest;
  private repeats = false;
  private same = false;

  constructor(private readonly gpu: GpuRenderer) {}

  /** From here on eye `i` is drawn. */
  begin(i: number): void {
    this.eye = i;
    this.written.clear();
    this.given.clear();
  }

  draws(t: PageTexture): boolean { return this.own.has(t); }

  /** The page starts a frame of its own. */
  frame(): void { this.repeats = this.same = false; this.older = this.newest; this.newest = new Map(); }

  /**
   * The page has skipped its frame, the one before is drawn once more. What that had from an earlier one is one picture too old by now.
   * `same`: but it is what the page's numbers are about, so it gets that very picture again.
   */
  again(same = false): void { this.repeats = true; this.same = same; this.newest = this.older; }

  /** A step is about to read it. Not drawn yet in this frame: it is a memory of an earlier one. */
  reads(t: PageTexture): void {
    if (!this.own.has(t) || this.written.has(t) || this.given.has(t) || isSummary(t)) return;
    this.given.add(t);
    const kept = this.remembered.get(t);
    if (!kept) { this.remembered.set(t, { from: null as unknown as GPUTexture, copies: [], before: [], over: false }); return; }
    const texture = this.textureOf(t), copy = kept.copies[this.eye];
    if (copy && texture === kept.from) copyPicture(this.device!, (this.same ? kept.over && kept.before[this.eye] : this.repeats && this.successor(t, texture)) || copy, texture);
  }

  writes(t: PageTexture): void {
    this.own.add(t);
    this.written.add(t);
  }

  /** `by`: the step that has drawn all of these. */
  wrote(all: readonly PageTexture[], by: object | null): void {
    for (const t of all) this.writes(t);
    if (!by || !all.length || this.repeats) return;
    const before = this.newest.get(by);
    this.newest.set(by, before === undefined || before?.[0] === all[0] ? all : null);
    all.forEach((t, k) => this.drawnBy.set(t, { by, k }));
  }

  /** What this eye has got since in the other one of two textures that change places. */
  private successor(t: PageTexture, texture: GPUTexture): GPUTexture | null {
    const last = this.drawnBy.get(t), other = last && this.newest.get(last.by)?.[last.k];
    if (!other || other === t) return null;
    const kept = this.remembered.get(other), copy = kept?.copies[this.eye];
    return copy && kept.from === this.textureOf(other) && (['width', 'height', 'format', 'mipLevelCount', 'sampleCount', 'depthOrArrayLayers'] as const).every((k) => copy[k] === texture[k]) ? copy : null;
  }

  /** The picture of this eye is finished: keep what it will need again. */
  end(): void {
    for (const t of this.written) {
      const kept = this.remembered.get(t), texture = kept && this.textureOf(t);
      if (!kept || !texture) continue;
      if (kept.from !== texture) { this.free(kept); kept.from = texture; }
      if (!this.repeats) {
        kept.over = this.given.has(t);
        if (kept.over) [kept.copies[this.eye], kept.before[this.eye]] = [kept.before[this.eye], kept.copies[this.eye]];
      }
      kept.copies[this.eye] = copyPicture(this.device!, texture, kept.copies[this.eye]);
    }
  }

  dispose(): void {
    for (const k of this.remembered.values()) this.free(k);
    this.remembered.clear();
  }

  private free(k: Kept): void { for (const c of [...k.copies.splice(0), ...k.before.splice(0)]) c?.destroy(); }

  private get device(): GPUDevice | undefined { return this.gpu.backend.device as unknown as GPUDevice | undefined; }

  private textureOf(t: PageTexture): GPUTexture | undefined {
    const backend = this.gpu.backend as unknown as { get(o: object): { texture?: GPUTexture } };
    const { texture } = backend.get(t);
    return texture && texture.usage & 1 && texture.usage & 2 ? texture : undefined;
  }
}
