import { describe, expect, it } from 'vitest';
import { centred, LensMiddle, shiftOfLens } from '../../src/core/lens-middle';

const lens = (x: number, y: number) => [1, 0, 0, 0, 0, 1, 0, 0, x, y, -1, -1, 0, 0, -0.1, 0];
const shift = { x: -124, y: 96, width: 1000, height: 1080 };
const shader = (body: string, extra = '') => `
@group( 0 ) @binding( 0 ) var picture : texture_2d<f32>;
@group( 0 ) @binding( 1 ) var smp : sampler;
@group( 0 ) @binding( 2 ) var deep : texture_depth_2d;
@group( 0 ) @binding( 3 ) var sky : texture_cube<f32>;
${extra}
@fragment
fn main( @location( 0 ) v : vec2<f32>, @builtin( position ) fragCoord : vec4<f32> ) -> @location( 0 ) vec4<f32> {
  ${body}
}`;

describe('the middle of an eye is where it looks straight ahead', () => {
  it('is the same as the middle of the picture with an even lens', () => { expect(shiftOfLens(lens(0, 0), 1000, 1080)).toBeNull(); });
  it('is to the side with the lens of a headset, by whole steps of pixels', () => {
    expect(shiftOfLens(lens(-0.2424, -0.193), 1000, 1080)).toEqual({ x: -120, y: 104, width: 1000, height: 1080 });
  });
  const drop = 'if ( length( uv - 0.5 ) < 0.03 ) { return vec4<f32>( 0.0, 1.0, 1.0, 1.0 ); }';
  it('counts the pixels from there, and reads the pictures of the world where they are', () => {
    const code = centred(shader(`let uv = fragCoord.xy / 1000.0; ${drop} return textureSampleLevel( picture, smp, uv + f( 1, 2 ), 0.0 );`), shift)!;
    expect(code).toContain('@builtin( position ) tab2vrAt : vec4<f32>');
    expect(code).toContain('let fragCoord = tab2vrAt + vec4<f32>(-124.0, 96.0, 0.0, 0.0);');
    expect(code).toContain('( uv + f( 1, 2 )) - tab2vrShare(textureDimensions(picture, 0))');
  });
  it('finds a picture that is read to find where to read another one', () => {
    const code = centred(shader(`let uv = fragCoord.xy / 1000.0; ${drop} return textureSampleLevel( picture, smp, textureSampleLevel( picture, smp, uv, 0.0 ).xy, 0.0 );`), shift)!;
    expect(code.match(/ - tab2vrShare/g)).toHaveLength(2);
  });
  it('leaves the sky and other pictures that are not flat alone', () => {
    const code = centred(shader(`let uv = fragCoord.xy / 1000.0; ${drop} return textureSample( picture, smp, uv ) + textureSample( sky, smp, vec3<f32>( uv, 1.0 ) );`), shift);
    expect(code).toContain('textureSample( sky, smp, vec3<f32>( uv, 1.0 ) )');
  });
  const film = `fn drops( at : vec2<f32> ) -> f32 { let d = length( at - 0.5 ); if ( d < 0.03 ) { return 1.0; } return 0.0; }
fn sharp( fc : vec2<f32>, src : texture_2d<f32> ) -> vec4<f32> { return textureLoad( src, clamp( vec2<i32>( fc ), vec2<i32>( 0 ), vec2<i32>( 9 ) ), 0 ); }
fn film( fc : vec2<f32>, src : texture_2d<f32>, s : sampler ) -> vec4<f32> { var uv = fc / 1000.0; let k = drops( uv ); let c = textureSampleLevel( src, s, uv, 0.0 ); return clamp( c, vec4<f32>( 0.0 ), vec4<f32>( 1.0 ) ) * ( 1.0 - k ); }`;
  it('finds the drops in what the shader calls, whatever else came along with it', () => {
    const code = centred(shader('return film( fragCoord.xy, picture, smp );', film), shift)!;
    expect(code).toContain('( uv) - tab2vrShare(textureDimensions(src, 0))');
    expect(code).toContain('textureLoad( src, clamp( vec2<i32>( fc )');
  });
  it('leaves a shader alone that stops at the edges of the picture, or takes it pixel by pixel', () => {
    expect(centred(shader('return sharp( fragCoord.xy, picture );', film), shift)).toBeNull();
    expect(centred(shader(`let uv = clamp( fragCoord.xy / 1000.0, vec2<f32>( 0.0 ), vec2<f32>( 1.0 ) ); ${drop} return textureSample( picture, smp, uv );`), shift)).toBeNull();
  });
  it('leaves a shader alone that is dark past the edges of the picture', () => {
    expect(centred(shader('let uv = fragCoord.xy / 1000.0; if ( uv.x < 0.0 || uv.y > 1.0 ) { return vec4<f32>( 0.0 ); } return textureSample( picture, smp, uv );'), shift)).toBeNull();
  });
  it('leaves a shader alone that only reads, or that works out places in the world', () => {
    expect(centred(shader('let uv = fragCoord.xy / 1000.0; return textureSample( picture, smp, uv ) + textureSample( picture, smp, uv + 0.01 );'), shift)).toBeNull();
    expect(centred(shader(`let uv = fragCoord.xy / 1000.0; ${drop} return textureSample( picture, smp, uv ) * textureSample( deep, smp, uv );`), shift)).toBeNull();
  });
  it('does not touch a shader that has no pixels, reads nothing, or reads what is not known', () => {
    expect(centred(shader('return vec4<f32>( fragCoord.xy, 0.0, 1.0 );'), shift)).toBeNull();
    expect(centred(shader('return textureSample( picture, smp, v );').replace(/, @builtin[^)]*\)[^)]*\)/, ' )'), shift)).toBeNull();
    expect(centred(shader('return textureSample( list[ 1 ], smp, fragCoord.xy );'), shift)).toBeNull();
  });
});

