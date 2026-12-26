import { describe, expect, it } from 'vitest';
import { Color, Fog, FogExp2, Matrix4, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Plane, PlaneGeometry, ShaderMaterial, Scene, Texture, Vector3, Vector4, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import { alike, blurring, lasting, LastPicture, Marks, memories, viewIn } from '../../src/core/last-picture';

describe('what a full-screen step has copied from the camera', () => {
  const at = (x: number) => { const c = new PerspectiveCamera(70, 1, 0.1, 100); c.position.set(x, 1.6, 3); c.updateMatrixWorld(); return c; };
  const left = at(-0.03), right = at(0.03);
  const both = (c: PerspectiveCamera) => new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  it.each([
    ['its place in the world', (c: PerspectiveCamera) => c.matrixWorld.clone()],
    ['the way back', (c: PerspectiveCamera) => c.matrixWorldInverse.clone()],
    ['both together', both],
    ['both, back', (c: PerspectiveCamera) => both(c).invert()],
  ])('%s: the other eye gets its own', (_, of) => {
    const now = viewIn(of(left), left)!(right) as Matrix4;
    of(right).elements.forEach((n, i) => expect(now.elements[i]).toBeCloseTo(n, 5));
  });
  it('a point: where the camera is', () => {
    expect((viewIn(left.position.clone(), left)!(right) as Vector3).toArray()).toEqual(right.position.toArray());
  });
  it('anything else stays as it is', () => {
    expect(viewIn(new Matrix4().makeRotationX(1), left)).toBeNull();
    expect(viewIn(new Vector3(1, 2, 3), left)).toBeNull();
    expect(viewIn(0.5, left)).toBeNull();
  });
});

/** Notes the page's steps, then what is different when they are drawn again. */
function again(step: (last: LastPicture, on: (target: WebGLRenderTarget) => void, renderer: WebGLRenderer, frame: number) => void, look: (renderer: WebGLRenderer) => unknown): unknown[] {
  const seen: unknown[] = [];
  const { last, renderer, on } = noting((r) => { seen.push(look(r)); });
  for (let frame = 0; frame < 3; frame++) { // the first one is noted with more care
    last.begin(frame);
    step(last, on, renderer, frame);
    last.end(true);
  }
  last.play((_, draw) => draw());
  return seen;
}

function noting(render: (renderer: WebGLRenderer) => void, more: object = {}) {
  let target: unknown = null;
  const renderer: WebGLRenderer = {
    clear() {}, render() { render(renderer); }, getRenderTarget: () => target, setRenderTarget(t: unknown) { target = t; },
    getClearAlpha: () => 1, getClearColor() {}, setClearColor() {}, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    clippingPlanes: [], localClippingEnabled: false, ...more,
  } as unknown as WebGLRenderer;
  const last = new LastPicture(renderer as never, new PerspectiveCamera(), () => false);
  return { last, renderer, on: (t: WebGLRenderTarget) => { target = t; } };
}

it('looking for a lens leaves alone what the page draws straight to the headset, and wipes only its buffers', () => {
  const screen = new WebGLRenderTarget(8, 8), buffer = new WebGLRenderTarget(8, 8), scene = new Scene();
  const look = (...targets: WebGLRenderTarget[]) => {
    const { last, renderer, on } = noting(() => {}), wiped: unknown[] = [], { camera } = last as unknown as { camera: PerspectiveCamera };
    last.begin(0);
    for (const t of targets) { on(t); last.note([scene, camera] as never, false); }
    last.end(true);
    last.through(() => { wiped.push(renderer.getRenderTarget()); }, screen);
    return [last.hasSteps(screen), wiped];
  };
  expect(look(screen)).toEqual([false, []]);
  expect(look(buffer, screen)).toEqual([true, [buffer]]);
});

describe('when the frames of a page are noted', () => {
  const run = (always = false) => {
    let drawn = 0;
    const { last } = noting(() => { drawn++; }), scene = new Scene(), camera = new PerspectiveCamera();
    const frame = (now: number, draws = true) => {
      last.begin(now, always);
      if (draws) last.note([scene, camera] as never, false); else last.missed(now);
      last.end(draws);
      return last.ready;
    };
    return { last, frame, drawn: () => drawn };
  };

  it('a page that never skips one: only at first, and what was noted is forgotten', () => {
    const { last, frame, drawn } = run();
    expect(frame(1000)).toBe(true);
    expect(frame(5900)).toBe(true);
    expect(frame(6100)).toBe(false);
    last.play((_, draw) => draw());
    expect(drawn()).toBe(0);
  });
  it('from a skipped frame on, for as long as it goes on skipping', () => {
    const { frame } = run();
    frame(1000);
    expect(frame(20000)).toBe(false);
    expect(frame(20010, false), 'there is nothing to show yet').toBe(false);
    expect(frame(20020)).toBe(true);
    expect(frame(24000, false)).toBe(true);
    expect(frame(28000), 'it has skipped another one').toBe(true);
    expect(frame(29100)).toBe(false);
  });
  it('always, if the other eye gets its picture from it', () => {
    const { frame } = run(true);
    frame(1000);
    expect(frame(60000)).toBe(true);
  });
});

describe('what need not be drawn again for the other eye', () => {
  const [mirror, world] = [new WebGLRenderTarget(4, 4), new WebGLRenderTarget(4, 4)] as never[];
  const names = (...calls: Array<[string, unknown, boolean, boolean?]>) => [...lasting(calls.map(([name, target, apart, clears]) => ({ name, target, apart, args: clears ? null : [] })) as never[])].map((c) => (c as { name: string }).name);
  it('a reflection, with the wiping before it', () => {
    expect(names(['wipe', mirror, false, true], ['reflection', mirror, true], ['world', world, false], ['final', null, false])).toEqual(['wipe', 'reflection']);
  });
  it('but not when something else goes to the same place', () => {
    expect(names(['reflection', mirror, true], ['world', world, false], ['blur', mirror, false], ['final', null, false])).toEqual([]);
  });
  it('nor when a step in between has read the first of two', () => {
    expect(names(['one', mirror, true], ['reader', world, false], ['two', mirror, true])).toEqual([]);
  });
  it('nor what goes straight to the screen', () => {
    expect(names(['world', null, false], ['map in the corner', null, true])).toEqual([]);
  });
});

describe('maps of the page that are the same for both eyes', () => {
  const above = new OrthographicCamera(), full = new OrthographicCamera();
  above.position.set(3, 90, 4); above.updateMatrixWorld();
  full.position.set(0, 0, 1); full.updateMatrixWorld();
  /** A map of the ground that is new in some frames, what a step makes of it, and the world that shows that. Returns what is drawn for the second eye. */
  function run(frames: string, more: { read?: Texture; eye?: boolean; toScreen?: boolean; early?: boolean; list?: string[] } = {}) {
    const [map, soft, world] = ['map', 'soft', 'world'].map((name) => Object.assign(new WebGLRenderTarget(64, 64), { name })) as never as [WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget];
    const drawn: string[] = [], ground = { value: soft.texture as Texture }, where = { value: new Vector3(7, 8, 9) };
    const { last, renderer, on } = noting((r) => { const to = r.getRenderTarget() as unknown as { name: string }; drawn.push(`${to?.name ?? 'its own'}${ground.value === soft.texture ? '' : ' with another map'}`); }), { camera } = last as unknown as { camera: PerspectiveCamera };
    camera.position.set(1, 2, 3); camera.updateMatrixWorld();
    if (more.list) Object.assign(renderer, { properties: { get: (o: { version?: number }) => ({ uniformsList: more.list!.map((id) => ({ id })), __version: o.version }) } });
    if (more.toScreen) last.screen = () => soft;
    if (more.eye) last.hangs = (v) => v === where.value;
    const things = new Scene().add(new Mesh(new PlaneGeometry(), new MeshBasicMaterial()));
    const step = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { map: { value: map.texture }, where, ...(more.read && { read: { value: more.read } }) } }));
    const all = new Scene().add(new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { ground } })));
    [...frames].forEach((frame, i) => {
      last.begin(i * 14, true);
      const maps = (): void => { on(map); last.note([things, above] as never, false); on(soft); last.note([step, full] as never, false); }, view = (): void => { on(world); last.note([all, camera] as never, true); };
      if (more.early) view();
      if (frame === 'm') maps();
      if (!more.early) view();
      last.end(true);
      drawn.push('|');
      last.play((_, draw) => { draw(); }, 1, true);
    });
    expect(renderer).toBeTruthy();
    return drawn.join(' ').replace(/^\| ?/, '').split(' | ');
  }
  it('are not drawn again, and both eyes read the same one, also when it is new only now and then', () => {
    expect(run('mww')).toEqual(['world', 'world', 'world']);
    expect(run('wwmwmw')).toEqual(Array(6).fill('world'));
  });
  it('but they are when a step hands in something of the eye', () => {
    expect(run('mm', { eye: true })[1]).toContain('soft');
  });
  it('or reads a picture that nobody knows', () => {
    expect(run('mm', { read: new WebGLRenderTarget(4, 4).texture })[1]).toContain('soft');
  });
  it('but not when its shader never asks for that picture: pages hand all they have to every material', () => {
    const list = { list: ['map', 'where'] };
    expect(run('mm', { read: new WebGLRenderTarget(4, 4).texture, ...list })).toEqual(['world', 'world']);
  });
  it('or goes to the buffer of the headset', () => {
    expect(run('mm', { toScreen: true })[1]).toContain('soft');
  });
  it('or when the world has read it before it was new: the second eye is to see the same', () => {
    expect(run('mmm', { early: true })[2]).toBe('world with another map its own');
  });
});

