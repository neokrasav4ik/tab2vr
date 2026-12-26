import { describe, expect, it } from 'vitest';
import { aboutMiddle, MIDDLE } from '../../src/core/eye-middle';

const step = (body: string, more = '') => `uniform sampler2D map; varying vec2 vUv;\n${more}\nvoid main() { ${body} }`;
const declared = (s: string) => s.replace('varying vec2 vUv;', `varying vec2 vUv; uniform highp vec2 ${MIDDLE};`);

describe('steps that count from the middle of the picture', () => {
  it('dark corners are about where the eye looks, the picture stays where it is', () => {
    const s = step('vec4 c = texture2D(map, vUv); vec2 r = vUv - 0.5; gl_FragColor = c * (1.0 - dot(r, r));');
    expect(aboutMiddle(s)).toBe(declared(s).replace('vUv - 0.5', `vUv-${MIDDLE} - 0.5`));
    const t = step('vec2 uv = ( vUv - vec2( 0.5 ) ) * vec2( offset ); gl_FragColor = texture2D( map, vUv ) * dot( uv, uv );');
    expect(aboutMiddle(t)).toContain(`vUv-${MIDDLE} - vec2( 0.5 )`);
    const d = step('gl_FragColor = texture2D(map, vUv) * smoothstep(0.8, 0.2, distance(vUv, vec2(0.5)));');
    expect(aboutMiddle(d)).toContain(`distance(vUv-${MIDDLE}, vec2(0.5))`);
    const o = step('gl_FragColor = texture2D(map, vUv) * (1. - abs2(.5 - vUv.x));');
    expect(aboutMiddle(o)).toContain(`.5 +${MIDDLE}.x- vUv.x`);
  });
  it('a page whose first place is there only for some of its pictures still has the middle declared', () => {
    const s = aboutMiddle('#define A 1\n#ifdef USE_MAP\nvarying vec2 vMapUv;\n#endif\n' + step('vec2 r = vUv - 0.5; gl_FragColor = texture2D(map, vUv) * (1.0 - dot(r, r));'));
    expect(s).toContain(`#endif\n uniform highp vec2 ${MIDDLE};uniform sampler2D map;`);
    expect(s).toContain(`vUv-${MIDDLE} - 0.5`);
  });
  it('which way a pixel looks, in a function of its own', () => {
    const s = step('vec2 uv = vUv; vec3 d = normalize(ray(uv)); gl_FragColor = texture2D(map, uv) + pow(max(0., dot(d, sun)), 60.);', 'vec3 ray(vec2 p) { return vec3((p*2.-1.)*size, -1.); }');
    expect(aboutMiddle(s)).toContain(`(p*2.-2.0*${MIDDLE}-1.)*size`);
  });
  it('a function that is also asked about other places stays', () => {
    const s = step('gl_FragColor = texture2D(map, vUv) + ray(vUv) + ray(vUv * 3.);', 'float ray(vec2 p) { return length(p - .5); }');
    expect(aboutMiddle(s)).toBe(s);
  });
  it('what becomes a place in the picture again stays, and so does what goes through a matrix or looks for the edges', () => {
    for (const s of [
      step('vec2 r = vUv - .5; r *= 1.02; vec2 q = r + .5; gl_FragColor = texture2D(map, vUv) + texture2D(map, q);'),
      step('gl_FragColor = texture2D(map, (vUv - .5) * zoom + .5) + texture2D(map, vUv);'),
      step('vec4 p = back * vec4(vUv * 2. - 1., 0., 1.); gl_FragColor = texture2D(map, vUv) * p.x;'),
      step('vec2 n = vUv * 2.0 - 1.0; vec4 p = back * vec4(n, 0., 1.); gl_FragColor = texture2D(map, vUv) * p.x;'),
      step('vec2 e = abs(vUv - .5); gl_FragColor = texture2D(map, vUv) * step(max(e.x, e.y), .5);'),
      step('vec3 p = vec3((vUv * 2. - 1.) * size, -1.); vec2 q = p.xy / size * .5 + .5; gl_FragColor = texture2D(map, vUv) + texture2D(map, q);'),
    ]) expect(aboutMiddle(s)).toBe(s);
  });
  it('functions that three.js adds and nothing calls do not count, those that are called do', () => {
    const more = 'vec3 ray(vec2 p) { return vec3((p*2.-1.)*size, -1.); }\nvec3 packNormalToRGB( const in vec3 normal ) {\n\treturn normalize( normal ) * 0.5 + 0.5;\n}';
    expect(aboutMiddle(step('gl_FragColor = texture2D(map, vUv) + dot(ray(vUv), sun);', more))).toContain(`(p*2.-2.0*${MIDDLE}-1.)*size`);
    const s = step('gl_FragColor = texture2D(map, vUv) + texture2D(map, packNormalToRGB(ray(vUv)).xy);', more);
    expect(aboutMiddle(s)).toBe(s);
  });
  it('a step on a smaller picture works its place out of the pixel, and asks about neighbours', () => {
    const more = `uniform vec2 texel;
      vec3 ray(vec2 uv) { return vec3((uv*2.-1.)*size, -1.); }
      vec3 at(vec2 uv) { return ray(uv) * texture2D(map, uv).x; }
      vec3 slope(vec2 uv, vec3 p) { return at(uv + vec2(texel.x, 0.)) - p; }`;
    const s = `uniform sampler2D map;\n${more}\nvoid main() { vec2 uv = (floor(gl_FragCoord.xy)*2.+.5)*texel; gl_FragColor = vec4(slope(uv, at(uv)), 1.); }`;
    expect(aboutMiddle(s)).toBe(s.replace('texel;', `texel; uniform highp vec2 ${MIDDLE};`).replace('uv*2.', `uv*2.-2.0*${MIDDLE}`));
    for (const other of ['gl_FragCoord.xy / 256.', 'gl_FragCoord.xy * texel * zoom + move']) {
      const t = s.replace('(floor(gl_FragCoord.xy)*2.+.5)*texel', other);
      expect(aboutMiddle(t)).toBe(t);
    }
    const centred = s.replace('at(uv + vec2(texel.x, 0.))', 'at(uv - .5)');
    expect(aboutMiddle(centred)).toBe(centred);
  });
  it('shaders without a place of the picture, and numbers that only look like the middle', () => {
    for (const s of ['void main() { gl_FragColor = vec4(1.); }', step('vec3 n = texture2D(map, vUv).xyz * 2. - 1.; gl_FragColor = vec4(n, 1.);'), step('gl_FragColor = texture2D(map, vUv) * (3. / vUv.x - .5);'), step('// vUv - .5\n gl_FragColor = texture2D(map, vUv);')]) expect(aboutMiddle(s)).toBe(s);
  });
});
