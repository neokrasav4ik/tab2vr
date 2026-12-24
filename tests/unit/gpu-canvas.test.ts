import { expect, test } from 'vitest';
import { readsPixels } from '../../src/core/gpu-canvas';

test('a shader that reads pixels by their number', () => {
  const place = '@builtin( position ) fragCoord : vec4<f32>';
  expect(readsPixels(`fn main( ${place} ) { textureLoad( a, vec2i( fragCoord.xy ), 0 ); }`)).toBe(true);
  expect(readsPixels(`fn main( ${place} ) { textureSample( a, b, uv ); }`)).toBe(false);
  expect(readsPixels('fn main( @location( 0 ) uv : vec2<f32> ) { textureLoad( a, vec2i( uv ), 0 ); }')).toBe(false);
});
