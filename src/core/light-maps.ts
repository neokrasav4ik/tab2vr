// WebGPU pages whose whole pipeline runs once for each eye: for three.js every eye is a new frame, and it draws the map of a light's shadows
// anew for each. What a lamp sees does not depend on the eye, so the map of the first eye serves both, as it does with WebGL.
import type { PageTexture } from './eye-memory';
import type { DirectionalLight, LightShadow, Object3D } from 'three';

const LOOK = 60; // frames: so often it is looked for new lights

type Map = { texture?: PageTexture; depthTexture?: PageTexture | null } | null;
const picturesOf = (s: LightShadow): PageTexture[] => { const m = s.map as unknown as Map; return [m?.texture, m?.depthTexture].filter((t): t is PageTexture => !!t); };

export class LightMaps {
  private lights: DirectionalLight[] = [];
  private of: Object3D | null = null;
  private left = 0;

  /**
   * Before an eye is drawn. Until the returned function is called, the maps that were drawn for the first eye stay as they are. `drawn` tells
   * which these are: a light that the first eye had no map of gets one for the second. `maps`: what both eyes read alike, also where the page
   * itself says when a map is drawn anew: that happens once, for whichever eye comes first.
   */
  keep(world: Object3D | null, eye: number, drawn: (t: PageTexture) => boolean): { maps: PageTexture[]; back: () => void } {
    if (!eye) this.find(world);
    const maps: PageTexture[] = [], kept: LightShadow[] = [];
    for (const { castShadow, shadow } of this.lights) {
      if (!castShadow || !shadow) continue;
      const own = picturesOf(shadow);
      if (shadow.autoUpdate) {
        if (!eye || shadow.needsUpdate || !own.some(drawn)) continue;
        shadow.autoUpdate = false;
        kept.push(shadow);
      }
      maps.push(...own);
    }
    return { maps, back: () => { for (const s of kept) s.autoUpdate = true; } };
  }

  private find(world: Object3D | null): void {
    if (world === this.of && this.left-- > 0) return;
    this.of = world;
    this.left = LOOK;
    this.lights = [];
    world?.traverse((o) => { if ((o as DirectionalLight).isLight && (o as DirectionalLight).shadow) this.lights.push(o as DirectionalLight); });
  }
}