describe('a step drawn again', () => {
  const buffer = new WebGLRenderTarget(4, 4), eye = new OrthographicCamera();

  it('reads what it read the first time, also when that was nothing yet', () => {
    const past = { value: null as Texture | null }, quad = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { past } }));
    expect(again((last, on) => {
      on(buffer);
      past.value = null;
      last.note([quad, eye] as never, false);
      past.value = buffer.texture; // from now on it reads what this very step has drawn
    }, () => past.value)).toEqual([null]);
    expect(past.value).toBe(buffer.texture);
  });

  it('a material of many objects is read once for the step, and set again like any other', () => {
    let reads = 0, value = 0;
    const shared = { get value() { reads++; return value; }, set value(v) { value = v; } }, material = new ShaderMaterial({ uniforms: { shared } });
    const field = new Scene();
    for (let i = 0; i < 100; i++) field.add(new Mesh(new PlaneGeometry(), material));
    const seen = again((last, on) => {
      on(buffer);
      value = 1;
      reads = 0;
      last.note([field, eye] as never, false);
      expect(reads).toBeLessThan(5);
      value = 2;
    }, () => value);
    expect(seen).toEqual([1]);
  });

  it('leaves alone what the page only works out when it is read, and still sets the rest', () => {
    let power = 1;
    const lamp = { get value() { return power; } }, fault = { value: 0 }, quad = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { lamp: lamp as { value: number }, fault } }));
    expect(again((last) => {
      fault.value = 0.5;
      last.note([quad, eye] as never, false);
      fault.value = 0;
      power = 2;
    }, () => [lamp.value, fault.value])).toEqual([[2, 0.5]]);
    expect(fault.value).toBe(0);
  });

  it('has the shader of that step, when the page has one full-screen mesh for all of them', () => {
    const [glow, colours] = [new ShaderMaterial(), new ShaderMaterial()], quad = new Mesh(new PlaneGeometry(), glow), scene = new Scene().add(quad);
    expect(again((last, on) => {
      on(buffer);
      quad.material = glow;
      last.note([scene, eye] as never, false);
      quad.material = colours;
      last.note([scene, eye] as never, false);
    }, () => quad.material)).toEqual([glow, colours]);
    expect(quad.material).toBe(colours);
  });

  it('has the air of that step: under the water the page gives its world another fog, only while it draws', () => {
    const above = new FogExp2(0xffffff, 0.001), below = new FogExp2(0x006677, 0.05), world = new Scene(), camera = new PerspectiveCamera();
    world.fog = above;
    expect(again((last, on) => {
      on(buffer);
      last.note([world, camera] as never, true);
      world.fog = below;
      last.note([world, camera] as never, true);
      world.fog = above;
    }, () => world.fog)).toEqual([above, below]);
    expect(world.fog).toBe(above);
  });

  it('also when the page has one fog and changes its numbers', () => {
    const fog = new Fog(0xffffff, 1, 900), world = new Scene(), camera = new PerspectiveCamera();
    world.fog = fog;
    expect(again((last, on) => {
      on(buffer);
      fog.color.set(0x000000); fog.far = 40;
      last.note([world, camera] as never, true);
      fog.color.set(0xffffff); fog.far = 900;
    }, () => [fog.color.r, fog.far])).toEqual([[0, 40]]);
    expect([fog.color.equals(new Color(0xffffff)), fog.far]).toEqual([true, 900]);
  });

  it('is cut by the planes of that step: a reflection leaves out what is under the water', () => {
    const water = new Plane(new Vector3(0, 1, 0)), world = new Scene(), camera = new PerspectiveCamera();
    expect(again((last, on, renderer) => {
      on(buffer);
      renderer.clippingPlanes = [water];
      last.note([world, camera] as never, true);
      renderer.clippingPlanes = [];
      last.note([world, camera] as never, true);
    }, (renderer) => renderer.clippingPlanes)).toEqual([[water], []]);
  });

  it('hides what the page has hidden for it, also when that step draws only a part of the world', () => {
    const water = new Mesh(new PlaneGeometry()), shore = new Scene().add(water), world = new Scene().add(shore), camera = new PerspectiveCamera();
    expect(again((last, on) => {
      on(buffer);
      water.visible = false;
      last.note([shore, camera] as never, false);
      water.visible = true;
      last.note([world, camera] as never, true);
    }, () => water.visible)).toEqual([false, true]);
    expect(water.visible).toBe(true);
  });

  it('hides it also when the frame before had no such step: reflections are often new only every other frame', () => {
    const water = new Mesh(new PlaneGeometry()), world = new Scene().add(water), camera = new PerspectiveCamera();
    expect(again((last, on, _, frame) => {
      on(buffer);
      water.visible = false;
      if (frame !== 1) last.note([world, camera] as never, true);
      water.visible = true;
      last.note([world, camera] as never, true);
    }, () => water.visible)).toEqual([false, true]);
  });
});

