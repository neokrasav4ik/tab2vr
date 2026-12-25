// Lighter (or brighter) graphics for VR. The page's own values come back when VR ends.
import type { Settings } from './settings';
import type { Light, Material, Mesh, Scene, WebGLRenderer } from './three';
import { asGpu } from './webgpu';

type ShadowType = WebGLRenderer['shadowMap']['type'];
const PCF = 1; // PCFShadowMap; larger numbers are the softer, slower kinds

export class Graphics {
  private original: { enabled: boolean; type: ShadowType } | null = null;
  private readonly sizes = new Map<Light, number>();
  private readonly scenes = new Set<Scene>();
  /** Whether the materials have been built with shadows, as far as is known. */
  private built = true;
  /** The lights whose shadow maps are still read although the page has switched its shadows off. */
  private casters: Light[] | null = null;
  private readonly disposed = new WeakSet<object>();

  /** WebGPURenderer rebuilds materials and shadow maps itself, and keeps the update flags on the lights. */
  private readonly gpu: boolean;

  constructor(private readonly renderer: WebGLRenderer) { this.gpu = !!asGpu(renderer); }

  /** Call when VR starts, when the main scene changes, and when a shadow setting changes. */
  apply(scene: Scene, s: Settings): void {
    const map = this.renderer.shadowMap;
    this.original ??= { enabled: map.enabled, type: map.type };
    this.scenes.add(scene);
    const { enabled, type } = this.original;
    this.set(enabled && s.shadows, s.softShadows ? type : (Math.min(type, PCF) as ShadowType));
    scene.traverse((o) => {
      const light = o as Light;
      if (!light.isLight || !light.castShadow || !light.shadow) return;
      if (!this.sizes.has(light)) this.sizes.set(light, light.shadow.mapSize.x);
      this.resize(light, s.shadowSize || this.sizes.get(light)!);
    });
    map.needsUpdate = true;
    this.follow();
  }

  restore(): void {
    if (!this.original) return;
    this.set(this.original.enabled, this.original.type);
    for (const [light, size] of this.sizes) this.resize(light, size);
    this.renderer.shadowMap.needsUpdate = true;
    this.original = null;
    this.sizes.clear();
    this.scenes.clear();
  }

  /** Runs a draw of the main scene with the per-frame settings. */
  draw(frame: number, s: Settings, render: () => void): void {
    const r = this.renderer;
    const { toneMappingExposure, shadowMap } = r;
    const { autoUpdate } = shadowMap;
    this.follow();
    r.toneMappingExposure = toneMappingExposure * s.exposure;
    const lights = this.gpu && s.shadowEvery > 1 ? [...this.sizes.keys()].map((l) => l.shadow!).filter((sh) => sh.autoUpdate) : [];
    for (const shadow of lights) {
      shadow.autoUpdate = false;
      if (frame < 3 || frame % s.shadowEvery === 0) shadow.needsUpdate = true;
    }
    // A page that updates its shadows by hand already does it as rarely as it can.
    if (!this.gpu && autoUpdate && s.shadowEvery > 1) {
      shadowMap.autoUpdate = false;
      if (frame < 3 || frame % s.shadowEvery === 0) shadowMap.needsUpdate = true;
    }
    try { render(); } finally {
      r.toneMappingExposure = toneMappingExposure;
      if (!this.gpu) shadowMap.autoUpdate = autoUpdate;
      for (const shadow of lights) shadow.autoUpdate = true;
    }
  }

  /**
   * A page may switch its shadows off (or back on) while it runs, mostly because it finds itself slow, and drop the shadow map.
   * three.js keeps the old shaders until the materials are told, and WebGL skips everything they draw: a shadow is looked up in no map.
   * While the maps are there the old shaders draw as they do on the flat screen, and stay: new ones for a whole world hold up its first frame in VR, by a minute or more.
   */
  private follow(): void {
    const { enabled } = this.renderer.shadowMap;
    if (enabled) this.casters = null;
    if (this.gpu || enabled === this.built) return;
    if (!enabled && this.mapsStay()) return;
    this.casters = null;
    this.built = enabled;
    this.rebuild(false);
  }

  private mapsStay(): boolean {
    if (!this.casters) {
      this.casters = [];
      for (const scene of this.scenes) scene.traverse((o) => {
        const light = o as Light, map = light.isLight && light.castShadow ? light.shadow?.map : null;
        if (light.isLight && light.castShadow && light.shadow) this.casters!.push(light);
        map?.addEventListener?.('dispose', () => { this.disposed.add(map); });
      });
    }
    return this.casters.every(({ shadow }) => !!shadow?.map && !this.disposed.has(shadow.map));
  }

  private set(enabled: boolean, type: ShadowType): void {
    const map = this.renderer.shadowMap;
    if (map.enabled === enabled && map.type === type) return;
    const typeChanged = map.type !== type;
    map.enabled = enabled;
    map.type = type;
    if (this.gpu) return;
    this.built = enabled;
    this.rebuild(typeChanged);
  }

  private rebuild(typeChanged: boolean): void {
    for (const scene of this.scenes) {
      scene.traverse((o) => {
        const { material } = o as Mesh;
        for (const m of (Array.isArray(material) ? material : [material]) as Array<Material | undefined>) if (m) m.needsUpdate = true;
        if (typeChanged && (o as Light).isLight) dropMap(o as Light); // each kind keeps its data in its own format
      });
    }
  }

  private resize(light: Light, size: number): void {
    const { mapSize } = light.shadow!;
    if (mapSize.x === size) return;
    mapSize.set(size, size * (mapSize.y / mapSize.x));
    if (!this.gpu) dropMap(light);
  }
}

function dropMap(light: Light): void {
  const shadow = light.shadow as unknown as Record<'map' | 'mapPass', { dispose(): void } | null> | undefined;
  if (!shadow) return;
  for (const k of ['map', 'mapPass'] as const) if (shadow[k]) { shadow[k].dispose(); shadow[k] = null; }
}
