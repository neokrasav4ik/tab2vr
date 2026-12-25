import { expect, test } from 'vitest';
import { clearGlow, keepGlowClear } from '../../src/core/clear-glow';
import { LuminosityHighPassShader } from 'three/examples/jsm/shaders/LuminosityHighPassShader.js';

const HEAD = '#version 300 es\n', CLEAR = ' if (any(isnan(texel))) texel = vec4(0.0); texel = clamp(texel, 0.0, 65504.0);';
const LIBRARY = 'void main(){vec4 texel=texture2D(inputBuffer,vUv);float l=luminance(texel.rgb);float mask=1.0;\n#ifdef THRESHOLD\nmask=smoothstep(threshold,threshold+smoothing,l);\n#endif\ngl_FragColor=texel*mask;}';

test("a glow does not take in a point that is not a number: three.js's own, now and before, and the library's", () => {
  expect(clearGlow(HEAD + LIBRARY)).toBe(HEAD + LIBRARY.replace('vUv);', `vUv);${CLEAR}`));
  const newest = HEAD + LuminosityHighPassShader.fragmentShader, now = newest.replace(/clamp\( (texture2D\( tDiffuse, vUv \)), 0\.0, 65504\.0 \);.*/, '$1;');
  expect(now).not.toBe(newest);
  expect(clearGlow(newest)).toBe(newest);
  expect(clearGlow(now)).toContain(`vUv );${CLEAR}`);
  expect(clearGlow(now).replace(CLEAR, '')).toBe(now);
  const old = `${HEAD}vec4 texel = texture2D( tDiffuse, vUv );\nvec3 luma = vec3( 0.299, 0.587, 0.114 );\nfloat v = dot( texel.xyz, luma );\nfloat alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );`;
  expect(clearGlow(old)).toContain(`vUv );${CLEAR}`);
});

test('everything else stays as the page has written it', () => {
  for (const s of [LIBRARY, `${HEAD}vec4 texel=texture2D(map,vUv);float l=luminance(texel.rgb);`, `${HEAD}vec4 texel=texture2D(map,vUv);gl_FragColor=texel*smoothstep(threshold,1.,vUv.x);`]) expect(clearGlow(s)).toBe(s);
});

test('a context is listened to once', () => {
  const given: string[] = [], gl = { texStorage2D() {}, shaderSource: (_: unknown, text: string) => { given.push(text); } } as unknown as WebGL2RenderingContext;
  keepGlowClear(gl);
  keepGlowClear(gl);
  gl.shaderSource({} as never, HEAD + LIBRARY);
  expect(given).toEqual([clearGlow(HEAD + LIBRARY)]);
});