it('a step drawn with the camera of the player reads what it read, like any other', () => {
  const quad = new Mesh(new PlaneGeometry(2, 2)), scene = new Scene().add(quad), camera = new PerspectiveCamera(), to = new WebGLRenderTarget(8, 8);
  const first = new Texture(), second = new Texture(), src = { value: null as Texture | null }, blur = new ShaderMaterial({ uniforms: { src } }), last = new ShaderMaterial({ uniforms: { src: { value: second } } });
  const read = () => (quad.material as unknown as ShaderMaterial).uniforms.src!.value;
  const seen = again((picture, on) => {
    on(to);
    quad.material = blur as never;
    for (const t of [first, second]) { src.value = t; picture.note([scene, camera] as never, true); }
    quad.material = last as never;
    picture.note([scene, camera] as never, true);
  }, read);
  expect(seen).toEqual([first, second, second]);
  expect(read()).toBe(second);
});

describe('a page that smooths its picture with the one of the frame before', () => {
  const eye = new OrthographicCamera();
  /** What each draw reads and where it goes, by eye: the page's own frame, then the same for the second eye. */
  function run(frames: number, size = 64) {
    const [first, second, world] = [0, 1, 2].map(() => new WebGLRenderTarget(size, size)) as [WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget];
    const now = { value: null as Texture | null }, past = { value: null as Texture | null }, blend = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { now, past } }));
    const shown = { value: null as Texture | null }, show = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { shown } }));
    const holds = new Map<Texture, string>(), log: string[] = [];
    let who = '', smooth = true;
    const { last, renderer, on } = noting(() => {});
    const draw = () => {
      const to = renderer.getRenderTarget();
      log.push(smooth ? `${who} ${holds.get(past.value!) ?? 'nothing'}` : `${who} shows ${holds.get(shown.value!)}`);
      if (to) holds.set(to.texture, who);
    };
    renderer.render = ((o: Mesh) => { smooth = o === blend; draw(); }) as never;
    let [a, b] = [first, second];
    for (let frame = 0; frame < frames; frame++) {
      who = 'left'; log.length = 0;
      last.begin(frame, true);
      on(b); now.value = world.texture; past.value = a.texture;
      last.note([blend, eye] as never, false); renderer.render(blend, eye);
      on(null as never); shown.value = b.texture;
      last.note([show, eye] as never, false); renderer.render(show, eye);
      [a, b] = [b, a];
      last.end(true);
      who = 'right';
      last.play((_, d) => d(), 1, true);
    }
    return { log: [...log], last, targets: [first, second] };
  }

  it('each eye reads what it has seen itself, and sees its own', () => {
    expect(run(6).log).toEqual(['left left', 'left shows left', 'right right', 'right shows right']);
  });
  it('a window in front of the player\'s camera shows each eye what that eye sees behind it', () => {
    const [a, b, screen] = [0, 1, 2].map(() => new WebGLRenderTarget(64, 64)) as [WebGLRenderTarget, WebGLRenderTarget, WebGLRenderTarget];
    const past = { value: null as Texture | null }, blend = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { past } }));
    const behind = { value: null as Texture | null }, glass = new Scene().add(new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { behind } })));
    let seen: Texture | null = null, [old, next] = [a, b];
    const { last, renderer, on } = noting(() => {}), camera = new PerspectiveCamera();
    renderer.render = ((o: unknown) => { if (o === glass) seen = behind.value; }) as never;
    for (let frame = 0; frame < 6; frame++) {
      last.begin(frame, true);
      on(next); past.value = old.texture;
      last.note([blend, eye] as never, false);
      on(screen); behind.value = next.texture;
      last.note([glass, camera] as never, true);
      last.end(true);
      last.play((_, d) => d(), 1, true);
      if (frame > 2) {
        expect(seen, 'not the picture of the first eye').not.toBe(next.texture);
        expect(seen).not.toBeNull();
        expect(behind.value, 'the page keeps its own').toBe(next.texture);
      }
      [old, next] = [next, old];
    }
  });
  it.each(['a shader of its own', 'a material of three.js that the page adds to'])('a floor that reflects the frame before shows each eye its own: %s', (kind) => {
    const [a, b] = [0, 1].map(() => new WebGLRenderTarget(64, 64)) as [WebGLRenderTarget, WebGLRenderTarget], before = { value: null as Texture | null };
    const own = kind === 'a shader of its own', material = own ? new ShaderMaterial({ uniforms: { before } }) : new MeshBasicMaterial();
    if (!own) material.onBeforeCompile = (shader) => { shader.uniforms.before = before; };
    const world = new Scene().add(new Mesh(new PlaneGeometry(), material)), log: string[] = [], drawn = new Map<Texture | null, string>();
    const { last, renderer, on } = noting(() => {}), camera = new PerspectiveCamera();
    let who = 'left', [old, next] = [a, b];
    const paint = () => { log.push(`${who} reflects ${drawn.get(before.value) ?? 'nothing'}`); drawn.set((renderer.getRenderTarget() as WebGLRenderTarget).texture, who); };
    Object.assign(renderer, { render: paint, properties: { get: (o: unknown) => (o === material ? { uniforms: { before } } : {}) } });
    for (let frame = 0; frame < 130; frame++) {
      last.begin(frame, true);
      [who, before.value] = ['left', old.texture];
      on(next);
      last.note([world, camera] as never, true);
      paint();
      last.end(true);
      who = 'right';
      last.play((_, d) => d(), 1, true);
      expect(before.value, 'the page keeps its own').toBe(old.texture);
      [old, next] = [next, old];
    }
    expect(log.slice(-4)).toEqual(['left reflects left', 'right reflects right', 'left reflects left', 'right reflects right']);
  });
  it.each([['a shader of its own', true], ['a shader of its own', false], ['a material of three.js that the page adds to', true]])('a switch that the materials of the world have in common is as it was while the page drew its world: %s, both eyes in each frame %s', (kind, always) => {
    const hdr = { value: false }, own = { value: 0.5 }, buffer = new WebGLRenderTarget(64, 64), shaders = kind === 'a shader of its own';
    const make = () => { if (shaders) return new ShaderMaterial({ uniforms: { hdr } }); const m = new MeshBasicMaterial(); m.onBeforeCompile = (shader) => { shader.uniforms.hdr = hdr; }; return m; };
    const materials = [make(), make(), make()], world = new Scene().add(...materials.map((m) => new Mesh(new PlaneGeometry(), m))), seen: string[] = [];
    if (shaders) (materials[0] as ShaderMaterial).uniforms.own = own;
    const { last, renderer, on } = noting(() => { seen.push(`${hdr.value} ${own.value}`); own.value = 0.5; }), camera = new PerspectiveCamera();
    Object.assign(renderer, { properties: { get: (o: unknown) => (materials.includes(o as ShaderMaterial) ? { uniforms: { hdr } } : {}) } });
    for (let frame = 0; frame < 3; frame++) {
      last.begin(frame, always);
      on(buffer);
      hdr.value = true;
      last.note([world, camera] as never, true);
      hdr.value = false;
      own.value = 0.7; // of one material only: the page sets it when it likes
      last.end(true);
      last.play((_, d) => d(), 1, always);
      expect(hdr.value, 'the page keeps its own').toBe(false);
    }
    expect(seen).toEqual(Array.from({ length: 3 }, () => 'true 0.7'));
  });
  it('one pixel says how bright the view is: that stays the same for both', () => {
    expect(run(6, 1).log[0]).toBe('left right');
  });
  it('the buffers for the second eye go with the page\'s own', () => {
    const { last, targets } = run(6), twins = (last as unknown as { twins: Map<unknown, unknown> }).twins;
    expect(twins.size).toBe(2);
    targets[0]!.dispose();
    expect(twins.size).toBe(1);
    last.dispose();
    expect(twins.size).toBe(0);
  });
  it('also when a material of three.js shows it', () => {
    const t = new WebGLRenderTarget(64, 64), quad = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ map: t.texture })), { last, on } = noting(() => {});
    on(t);
    last.begin(0, true);
    last.note([quad, eye] as never, false);
    last.end(true);
    expect([...memories((last as unknown as { calls: never[] }).calls, (v) => (v === t.texture ? t : undefined))]).toEqual([t]);
  });
});

