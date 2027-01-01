// Some pages change the pieces that three.js puts its shaders together from, mostly those of the fog: every material of theirs then gets the haze of
// their world, and writes its colours in a way that only the page's next step can read. Our screens are made from the same pieces, but go straight to
// the eye, where that is much too dark. They have no fog and no dithering and keep their brightness, so these pieces are of no use to them.
import type { Material } from 'three';

interface Shader { vertexShader: string; fragmentShader: string }

const USELESS = /#include <(?:fog_pars_vertex|fog_vertex|fog_pars_fragment|fog_fragment|dithering_pars_fragment|dithering_fragment|tonemapping_fragment)>/g;

/** Leaves out of a shader what a page may have put its own work into, before three.js puts the pieces in. */
export function withoutPageWork(shader: Shader): void {
  shader.vertexShader = shader.vertexShader.replace(USELESS, '');
  shader.fragmentShader = shader.fragmentShader.replace(USELESS, '');
}

/** For a material of ours, which has neither fog nor tone mapping. Only for WebGL: pages with WebGPU have no such pieces. */
export function ownShader(material: Material): void { material.onBeforeCompile = withoutPageWork; }

interface Built { mrtNode?: object | null; setup(builder: unknown): unknown }

/** What `ownNodes` puts on a material: three.js takes it over to the one it builds the shader from. */
export function setupAlone(this: Built, builder: unknown): unknown {
  Object.defineProperty(this, 'mrtNode', { configurable: true, enumerable: true, get: () => null, set: () => {} });
  return (Object.getPrototypeOf(this) as Built).setup.call(this, builder);
}

/**
 * The same with WebGPU. A page may teach all its materials, and so ours, to draw more than colours (where a surface looks to, how it
 * shines), for the effects it adds later. The headset's picture takes colours only: until r187 three.js then makes a shader that gives
 * nothing, and the graphics card refuses the whole frame. With this our material has no more than its colours, whatever the page teaches.
 * three.js also keeps its shaders apart from the page's for that, so none that was made for such a pass comes to ours.
 */
export function ownNodes(material: Material): void { (material as unknown as { setup: unknown }).setup = setupAlone; }
