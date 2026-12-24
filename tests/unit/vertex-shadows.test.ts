import { expect, test } from 'vitest';
import { keepVertexShadows, plainShadowReads } from '../../src/core/vertex-shadows';

test('a shadow map is read without naming its first level', () => {
  const head = 'uniform sampler2DShadow shade,last;uniform sampler2D map;\n';
  expect(plainShadowReads(`${head}float a=textureLod(shade,s,0.);`)).toBe(`${head}float a=texture(shade,s);`);
  expect(plainShadowReads(`${head}v+=textureLod( last , q+vec3(r*vec2(1./384.,1.)*sqrt((float(i)+.5)*.125),0.), 0.0 );`)).toBe(`${head}v+=texture( last , q+vec3(r*vec2(1./384.,1.)*sqrt((float(i)+.5)*.125),0.));`);
  expect(plainShadowReads(`${head}textureLod(shade,vec3(textureLod(last,p,0.)),0.)`)).toBe(`${head}texture(shade,vec3(texture(last,p)))`);
  const f = 'float at(sampler2DShadow s,vec3 p){return textureLod(s,p,0.);}';
  expect(plainShadowReads(f)).toBe('float at(sampler2DShadow s,vec3 p){return texture(s,p);}');
});

test('everything else stays as the page has written it', () => {
  for (const s of ['uniform sampler2D map;vec4 a=textureLod(map,uv,0.);', 'uniform sampler2DShadow shade;uniform sampler2D map;vec4 a=textureLod(map,uv,0.);float b=textureLod(shade,p,2.)+textureLod(shade,p,level);', 'uniform sampler2DShadow shade;float a=texture(shade,p);', 'uniform sampler2DShadow shade;float a=textureLod(shade,p'])
    expect(plainShadowReads(s)).toBe(s);
});

test('only vertex shaders are changed', () => {
  const given: string[] = [], gl = { texStorage2D() {}, SHADER_TYPE: 1, VERTEX_SHADER: 2, getShaderParameter: (shader: { type: number }) => shader.type, shaderSource: (_: unknown, text: string) => { given.push(text); } } as unknown as WebGL2RenderingContext;
  keepVertexShadows(gl);
  keepVertexShadows(gl);
  const source = 'uniform sampler2DShadow s;float a=textureLod(s,p,0.);';
  gl.shaderSource({ type: 2 } as never, source);
  gl.shaderSource({ type: 3 } as never, source);
  expect(given).toEqual(['uniform sampler2DShadow s;float a=texture(s,p);', source]);
});