describe('a buffer that the page adds to: frost that is wiped off a glass, prints in the snow', () => {
  const eye = new OrthographicCamera();
  /** Wiped in the frames of `wipes`, shown in all of them. What each wiping went to, and what the glass showed, the page's own frame first. */
  function run(wipes: number[], given: object = {}, change: (m: Mesh, world: WebGLRenderTarget) => void = () => {}) {
    const [clean, world] = [0, 1].map(() => new WebGLRenderTarget(64, 64)) as [WebGLRenderTarget, WebGLRenderTarget], shown = { value: clean.texture };
    const hand = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { at: { value: 0.5 } } })), glass = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { shown } })), log: string[] = [];
    change(hand, world);
    const { last, renderer, on } = noting(() => {}, { autoClear: false, ...given }), camera = new PerspectiveCamera(), scene = new Scene().add(glass);
    let who = 'left';
    renderer.render = ((o: unknown) => { const page = o === hand ? renderer.getRenderTarget() === clean : shown.value === clean.texture; log.push(`${who} ${o === hand ? 'wipes' : 'sees'} ${page ? 'the page\'s' : 'its own'}`); }) as never;
    const draw = (o: Mesh | Scene, by: object, to: WebGLRenderTarget, follows: boolean) => { on(to); last.note([o, by] as never, follows); renderer.render(o as never, by as never); };
    for (let frame = 0; frame < 6; frame++) {
      [who, log.length] = ['left', 0];
      last.begin(frame, true);
      if (wipes.includes(frame)) draw(hand, eye, clean, false);
      draw(scene, camera, world, true);
      last.end(true);
      who = 'right';
      last.play((_, d) => d(), 1, true);
    }
    return [...log];
  }

  it('is wiped once, and both eyes see all of it, also after a rest', () => {
    expect(run([0, 1, 5])).toEqual(['left wipes the page\'s', 'left sees the page\'s', 'right sees the page\'s']);
    expect(run([0, 1])).toEqual(['left sees the page\'s', 'right sees the page\'s']);
  });
  it.each<[string, object, (m: Mesh, world: WebGLRenderTarget) => void]>([
    ['one that is drawn anew each time', { autoClear: true }, () => {}],
    ['one made of what an eye sees', {}, (m, world) => { (m.material as ShaderMaterial).uniforms.at!.value = world.texture; }],
    ['one that may ask for the camera just before it is drawn', {}, (m) => { m.onBeforeRender = () => {}; }],
  ])('%s is drawn for the other eye too', (_, given, change) => {
    expect(run([0, 1, 5], given, change)).toContain('right wipes its own');
  });
  it('the buffer of the headset is none of these: each eye has its place there', () => {
    const target = new WebGLRenderTarget(64, 64), step = { target, args: [new Mesh(), eye], state: { autoClear: false }, uniforms: [], shows: [], worn: [] } as never;
    expect(alike([step], () => undefined, () => false).size).toBe(1);
    expect(alike([step], () => undefined, () => false, target).size).toBe(0);
  });
});

