// Glass that nothing can be seen through: without `transmission` it looks the same, and three.js doesn't draw the scene once more for it.
import type { MeshPhysicalMaterial } from 'three';
import type { Mesh, Scene } from './three';

export class SolidGlass {
  private readonly originals = new Map<MeshPhysicalMaterial, number>();

  constructor(private readonly names: readonly string[]) {}

  /** Call it again from time to time: pages add things as they go. */
  apply(scene: Scene): void {
    scene.traverse((o) => {
      const { material } = o as Mesh;
      for (const m of (Array.isArray(material) ? material : [material]) as Array<MeshPhysicalMaterial | undefined>) {
        if (!m || !(m.transmission > 0) || !this.names.includes(m.name)) continue;
        this.originals.set(m, m.transmission);
        m.transmission = 0;
      }
    });
  }

  restore(): void {
    for (const [m, transmission] of this.originals) m.transmission = transmission;
    this.originals.clear();
  }
}