describe('while the size of the picture changes', () => {
  it('the drops stay where the eye looks straight ahead until the shader for the new size is ready', async () => {
    const used: string[] = [];
    let made = 0, ready: (() => void)[] = [];
    class GPUShaderModule {}
    class GPUPipelineLayout {}
    class GPUDevice {
      createShaderModule(_: unknown) { return new GPUShaderModule(); }
      createRenderPipeline(_: unknown) { return { name: 'page' }; }
      createRenderPipelineAsync() { const name = 'eye' + ++made; return new Promise((done) => { ready.push(() => done({ name })); }); }
      pushErrorScope() {}
      popErrorScope() { return Promise.resolve(null); }
    }
    class GPURenderPassEncoder { setPipeline(p: { name: string }) { used.push(p.name); } }
    const win = { GPUDevice, GPURenderPassEncoder, GPUShaderModule, GPUPipelineLayout };
    const middle = new LensMiddle(win as unknown as Window & typeof globalThis), device = new GPUDevice() as unknown as GPUDevice;
    const code = shader('let uv = fragCoord.xy / 1000.0; let d = length( fract( uv * 9.0 ) ); return textureSample( picture, smp, uv ) * d;');
    const page = device.createRenderPipeline({ layout: new GPUPipelineLayout(), vertex: {}, fragment: { module: device.createShaderModule({ code }), targets: [] } } as unknown as GPURenderPipelineDescriptor);
    middle.start();
    const draw = (x: number, width: number) => middle.during(() => ({ ...shift, x, width }), () => { (new GPURenderPassEncoder() as unknown as { setPipeline(p: unknown): void }).setPipeline(page); });
    const done = async () => { for (const f of ready) f(); ready = []; await new Promise((r) => setTimeout(r)); };
    draw(-124, 1000);
    await done();
    draw(-124, 1000);
    draw(-112, 900);
    draw(-112, 900);
    draw(112, 900); // the other eye has had none yet
    await done();
    draw(-112, 900);
    draw(112, 900);
    for (let w = 890; w > 800; w -= 10) draw(-112, w);
    expect(used).toEqual(['page', 'eye1', 'eye1', 'eye1', 'page', 'eye2', 'eye3', ...Array<string>(9).fill('eye2')]);
  });
});