describe('a page that draws every frame a part of a pixel off, for smooth edges', () => {
  /** Where the middle of the lens is while the world is drawn for the second eye, whose own is at 0.3. */
  function middleOf(moved: number): number {
    let seen = NaN;
    const { last } = noting(() => { seen = camera.projectionMatrix.elements[8]!; }), { camera } = last as unknown as { camera: PerspectiveCamera }, e = camera.projectionMatrix.elements;
    last.middle = () => [-0.3, 0];
    e[8] = -0.3 + moved;
    last.begin(0, true);
    last.note([new Scene(), camera] as never, true);
    last.end(true);
    e[8] = 0.3;
    last.play((_, draw) => draw(), 1, true);
    expect(e[8], 'the lens is as it was').toBe(0.3);
    return seen;
  }
  it('the second eye is drawn as far off as the first one', () => { expect(middleOf(0.0004)).toBeCloseTo(0.3004, 6); });
  it('another lens is no part of a pixel', () => { expect(middleOf(0.2)).toBe(0.3); });
  it('nothing is moved for a page that does not', () => { expect(middleOf(0)).toBe(0.3); });
});

it('a copy of the screen between two draws is made for the other eye too, in its turn, and one inside of a draw is not made twice', () => {
  const done: string[] = [];
  let inside = false;
  const renderer = {
    clear: () => done.push('clear'), render: () => done.push('draw'), getContext: () => null, getRenderTarget: () => null, setRenderTarget() {}, getClearAlpha: () => 1, getClearColor() {}, setClearColor() {}, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
  };
  const last = new LastPicture(renderer as never, new PerspectiveCamera(), () => inside), draw = () => last.note([new Scene(), new PerspectiveCamera()] as never, false);
  last.begin(0);
  draw();
  inside = true; last.copies(() => done.push('part of the draw')); inside = false;
  last.copies(() => { done.push('copy'); last.copies(() => done.push('again')); }); // while it is played nothing new is noted
  draw();
  last.end(true);
  last.play((_, d) => d());
  last.play((_, d) => d());
  expect(done).toEqual(['draw', 'copy', 'draw', 'draw', 'copy', 'draw']);
});

