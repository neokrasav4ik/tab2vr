// Some pages draw the world into an HDR buffer and turn it into a picture with their own full-screen shader,
// which can't run in VR. Drawn straight to the headset, such a world is dark and harsh. Here it goes through
// an HDR buffer as on the page, and then through a plain film curve.
import type { Material, Mesh, MeshBasicMaterial, Texture } from 'three';
import { baseCtor, type Scene, type WebGLRenderer, type WebGLRenderTarget } from './three';

const HALF_FLOAT = 1016, FLOAT = 1015, PACKED_FLOAT = 35899, NO_TONE_MAPPING = 0; // packed: R11F_G11F_B10F
const LINEAR = 1006, LINEAR_MIPMAP_LINEAR = 1008;
const MAX_SAMPLES = 2; // a headset-sized HDR buffer is big: 4 samples can run the GPU out of memory

export interface FilmOptions {
  /** The page adapts to light like an eye: its exposure is multiplied by (key / average brightness) ^ power, from min to max. */
  adapt?: { key: number; power: number; min: number; max: number };
  /** MSAA for a page that smooths edges in its own way, which doesn't work in VR. */
  samples?: number;
  /**
   * The page's last full-screen shader only recolours each pixel, so it can finish the headset's picture too, instead of the plain film curve.
   * It is found by `exposureUniform`. `input`: its uniform with the picture; `set`: values of its other uniforms in VR (no vignette).
   */
  finish?: { input: string; set?: Record<string, number> };
}

type Uniforms = Record<string, { value: unknown }>;
/** A full-screen draw of the page. */
export interface PageQuad { object: Scene; camera: Parameters<WebGLRenderer['render']>[1]; exposure: { value: unknown } }

/** Does the page finish the picture of this target itself? */
export function needsFilm(target: WebGLRenderTarget | null, toneMapping: number): target is WebGLRenderTarget {
  const type = target?.texture?.type as number | undefined;
  return toneMapping === NO_TONE_MAPPING && (type === HALF_FLOAT || type === FLOAT || type === PACKED_FLOAT);
}

/** Finds a number the page's own full-screen shader gets, by the name of its uniform. */
export function findUniform(scene: Scene, name: string): { value: unknown } | null {
  let found: { value: unknown } | null = null;
  const look = (o: unknown) => {
    const u = ((o as Mesh).material as unknown as { uniforms?: Record<string, { value: unknown }> } | undefined)?.uniforms?.[name];
    if (u && typeof u.value === 'number') found ??= u;
  };
  scene.traverse?.(look);
  return found;
}

export class Film {
  private readonly buffer: WebGLRenderTarget;
  private readonly scene: Scene;
  private readonly exposure = { value: 1 };
  private readonly finish: FilmOptions['finish'];

