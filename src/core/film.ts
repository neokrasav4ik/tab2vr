// Some pages draw the world into an HDR buffer and turn it into a picture with their own full-screen shader,
// which can't run in VR. Drawn straight to the headset, such a world is dark and harsh. Here it goes through
// an HDR buffer as on the page, and then through a plain film curve.
import type { Mesh, MeshBasicMaterial, Texture } from 'three';
import { baseCtor, type Scene, type WebGLRenderer, type WebGLRenderTarget } from './three';

const HALF_FLOAT = 1016, FLOAT = 1015, NO_TONE_MAPPING = 0;
const MAX_SAMPLES = 2; // a headset-sized HDR buffer is big: 4 samples can run the GPU out of memory

/** Does the page finish the picture of this target itself? */
export function needsFilm(target: WebGLRenderTarget | null, toneMapping: number): target is WebGLRenderTarget {
  const type = target?.texture?.type as number | undefined;
  return toneMapping === NO_TONE_MAPPING && (type === HALF_FLOAT || type === FLOAT);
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

  /** Throws if the page has nothing to take the classes from. */
  constructor(private readonly renderer: WebGLRenderer, pageScene: Scene, pageTarget: WebGLRenderTarget, xrTarget: WebGLRenderTarget | null, readonly width: number, readonly height: number) {
    const meshes: Mesh[] = [];
    pageScene.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
    const sample = meshes[0];
    const MeshC = sample && (baseCtor(sample, 3) as (new () => Mesh) | null);
    const SceneC = baseCtor(pageScene, 3) as (new () => Scene) | null;
    if (!MeshC || !SceneC) throw new Error('no mesh on the page to copy the classes from');
    const TargetC = (xrTarget ?? pageTarget).constructor as new (w: number, h: number, o: object) => WebGLRenderTarget;
    this.buffer = new TargetC(width, height, { type: HALF_FLOAT, depthBuffer: true, samples: Math.min(pageTarget.samples ?? 0, MAX_SAMPLES) });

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
      // Like the page's own shader, it converts to sRGB itself: older versions of three.js don't unless told to.
      shader.fragmentShader = 'uniform float filmExposure;\n' + shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace(/#include <(colorspace|encodings)_fragment>/, `
          vec3 hdr = max(texelFetch(map, ivec2(gl_FragCoord.xy), 0).rgb, 0.0) * filmExposure;
          vec3 film = clamp((hdr * (2.51 * hdr + 0.03)) / (hdr * (2.43 * hdr + 0.59) + 0.14), 0.0, 1.0);
          gl_FragColor = vec4(mix(film * 12.92, 1.055 * pow(film, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, film)), 1.0);`);
    };
    // The shader of a material with a map declares uv, though this one doesn't need them.
    mesh.geometry.setAttribute('uv', mesh.geometry.attributes['position']!);
    this.scene = new SceneC();
    this.scene.add(mesh);
  }

  /** `drawWorld` draws into the current target; the finished picture goes to `xrTarget`. */
  draw(render: WebGLRenderer['render'], camera: Parameters<WebGLRenderer['render']>[1], xrTarget: WebGLRenderTarget | null, exposure: number, drawWorld: () => void): void {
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
    try { render.call(r, this.scene, camera); } finally {
      r.xr.enabled = enabled;
      r.clippingPlanes = clippingPlanes;
    }
  }

  dispose(): void { this.buffer.dispose(); }
}