it('a copy from one buffer to another, past three.js, is made for the other eye too', () => {
  const gl = {
    READ_FRAMEBUFFER: 1, DRAW_FRAMEBUFFER: 2, READ_FRAMEBUFFER_BINDING: 1, DRAW_FRAMEBUFFER_BINDING: 2, bound: [null, null, null] as unknown[], copies: [] as unknown[],
    getParameter(k: number) { return this.bound[k]; }, bindFramebuffer(k: number, f: unknown) { this.bound[k] = f; },
    blitFramebuffer(...a: number[]) { this.copies.push([this.bound[1], this.bound[2], a.length]); },
  };
  const blit = gl.blitFramebuffer, world = new WebGLRenderTarget(64, 64), depth = new WebGLRenderTarget(64, 64), frames = new Map<unknown, string>([[world, 'world'], [depth, 'depth']]);
  let target: unknown = null, inside = false;
  const renderer = {
    clear() {}, render() {}, getContext: () => gl, properties: { get: (o: unknown) => ({ __webglFramebuffer: frames.get(o) }) },
    getRenderTarget: () => target, setRenderTarget(t: unknown) { target = t; }, getClearAlpha: () => 1, getClearColor() {}, setClearColor() {}, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
  };
  const last = new LastPicture(renderer as never, new PerspectiveCamera(), () => inside);
  const copy = (from: string, to: string) => { gl.bound[1] = from; gl.bound[2] = to; (gl.blitFramebuffer as (...a: number[]) => void)(0, 0, 64, 64, 0, 0, 64, 64, 256, 9728); };
  last.begin(0);
  target = world;
  last.note([new Scene(), new PerspectiveCamera()] as never, false);
  target = depth;
  copy('world', 'depth');
  copy('world', 'ours'); // not where the page draws
  inside = true;
  copy('world', 'depth'); // three.js itself
  inside = false;
  last.end(true);
  gl.copies = [];
  gl.bound = [null, 'a', 'b'];
  last.play((_, draw) => draw());
  expect(gl.copies).toEqual([['world', 'depth', 10]]);
  expect(gl.bound).toEqual([null, 'a', 'b']);
  last.dispose();
  expect(gl.blitFramebuffer).toBe(blit);
});

