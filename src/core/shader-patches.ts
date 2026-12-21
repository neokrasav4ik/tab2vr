// Small changes in the page's own shaders while in VR, for effects made for one flat picture. They come from the site's profile.
import type { Matrix4, ShaderMaterial } from 'three';
import type { Material, Mesh, Scene } from './three';

/** `find` must be in the shader word for word. `replace` may use `pageViewProjection`: world → the picture of the page's camera (with `eyeFrames`: world → the eye), and `pageProjection`: the projection of the eye. */
export interface ShaderPatch {
  find: string;
  replace: string;
  /** The shader belongs to a part of the page that loads later: not finding it is no news. */
  later?: boolean;
}

const VIEW = 'pageViewProjection', PROJECTION = 'pageProjection';
interface Original { vertexShader: string; fragmentShader: string }

export class ShaderPatches {
  private readonly originals = new Map<ShaderMaterial, Original>();
  private readonly used = new Set<ShaderPatch>();
  private readonly checked = new WeakSet<Material>();

  constructor(private readonly patches: readonly ShaderPatch[], private readonly view: Matrix4, private readonly projection: Matrix4 = view) {}

  /**
   * Returns the patches that found nothing to change: the site must have been updated.
   * Call it again from time to time: pages add things as they go, and only new materials are looked at.
   */
  apply(scene: Scene): ShaderPatch[] {
    const unused = new Set(this.patches.filter((p) => !p.later && !this.used.has(p)));
    scene.traverse((o) => {
      const { material } = o as Mesh;
      for (const m of (Array.isArray(material) ? material : [material]) as Array<Material | undefined>) {
        const s = m as ShaderMaterial | undefined;
        if (!s?.isShaderMaterial || this.checked.has(s)) continue;
        this.checked.add(s);
        const original = { vertexShader: s.vertexShader, fragmentShader: s.fragmentShader };
        const patched = { vertexShader: this.patch(original.vertexShader, unused), fragmentShader: this.patch(original.fragmentShader, unused) };
        if (patched.vertexShader === original.vertexShader && patched.fragmentShader === original.fragmentShader) continue;
        this.originals.set(s, original);
        s.uniforms[VIEW] = { value: this.view };
        s.uniforms[PROJECTION] = { value: this.projection };
        Object.assign(s, patched, { needsUpdate: true });
      }
    });
    return [...unused];
  }

  restore(): void {
    for (const [m, original] of this.originals) {
      Object.assign(m, original, { needsUpdate: true });
      delete m.uniforms[VIEW];
      delete m.uniforms[PROJECTION];
    }
    this.originals.clear();
  }

  private patch(source: string, unused: Set<ShaderPatch>): string {
    let out = source;
    for (const p of this.patches) {
      if (!out.includes(p.find)) continue;
      unused.delete(p);
      this.used.add(p);
      out = out.replaceAll(p.find, () => p.replace);
    }
    if (out === source) return out;
    return [VIEW, PROJECTION].filter((n) => out.includes(n)).map((n) => `uniform mat4 ${n};\n`).join('') + out;
  }
}