  /** Throws if the page has nothing to take the classes from. */
  constructor(private readonly renderer: WebGLRenderer, pageScene: Scene, pageTarget: WebGLRenderTarget, xrTarget: WebGLRenderTarget | null, readonly width: number, readonly height: number, options: FilmOptions = {}) {
    const meshes: Mesh[] = [];
    pageScene.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
    const sample = meshes[0];
    const MeshC = sample && (baseCtor(sample, 3) as (new () => Mesh) | null);
    const SceneC = baseCtor(pageScene, 3) as (new () => Scene) | null;
    if (!MeshC || !SceneC) throw new Error('no mesh on the page to copy the classes from');
    const TargetC = (xrTarget ?? pageTarget).constructor as new (w: number, h: number, o: object) => WebGLRenderTarget;
    const { adapt } = options;
    this.finish = options.finish;
    this.buffer = new TargetC(width, height, { type: HALF_FLOAT, depthBuffer: true, samples: Math.min(options.samples ?? pageTarget.samples ?? 0, MAX_SAMPLES), ...(adapt && { generateMipmaps: true, minFilter: LINEAR_MIPMAP_LINEAR, magFilter: LINEAR }) });

    const mesh = new MeshC(); // comes with an empty geometry and a MeshBasicMaterial
    // One triangle over the whole target.
    mesh.geometry.setFromPoints([[-1, -1], [3, -1], [-1, 3]].map(([x, y]) => ({ x, y, z: 0 })) as never);
    mesh.frustumCulled = false;
    const material = mesh.material as MeshBasicMaterial;
    Object.assign(material, { map: this.buffer.texture as Texture, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
    const { exposure } = this;
    material.onBeforeCompile = (shader) => {
      shader.uniforms['filmExposure'] = exposure;
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = vec4(position.xy, 0.0, 1.0);');
      if (adapt) {
        // The same for both eyes: the average is taken over the whole buffer, at the size where 14 x 10 pixels cover it.
        shader.vertexShader = 'varying float filmAdapt;\nuniform sampler2D map;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          float light = 0.0, lod = log2(${(width / 14).toFixed(1)});
          for (int j = 0; j < 5; j++) for (int i = 0; i < 7; i++)
            light += log2(0.004 + dot(min(textureLod(map, (vec2(i, j) + 0.5) / vec2(7.0, 5.0), lod).rgb, 60.0), vec3(0.2126, 0.7152, 0.0722)));
          filmAdapt = clamp(pow(${adapt.key.toFixed(4)} / exp2(light / 35.0), ${adapt.power.toFixed(4)}), ${adapt.min.toFixed(4)}, ${adapt.max.toFixed(4)});`);
      }
      // Like the page's own shader, it converts to sRGB itself: older versions of three.js don't unless told to.
      shader.fragmentShader = (adapt ? 'varying float filmAdapt;\n' : '') + 'uniform float filmExposure;\n' + shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace(/#include <(colorspace|encodings)_fragment>/, `
          vec3 hdr = max(texelFetch(map, ivec2(gl_FragCoord.xy), 0).rgb, 0.0) * filmExposure${adapt ? ' * filmAdapt' : ''};
          vec3 film = clamp((hdr * (2.51 * hdr + 0.03)) / (hdr * (2.43 * hdr + 0.59) + 0.14), 0.0, 1.0);
          gl_FragColor = vec4(mix(film * 12.92, 1.055 * pow(film, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, film)), 1.0);`);
    };
    // The shader of a material with a map declares uv, though this one doesn't need them.
    mesh.geometry.setAttribute('uv', mesh.geometry.attributes['position']!);
    this.scene = new SceneC();
    this.scene.add(mesh);
  }

  /** `drawWorld` draws into the current target; the finished picture goes to `xrTarget`. */
  draw(render: WebGLRenderer['render'], camera: Parameters<WebGLRenderer['render']>[1], xrTarget: WebGLRenderTarget | null, exposure: number, drawWorld: () => void, page: PageQuad | null = null): void {
    const r = this.renderer;
    r.setRenderTarget(this.buffer);
    if (!r.autoClear) r.clear();
    drawWorld();
    r.setRenderTarget(xrTarget);
    this.exposure.value = exposure;
    const { enabled } = r.xr;
    const { clippingPlanes } = r;
    r.xr.enabled = false; // one picture for both eyes, side by side
    r.clippingPlanes = [];
    try {
      if (!page || !this.finish || !this.drawPage(render, page, this.finish)) render.call(r, this.scene, camera);
    } finally {
      r.xr.enabled = enabled;
      r.clippingPlanes = clippingPlanes;
    }
  }

  /** The page's own final shader over our picture. It finds its uniforms as it left them. */
  private drawPage(render: WebGLRenderer['render'], page: PageQuad, { input, set }: NonNullable<FilmOptions['finish']>): boolean {
    type Finish = Material & { uniforms: Uniforms; uniformsNeedUpdate: boolean };
    const found: Finish[] = [];
    page.object.traverse((o) => { const f = (o as Mesh).material as Finish | undefined; if (f?.uniforms?.[input]) found.push(f); });
    const m = found[0];
    if (!m) return false;
    const values: Record<string, unknown> = { ...set, [input]: this.buffer.texture };
    const names = Object.keys(values).filter((n) => m.uniforms[n]);
    const before = names.map((n) => m.uniforms[n]!.value);
    const { depthTest, depthWrite } = m;
    const { exposure } = page, own = exposure.value;
    for (const n of names) m.uniforms[n]!.value = values[n];
    exposure.value = this.exposure.value;
    Object.assign(m, { depthTest: false, depthWrite: false, uniformsNeedUpdate: true });
    try { render.call(this.renderer, page.object, page.camera); } finally {
      names.forEach((n, i) => { m.uniforms[n]!.value = before[i]; });
      exposure.value = own;
      Object.assign(m, { depthTest, depthWrite, uniformsNeedUpdate: true });
    }
    return true;
  }

  dispose(): void { this.buffer.dispose(); }
}