it('hands that a page draws into a part of the depth of their own, in front of every wall, get that part again', () => {
  const now = [0, 1], drawn: unknown[] = [], scene = new Scene(), camera = new PerspectiveCamera();
  const gl = { DEPTH_RANGE: 1, getParameter: () => new Float32Array(now), depthRange(near: number, far: number) { now[0] = near; now[1] = far; } }, { depthRange } = gl;
  const { last, renderer } = noting(() => { drawn.push([...now]); }, { getContext: () => gl });
  const draw = () => { last.note([scene, camera] as never, false); renderer.render(scene, camera); };
  last.begin(0);
  gl.depthRange(0.1, 1); draw();
  gl.depthRange(0, 0.1); draw();
  gl.depthRange(0, 1); draw();
  last.end(true);
  drawn.length = 0;
  last.play((_, d) => d());
  expect(drawn).toEqual([[0.1, 1], [0, 0.1], [0, 1]]);
  expect(now).toEqual([0, 1]);
  last.dispose();
  expect(gl.depthRange).toBe(depthRange);
});

describe('several maps side by side in one buffer', () => {
  const rect = ({ x, y, z, w }: { x: number; y: number; z: number; w: number }) => [x, y, z, w];
  /** A renderer that takes the place from the buffer when it turns to it, like three.js, and can be told another one after that. */
  function sideBySide(tell: boolean) {
    const buffer = new WebGLRenderTarget(8, 4), whole = new WebGLRenderTarget(8, 4), places: unknown[] = [], scene = new Scene(), sun = new OrthographicCamera();
    const now = { view: new Vector4(), cut: new Vector4(), test: false }, canvas = { cut: new Vector4(), test: false };
    const { last, renderer } = noting(() => { places.push([renderer.getRenderTarget() === buffer ? 'maps' : 'whole', rect(now.view), now.test ? rect(now.cut) : null]); });
    const turn = renderer.setRenderTarget.bind(renderer);
    Object.assign(renderer, {
      setRenderTarget(t: WebGLRenderTarget | null) { turn(t); if (t) { now.view.copy(t.viewport); now.cut.copy(t.scissor); now.test = t.scissorTest; } },
      getCurrentViewport: (v: Vector4) => v.copy(now.view), getScissor: (v: Vector4) => v.copy(canvas.cut), getScissorTest: () => canvas.test, getPixelRatio: () => 1,
    });
    const step = (x: number) => {
      if (tell) {
        renderer.setRenderTarget(buffer);
        now.view.set(x, 0, 4, 4); now.cut.copy(canvas.cut.set(x, 0, 4, 4)); now.test = canvas.test = true;
      } else { buffer.viewport.set(x, 0, 4, 4); buffer.scissor.set(x, 0, 4, 4); buffer.scissorTest = true; renderer.setRenderTarget(buffer); }
      last.note([scene, sun] as never, false);
      renderer.render(scene, sun);
    };
    return { buffer, whole, places, last, renderer, step, scene, sun };
  }
  it.each([['the buffer', false], ['the renderer', true]])('each goes to its own place again when the page has told %s where', (_, tell) => {
    const { buffer, whole, places, last, renderer, step, scene, sun } = sideBySide(tell);
    last.begin(0);
    step(0); step(4);
    renderer.setRenderTarget(whole);
    last.note([scene, sun] as never, false);
    renderer.render(scene, sun);
    last.end(true);
    buffer.viewport.set(1, 2, 3, 4); // the page's own business after its last draw
    const first = places.splice(0);
    last.play((_, draw) => draw(), 1, true);
    expect(places).toEqual(first);
    expect(first.map((p) => (p as [string, number[]])[1][0])).toEqual([0, 4, 0]);
    expect(rect(buffer.viewport)).toEqual([1, 2, 3, 4]);
  });
  it('a buffer with another size since is drawn to as it is now', () => {
    const { buffer, places, last, step } = sideBySide(false);
    last.begin(0); step(4); last.end(true);
    buffer.setSize(16, 16);
    last.end(true);
    places.length = 0;
    last.play((_, draw) => draw());
    for (const p of places) expect((p as [string, number[]])[1]).toEqual([0, 0, 16, 16]);
  });
  it('the headset\'s own buffer keeps the place of the eye that is drawn', () => {
    const { buffer, places, last, step } = sideBySide(false);
    last.screen = () => buffer;
    last.begin(0); step(0); last.end(true);
    buffer.viewport.set(4, 0, 4, 4);
    places.length = 0;
    last.play((_, draw) => draw());
    expect((places[0] as [string, number[]])[1]).toEqual([4, 0, 4, 4]);
  });
});

