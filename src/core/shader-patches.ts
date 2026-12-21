// Small changes in the page's own shaders while in VR, for effects made for one flat picture. They come from the site's profile.
import type { Matrix4, ShaderMaterial } from 'three';
import type { Material, Mesh, Scene } from './three';

/** `find` must be in the shader word for word. `replace` may use `pageViewProjection`: world → the picture of the page's camera. */
export interface ShaderPatch { find: string; replace: string }

const UNIFORM = 'pageViewProjection';
interface Original { vertexShader: string; fragmentShader: string }

export class ShaderPatches {
  private readonly originals = new Map<ShaderMaterial, Original>();

  constructor(private readonly patches: readonly ShaderPatch[], private readonly view: Matrix4) {}

  /** Returns the patches that found nothing to change: the site must have been updated. */
  apply(scene: Scene): ShaderPatch[] {
    const unused = new Set(this.patches);
    scene.traverse((o) => {
      const { material } = o as Mesh;
      for (const m of (Array.isArray(material) ? material : [material]) as Array<Material | undefined>) {
        const s = m as ShaderMaterial | undefined;
        if (!s?.isShaderMaterial) continue;
        const original = this.originals.get(s) ?? { vertexShader: s.vertexShader, fragmentShader: s.fragmentShader };
        const patched = { vertexShader: this.patch(original.vertexShader, unused), fragmentShader: this.patch(original.fragmentShader, unused) };
        if (this.originals.has(s) || (patched.vertexShader === original.vertexShader && patched.fragmentShader === original.fragmentShader)) continue;
        this.originals.set(s, original);
        s.uniforms[UNIFORM] = { value: this.view };
        Object.assign(s, patched, { needsUpdate: true });
      }
    });
    return [...unused];
  }

  restore(): void {
    for (const [m, original] of this.originals) {
      Object.assign(m, original, { needsUpdate: true });
      delete m.uniforms[UNIFORM];
    }
    this.originals.clear();
  }

  private patch(source: string, unused: Set<ShaderPatch>): string {
    let out = source;
    for (const p of this.patches) {
      if (!out.includes(p.find)) continue;
      unused.delete(p);
      out = out.replaceAll(p.find, () => p.replace);
    }
    return out !== source && out.includes(UNIFORM) ? `uniform mat4 ${UNIFORM};\n${out}` : out;
  }
}
