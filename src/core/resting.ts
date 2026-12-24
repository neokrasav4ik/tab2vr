// A page that draws nothing for a while either rests (a pause where nothing moves: many save the graphics card then) or loads. While it
// rests its last picture is as good as new. While it loads, its scene may already hold the next level, whose shaders are not ready.
// The difference is in the scene: at rest there is nothing in it that has not been drawn already.
import type { Material, Mesh, Object3D } from './three';

export class Resting {
  /** what was in the scene, and whether it was shown */
  private readonly known = new Map<Object3D, boolean>();
  private readonly worn = new Set<Material>();
  private changed = false;

  /** All of this has just been drawn. */
  note(scene: Object3D): void {
    this.forget();
    scene.traverse((o) => { this.known.set(o, o.visible); for (const m of materialsOf(o)) this.worn.add(m); });
  }

  forget(): void { this.known.clear(); this.worn.clear(); this.changed = false; }

  /** Is it all as it was? Once it is not, it stays so until the next `note`. */
  same(scene: Object3D): boolean {
    if (this.changed || !this.known.size) return false;
    let n = 0;
    const look = (o: Object3D, byDistance: boolean): boolean => {
      n++;
      const shown = this.known.get(o);
      // What is shown by its distance comes and goes with the player's head.
      if (shown === undefined || (o.visible && !shown && !byDistance)) return false;
      return materialsOf(o).every((m) => this.worn.has(m)) && o.children.every((c) => look(c, !!(o as { isLOD?: boolean }).isLOD));
    };
    this.changed = !look(scene, false) || n !== this.known.size;
    return !this.changed;
  }
}

function materialsOf(o: Object3D): Material[] {
  const { material } = o as Partial<Mesh>;
  return material ? [material].flat() as Material[] : [];
}