describe('which steps only blur what moves', () => {
  const target = (name: string) => ({ name, width: 100, height: 100 });
  const [world, moves, old, smooth] = ['world', 'moves', 'old', 'smooth'].map(target);
  const step = (to: unknown, reads: unknown[], knows = false) => ({ target: to, shows: [], uniforms: [...reads.map((value) => ({ value })), ...(knows ? [{ value: null, old: true }] : [])] });
  const only = (...calls: Array<ReturnType<typeof step>>) => { const found = blurring(calls as never[], (v) => ((v as { width?: number } | null)?.width ? v : undefined) as never); return calls.map((c) => found.has(c as never)); };

  it('one that knows the last view and reads nothing of the last picture', () => {
    expect(only(step(world, []), step(null, [world], true))).toEqual([false, true]);
  });
  it('not one that smooths with the last picture, but one after it still', () => {
    expect(only(step(world, []), step(smooth, [world, old], true), step(null, [smooth], true))).toEqual([false, false, true]);
  });
  it('not one that tells such a step how things have moved', () => {
    expect(only(step(world, []), step(moves, [world], true), step(smooth, [world, moves, old]))).toEqual([false, false, false]);
  });
  it('one whose picture is smoothed afterwards does, once that has turned out to be only a picture', () => {
    const calls = [step(world, []), step(moves, [world], true), step(smooth, [world, moves, old])];
    const found = blurring(calls as never[], ((v: unknown) => v ?? undefined) as never, () => false, (v) => v !== moves);
    expect(calls.map((c) => found.has(c as never))).toEqual([false, true, false]);
  });
});

describe('the colour setting of the renderer', () => {
  /** Notes a step, lets the page change `key` after it, plays it again: what the step saw. */
  const seenIn = (renderer: WebGLRenderer, last: LastPicture, key: string, seen: unknown[]) => {
    const { camera } = last as unknown as { camera: PerspectiveCamera }, r = renderer as unknown as Record<string, unknown>, scene = new Scene();
    last.begin(0); last.note([scene, camera] as never, false); last.end(true);
    r[key] = 'later'; seen.length = 0;
    last.play((_, draw) => draw());
    return seen;
  };
  it('never by its old name where three has the new one: r152–r161 write a warning to the console each time', () => {
    const seen: unknown[] = []; let touched = 0;
    const { last, renderer } = noting((r) => { seen.push(r.outputColorSpace); }, { outputColorSpace: 'srgb' });
    Object.defineProperty(renderer, 'outputEncoding', { enumerable: true, get() { touched++; return 3001; }, set() { touched++; } });
    expect(seenIn(renderer, last, 'outputColorSpace', seen)).toEqual(['srgb']);
    expect(touched).toBe(0);
  });
  it('by its old name before r152', () => {
    const seen: unknown[] = [];
    const { last, renderer } = noting((r) => { seen.push((r as unknown as { outputEncoding: unknown }).outputEncoding); }, { outputEncoding: 3001 });
    expect(seenIn(renderer, last, 'outputEncoding', seen)).toEqual([3001]);
  });
});
