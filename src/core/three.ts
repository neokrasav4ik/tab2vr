// Helpers for working with the page's own copy of three.js.
// three.js is never imported at runtime: classes are taken from objects the page has already created.
import type { Light as BaseLight, LightShadow, Material, Mesh, Object3D, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three';

export type { Material, Mesh, Object3D, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer, WebGLRenderTarget };

/** Lights that cast shadows also have `shadow`. */
export type Light = BaseLight & { shadow?: LightShadow };

type Ctor<T> = new () => T;

/**
 * Base class from a prototype chain, addressed by its distance from Object.prototype.
 * Lets us skip the page's subclasses, whose constructors may need arguments or have side effects.
 */
export function baseCtor(obj: object, depth: number): Function | null {
  const chain: object[] = [];
  for (let p: object | null = Object.getPrototypeOf(obj); p && p !== Object.prototype; p = Object.getPrototypeOf(p)) chain.push(p);
  return chain[chain.length - depth]?.constructor ?? null;
}

/** A plain PerspectiveCamera with the same parameters, without the original's children. */
export function cloneCamera(cam: PerspectiveCamera): PerspectiveCamera {
  // PerspectiveCamera → Camera → Object3D → EventDispatcher → Object
  for (const C of [baseCtor(cam, 4), cam.constructor] as Array<Ctor<PerspectiveCamera> | null>) {
    try {
      const c = C && new C();
      if (c && c.isPerspectiveCamera) return c.copy(cam, false);
    } catch { /* try the next one */ }
  }
  throw new Error('cannot clone the page camera');
}

export function threeRevision(win: Window): string {
  return String((win as unknown as { __THREE__?: string }).__THREE__ ?? '?');
}

/** three.js has to forget what it believed to be set. Its own `resetState` also turns the depth buffer the usual way round, for good, and drops the page's clear color. */
export function forgetState(r: WebGLRenderer): void {
  const depth = r.state?.buffers?.depth as unknown as { getReversed?: () => boolean; setReversed?: (on: boolean) => void; setClear: (depth: number) => void } | undefined;
  const reversed = !!depth?.getReversed?.();
  r.resetState();
  if (reversed) depth!.setReversed!(true);
  depth?.setClear(1); // or it doesn't know the value to turn when the page turns its depth round for a draw: nothing would be nearer than what is cleared
  r.setClearAlpha(r.getClearAlpha()); // sets the color too
}
