import { describe, expect, it } from 'vitest';
import { layoutOf } from '../../src/core/controls';
import { keyedIn, pairsIn, sidesIn } from '../../src/core/page-source';
import { codesOf, KeyWords, labelFrom, onlyKeys } from '../../src/core/key-words';

/** As much of a document as is read here. */
function dom(html: string): Element {
  interface N { textContent?: string; nodeType: number; localName: string; data: string; childNodes: N[]; getAttribute?(name: string): string | null; attributes?: Array<{ name: string; value: string }>; parentElement?: N }
  const root: N = { nodeType: 1, localName: 'body', data: '', childNodes: [] }, open = [root];
  for (const [all, close, tag, text] of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*>|([^<]+)/g)) {
    if (text !== undefined) open.at(-1)!.childNodes.push({ nodeType: 3, localName: '', data: text, childNodes: [] });
    else if (close) open.pop();
    else { const el: N = { nodeType: 1, localName: tag!, data: '', childNodes: [], parentElement: open.at(-1), attributes: [...all.matchAll(/ ([\w-]+)="([^"]*)"/g)].map(([, name, value]) => ({ name: name!, value: value! })), getAttribute: (n) => new RegExp(` ${n}="([^"]*)"`).exec(all)?.[1] ?? null }; open.at(-1)!.childNodes.push(el); if (tag !== 'br') open.push(el); }
  }
  const all = (n: N): string => (n.textContent = n.data + n.childNodes.map(all).join(''));
  all(root);
  return root as unknown as Element;
}
const read = (html: string) => { const w = new KeyWords(); w.read(dom(html)); return w; };
const list = (html: string) => Object.fromEntries(read(html).words.map((w) => [w.code.replace(/^Key/, ''), w.act]));

it('the points of a compass are no keys with a name, whatever else the page lists', () => {
  const points = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE', 'S'];
  const row = (key: string, does: string) => `<div><div><span>${key}</span></div><span>${does}</span></div>`;
  const list = `<div>${row('Space', 'Jump')}${row('Shift', 'Sprint')}${row('F', 'Interact')}</div>`;
  for (const gap of ['', '<div></div><div></div>', '<div>15</div>']) {
    const w = read(`<div><div>${points.map((p) => `<div>${p}</div>`).join(gap)}</div></div>${list}`);
    expect(w.words.map((k) => k.code), gap).toEqual(['Space', 'ShiftLeft', 'KeyF']);
  }
  // … and the same letters are keys where they have names.
  expect(read(`<div>${row('N', 'Night vision')}${row('E', 'Open')}</div>${list}`).words.map((k) => k.code)).toEqual(['KeyN', 'KeyE', 'Space', 'ShiftLeft', 'KeyF']);
});

describe('what the keys of a page do, in its own words', () => {
  it('buttons that are only pictures say it in their tooltips, and the trigger fires where the page names the key for that', () => {
    const w = read('<div><button title="Open breech (E)"></button><button title="Load shell (R)"></button><button title="Fire (Space)"></button><button title="AP shell locked"></button></div>');
    expect(w.words.map((x) => [x.code, x.act])).toEqual([['KeyE', 'use'], ['KeyR', 'other'], ['Space', 'fire']]);
    expect(w.labelOf('KeyR')).toBe('Load shell');
    expect(layoutOf('keys', { words: w })).toMatchObject({ 'right-trigger': 'Space', a: 'KeyE', 'right-grip': 'KeyR', 'left-stick-up': 'KeyW' });
    expect(layoutOf('keys', { words: read('<p>WASD drive · Space handbrake</p><button title="Fire (F)"></button>') })['right-trigger']).toBe('Button0+KeyW');
  });
  it('"Arrows" is the name of keys with a capital letter, too: a plane is steered, and both triggers speed it up', () => {
    for (const name of ['Arrows', 'arrows', 'ARROWS', 'Arrow Keys', 'Стрелки']) {
      const w = read(`<div><span><span>WASD</span> / <span>${name}</span> Fly</span><span><span>Space</span> Boost</span><span><span>C</span> Cam</span></div>`);
      expect([w.way, w.arrows], name).toEqual(['fly', false]);
      expect(layoutOf('keys', { words: w, flies: true }), name).toMatchObject({ 'right-trigger': 'Space', 'left-trigger': 'Space', 'left-stick-up': 'KeyW' });
    }
    expect(read('<div><span>Arrows</span><b>12</b></div><div><span>Health</span><b>100</b></div>').words, 'an archer has them, too').toEqual([]);
  });
  it('a key that changes how the weapon fires is not the one that fires', () => {
    const w = read('<p>WASD move · R reload · E melee · G grenade · B switch fire mode</p><p>Left click: lock target</p>');
    expect(w.actOf('KeyB')).toBe('other');
    expect(layoutOf('mouse', { words: w })['right-trigger']).toBe('Button0');
    expect(list('<p>WASD move · R reload · E melee · X select-fire · F fire</p>')).toMatchObject({ X: 'other', F: 'fire' });
  });
  it('a player who hides behind something ducks, and what hides the texts of the page is of no use', () => {
    const w = read('<p><b>Right mouse</b> aim &middot; <b>Space</b> hide &middot; <b>A / D</b> hop &middot; <b>E</b> shove &middot; <b>Q</b> or <b>1-7</b> swap guns</p>'.replaceAll('&middot;', '·'));
    expect(w.actOf('Space')).toBe('crouch');
    expect(layoutOf('keys', { points: true, words: w })).toMatchObject({ b: 'Space', a: 'KeyE', 'right-trigger': 'Button0', 'right-stick-press-tap': 'KeyQ' });
    expect(list('<p>WASD move · R reload · H hide</p>')).toMatchObject({ H: 'none' });
    expect(read('<p>WASD move · R reload · Space hide HUD</p>').actOf('Space')).toBe('none');
  });
  it('a table with a column for each device: the letters of a gamepad are no keys', () => {
    const row = (...c: string[]) => `<tr><th>${c[0]}</th>${c.slice(1).map((x) => `<td>${x}</td>`).join('')}</tr>`;
    const w = read('<table><tr><th></th><th>Mouse / keys</th><th>Controller</th><th>Touch</th></tr>' + row('Fire', 'Left click (hold: auto), or F', 'RT / A (hold: auto)', 'Press FIRE') + row('Shove (panic button)', 'E', 'X', 'SHOVE')
      + row('Swap gun', 'Q, the wheel, or 1-6', 'Y', 'Tap the gun card') + row('Grenade', 'G or middle click', 'RB', 'NADE') + '</table>');
    expect(w.words.map((x) => x.code).filter((c) => /^Key[XYA]$/.test(c))).toEqual([]);
    expect(w.actOf('KeyG')).toBe('throw');
  });
  it('where the cursor is what is shot at, the trigger is the click, whatever key fires as well', () => {
    expect(layoutOf('keys', { points: true, words: read('<p>Right mouse aim · E shove · Y fire</p>') })['right-trigger']).toBe('Button0');
  });
  it('a mouse that looks and shoots does it with its button, though a key shoots something else', () => {
    const game = (mouse: string) => read(`<div><b>W A S D</b> walk, <b>Shift</b> run, <b>Space</b> jump, <b>C</b> slide, <b>mouse</b> ${mouse}<br><b>right mouse</b> or <b>F</b> aim, <b>R</b> reload, <b>Q</b> shoot the sky, <b>Esc</b> pause</div>`);
    const map = layoutOf('mouse', { words: game('look and shoot') });
    expect(map).toMatchObject({ 'right-trigger': 'Button0', 'left-trigger': 'Button2', 'right-grip': 'KeyR' });
  });
  it('buttons for a finger that stand for keys say so in an attribute, not in the letters on them', () => {
    const w = read('<div><button data-k="Space">Fire</button><button data-k="KeyE">Use</button><button data-k="KeyR">R</button><button data-k="KeyH">+</button><button data-k="Escape" aria-label="Pause"></button><button data-k="KeyF">F</button><button data-k="KeyM">Map</button></div>');
    expect(Object.fromEntries(w.words.map((x) => [x.code, x.act]))).toMatchObject({ Space: 'fire', KeyE: 'use', KeyM: 'map' });
    expect(w.words.some((x) => /^Key[RFH]$/.test(x.code))).toBe(false);
  });
  it('first aid heals, and is not just something to use', () => {
    expect(list('<p>WASD move · R reload · H Use first aid</p>')).toMatchObject({ H: 'heal' });
    expect(list('<div>H   Use first aid</div>')).toMatchObject({ H: 'heal' });
    expect(list('<div>H Use first aid</div>')).toEqual({});
  });
  it('up and down, one key each, are on the right stick', () => {
    const w = read('<p>WASD move · Space up / Q down · Shift sprint · R read scroll</p>');
    expect(w.words.map((x) => [x.code, x.act])).toEqual(expect.arrayContaining([['Space', 'up'], ['KeyQ', 'down']]));
    expect(layoutOf('mouse', { words: w })).toMatchObject({ 'right-stick-up': 'Space', 'right-stick-down': 'KeyQ', 'right-trigger': 'Button0', 'left-stick-up': 'KeyW' });
    expect(list('<p>↑ up · ↓ down · W up</p>')).toEqual({});
    expect(list('<p>WASD move · Space / C: up / down · Shift sprint</p>')).toEqual({ Space: 'up', C: 'down', ShiftLeft: 'sprint' });
    expect(list('<p>Q / E lean · R reload / F use · Shift sprint</p>')).toMatchObject({ R: 'reload', F: 'use' });
  });
  it('Chinese hints, with and without spaces around the keys', () => {
    const w = read('<p>点击地面或用 WASD 漫步 · 拖动转向 · F 切换视角 · L 打开游帖</p>');
    expect(w.words.map((x) => [x.code, x.act])).toEqual([['KeyF', 'camera'], ['KeyL', 'use']]);
    expect([w.way, w.drives]).toEqual(['walk', false]);
    expect(layoutOf('keys', { words: w })['right-trigger']).toBe('Button0');
    expect(layoutOf('keys', { words: w })['left-trigger']).toBeUndefined();
    expect(layoutOf('keys', { words: read('<p>WASD to walk · drag to turn · F camera</p>') })['right-trigger']).toBe('Button0');
    expect(layoutOf('keys', { words: read('<p>WASD to move · drag to turn · F camera</p>') })['right-trigger'], 'may be a car').toBe('Button0+KeyW');
    expect(list('<p>WASD移动，空格键跳跃，Shift：奔跑，按E互动，R换弹</p>')).toEqual({ Space: 'jump', ShiftLeft: 'sprint', E: 'use', R: 'reload' });
    expect(read('<p>WASD 驾驶 · 空格 手刹 · H 喇叭</p>').drives).toBe(true);
    expect(read('<p>第A章 开始</p>').words).toEqual([]);
  });
  it('"Drag to look": the page says itself that dragging the picture turns the view', () => {
    const says = (html: string) => read(html).dragLooks;
    expect(says('<dl><dt>WASD / Shift / X</dt><dd>Move / Sprint / Walk</dd>\n<dt>Drag <span> / </span> Wheel</dt><dd>Look / Zoom</dd>\n<dt>Click <span> / </span> J</dt><dd>Sword combo</dd></dl>')).toBe(true);
    expect(says('<p>WASD to walk · drag to look around · F camera</p>')).toBe(true);
    expect(says('<li><b>Drag</b> Rotate the camera</li>')).toBe(true);
    expect(says('<p>Drag: camera</p>')).toBe(true);
    for (const drag of ['Drag / Wheel', 'Click and drag', 'Mouse drag', 'Right-drag']) expect(says(`<dl><dt>${drag}</dt><dd>Look</dd></dl>`), drag).toBe(true);
    expect(says('<dl><dt>Drag</dt><dd>Throw</dd><dt>Mouse</dt><dd>Look</dd></dl>'), 'the look is the mouse').toBe(false);
    expect(says('<p>Drag the card to turn it over</p><p>Mouse to look</p>')).toBe(false);
    expect(says('<p>The dragon turns</p><p>Look at the view</p>')).toBe(false);
    expect(says('<button>Drag</button><button>Look</button>')).toBe(false);
  });
  it('an arrow in front of the name of a place is a button that leads there, not a key', () => {
    for (const text of ['← 福慧 0 闲游 地图 游记', '← Menu', '→ Map', '← 离池漫步', '← К пруду']) {
      const w = read(`<p>WASD to walk</p><button>${text}</button>`);
      expect(w.words, text).toEqual([]);
      expect(layoutOf('keys', { words: w })['right-stick-left'], text).toBeUndefined();
    }
    const all = read('<div><p>用 WASD 漫步 · F 切换视角 · L 打开游帖</p><span>福慧 0</span><button>闲游</button><button>地图</button><button> ← 离池漫步 </button></div>');
    expect(all.words.map((x) => x.code)).toEqual(['KeyF', 'KeyL']);
    expect(list('<p>WASD move · ↑ climb · ← roll left</p>')).toMatchObject({ ArrowUp: expect.any(String), ArrowLeft: 'roll' });
  });
  it('a tooltip about the page is no control of the game', () => {
    expect(layoutOf('keys', { words: read('<button title="Fullscreen (F)"></button><button title="Best lap (1:20)"></button>') })).toEqual(layoutOf('keys', { words: new KeyWords() }));
  });

  it('a line with dots or dashes between', () => {
    const fly = '<p>WSAD/QE — fly  ·  Mouse — aim  ·  Shift — boost  ·  Ctrl — brake<br>Space — fire  ·  F — torpedo  ·  T — cycle target  ·  R — nearest<br>B — barrier shield  ·  C — camera  ·  P / Esc — pause</p>';
    expect(list(fly)).toEqual({ ShiftLeft: 'boost', ControlLeft: 'brake', Space: 'fire', F: 'missile', T: 'target', R: 'other', B: 'shield', C: 'camera', P: 'pause' });
    expect(read(fly)).toMatchObject({ way: 'fly', roll: ['KeyQ', 'KeyE'], arrows: false });
    const foot = '<div>WASD move · SHIFT run · Mouse aim · Click shoot · R reload<br> 1-4 weapons · E buy/interact/revive · TAB scoreboard · ESC pause<br> F — KNIFE </div>';
    expect(list(foot)).toEqual({ ShiftLeft: 'sprint', Button0: 'fire', R: 'reload', E: 'use', Tab: 'none', F: 'melee' });
    expect(read(foot).way).toBe('walk');
    expect(list('<small>WASD drive · Space handbrake · V camera · F car · E interact · X punch · H horn · O photo · Esc pause</small>'))
      .toEqual({ Space: 'handbrake', V: 'camera', F: 'car', E: 'use', X: 'melee', H: 'horn', O: 'none' });
  });
  it('how a key is pressed is not what it is for, and a key on a button belongs to that button', () => {
    const w = read('<button><kbd>R</kbd><span></span></button><button>Jump</button><button><kbd>Shift</kbd> <span>180</span></button><button>Report a problem</button><div><span><b>Space</b> hold, then let go to jump</span><span><b>↓</b> brake</span><span><b>↑</b> gas</span><span><b>Shift</b> trick that suits the hill</span><span><b>Q</b> look back</span></div>');
    expect(['Space', 'ShiftLeft', 'KeyQ', 'KeyR'].map((c) => [w.actOf(c), w.labelOf(c)])).toEqual([['jump', 'Jump'], ['other', 'Trick that suits'], ['camera', 'Look back'], [undefined, undefined]]);
  });
  it('two keys with "or" between them do the same', () => {
    const w = read('<p><b>W A S D</b> walk &nbsp;·&nbsp; <b>Mouse</b> look · <b>E</b> or <b>click</b> use · <b>Shift</b> hurry · <b>Esc</b> pause</p>'.replaceAll('&nbsp;', ' '));
    expect(w.words.find((x) => x.code === 'KeyE')?.act).toBe('use');
  });
  it('a photo that the game waits for is a part of it, wherever else the page names it', () => {
    const line = '<p>WASD drive | SPACE boost | SHIFT drift | F probe | C photo | V cam</p>';
    expect(list(line)).toMatchObject({ C: 'none', V: 'camera' });
    expect(list('<div>C: Photo READY</div>' + line)).toMatchObject({ C: 'other', V: 'camera' });
    expect(list(line + '<div>C: Photo (12s)</div>')).toMatchObject({ C: 'other' });
  });
  it('"hold" beside a key says how to press it, not what it does', () => {
    const w = read('<div><div>Sprint</div><div><span>Shift</span></div><div>Crouch</div><div><span>C</span><span>/</span><span>Ctrl</span></div><div>Fire</div><div><span>LMB</span></div><div>Interact / Buy</div><div><span>F</span><span>hold</span></div><div>Knife</div><div><span>V</span></div><div>Build</div><div><span>hold</span><span>B</span></div><div>Reload</div><div><span>R</span></div><div>Pause</div><div><span>Esc</span></div></div>');
    expect(w.labelOf('KeyF')).toBe('Interact');
    expect(['KeyV', 'KeyB', 'KeyR'].map((k) => w.labelOf(k))).toEqual(['Knife', 'Build', 'Reload']);
  });
  it('one swims with the arrows; two keys beside "down / up" are one for each', () => {
    const w = read('<p><i><b>←</b><b>↑</b><b>↓</b><b>→</b></i>Swim <i><b>Q</b><b>E</b></i>Down / up <i><b>Shift</b></i>Faster <i><b>1</b>–<b>6</b></i>Viewpoints</p><p><i><b>T</b></i>Torch <i><b>Esc</b></i>Menu <i><b>M</b></i>Mute</p>');
    expect(w).toMatchObject({ way: 'walk', arrows: true, menus: true });
    expect(Object.fromEntries(w.words.map((x) => [x.code, x.act]))).toMatchObject({ KeyQ: 'down', KeyE: 'up', ShiftLeft: 'sprint', KeyT: 'light' });
    expect(list('<p><b>R</b><b>F</b> Up / down</p><p><b>WASD</b> Move</p>')).toMatchObject({ R: 'up', F: 'down' });
  });
  it('sentences', () => {
    expect(list('<p>Computer: WASD or arrow keys to move, mouse to aim, click to shoot, Q or right click to zoom in, R to reload, E to use, F for the flashlight, Shift to sprint, C to crouch, Space to jump and climb, G for a grenade.</p>'))
      .toEqual({ Button0: 'fire', Q: 'aim', R: 'reload', E: 'use', F: 'light', ShiftLeft: 'sprint', C: 'crouch', Space: 'jump', G: 'throw' });
    expect(list('<div>Hold <b>E</b> to revive <span>Survivor</span></div><div>Press T to chat</div>')).toEqual({ E: 'use', T: 'none' });
    expect(read('<div>Hold <b>E</b> to revive</div><p>Hold F to open</p><p>Press G to pick up</p>').words).toEqual([{ code: 'KeyE', act: 'use', held: true }, { code: 'KeyF', act: 'use', held: true, told: true }, { code: 'KeyG', act: 'use', told: true }]);
    expect(list('<div>Hold <kbd>Space</kbd> to hover, then tap <kbd>Shift</kbd> to fly.</div>'), 'a jetpack is no plane').not.toHaveProperty('way');
    expect(read('<div>Hold <kbd>Space</kbd> to hover, then tap <kbd>Shift</kbd> to fly.</div>').way).toBeNull();
  });
  it('lists, whichever comes first', () => {
    const want = { F: 'light', R: 'reload', ShiftLeft: 'sprint' };
    expect(list('<dl><div><dt>WASD</dt><dd>Move</dd></div><div><dt>F</dt><dd>Flashlight</dd></div><div><dt>R</dt><dd>Reload</dd></div><div><dt>Shift</dt><dd>Sprint</dd></div></dl>')).toEqual(want);
    expect(list('<div><span><kbd>F</kbd>Light</span><span><kbd>R</kbd>Reload</span><span><kbd>Shift</kbd>Run</span></div>')).toEqual(want);
    expect(list('<div><button>Flashlight <kbd>F</kbd></button><button>Reload <kbd>R</kbd></button><button>Sprint <kbd>Shift</kbd></button></div>')).toEqual(want);
    expect(list('<p>Controls</p><p><kbd>F</kbd> flashlight <kbd>R</kbd> reload <kbd>Shift</kbd> sprint</p>')).toEqual(want);
  });
  it('lists where the key comes last, in cells beside each other', () => {
    const rows = [['MOVE', 'WASD'], ['SPRINT', 'Shift'], ['FIRE', 'Mouse 1'], ['AIM', 'Mouse 2'], ['LOOK BACK', 'Mouse 4'], ['RELOAD', 'R'], ['USE', 'F']];
    const want = { ShiftLeft: 'sprint', Button0: 'fire', Button2: 'aim', R: 'reload', F: 'use' };
    const cells = rows.map(([does, key]) => `<span>${does}</span><b>${key}</b>`).join('');
    expect(list(`<div>${cells}</div>`)).toEqual(want);
    expect(list(`<h2>CONTROLS</h2>${cells}`), 'under a title').toEqual(want);
    expect(list(`<div>${rows.map(([does, key]) => `<b>${key}</b><span>${does}</span>`).join('')}</div>`), 'the other way round').toEqual(want);
    expect(list('<div><span>FIRE</span><b>Thumb wheel</b><span>AIM</span><b>Q</b><span>RELOAD</span><b>R</b></div>'), 'a key that nobody knows moves nothing').toEqual({ Q: 'aim', R: 'reload' });
  });
  it('a list that could be read both ways goes as the others of the page do', () => {
    const others = '<p><span>JUMP</span><b>Space</b></p><p><span>RELOAD</span><b>R</b></p>', both = '<p><span>FIRE</span><b>F</b><span>AIM</span><b>Q</b><span>RUN</span></p>';
    expect(list(others + both)).toMatchObject({ F: 'fire', Q: 'aim' });
    expect(read(others + both).words.find((w) => w.code === 'KeyF')).toMatchObject({ unsure: true });
  });
  it('an arrow that does something of its own beside the letters', () => {
    const words = read('<p>WASD fly the plane · ↑ Climb · ↓ Dive · Space fire</p>');
    expect(words.spareArrows.map((w) => w.code)).toEqual(['ArrowUp', 'ArrowDown']);
    expect(read('<p>← → steer · ↑ gas · ↓ brake · Space handbrake</p>').spareArrows).toEqual([]);
  });
  it('an arrow that shows the way, as a compass does, is no key', () => {
    const page = (more: string) => read(`<p><b>WASD</b> move · <b>F</b> light · <b>E</b> use</p><div><div><button>II</button></div><div><span>↑</span><span>${more}</span></div><button></button></div>`);
    for (const w of [page(''), page('48 m')]) {
      expect(w.spareArrows).toEqual([]);
      expect(layoutOf('keys', { words: w })['right-stick-up']).toBeUndefined();
    }
  });
  it('a race that a key starts again', () => {
    expect(list('<div><p><span>START RACE</span><b>R</b></p><p><span>BACK ON ROAD</span><b>B</b></p><p><span>CAMERA</span><i>Chase</i></p></div>')).toEqual({ R: 'again', B: 'respawn' });
  });
  it('letters that are no keys', () => {
    expect(list('<p>A new game for you. I run a shop.</p><h1>Squadron X</h1><div>RANK <b>S</b></div><p>Plan B: jump later</p>')).toEqual({});
  });
  it('a key in an element of its own and "or the right mouse button" after it', () => {
    expect(read('<p>Hold <kbd>Shift</kbd> or the right mouse button to focus and zoom.</p>').labelOf('ShiftLeft')).toBe('Focus and zoom');
    expect(list('<dl><dt><kbd>R</kbd> or left click</dt><dd>Reload</dd><dt><kbd>F</kbd></dt><dd>Flashlight</dd><dt><kbd>C</kbd></dt><dd>Crouch</dd></dl>')).toEqual({ R: 'reload', F: 'light', C: 'crouch' });
    expect(list('<p>Take the sword <b>or click</b> to run away</p>')).toEqual({});
  });
  it('when to press a key is not what it does', () => {
    expect(read('<p>Tap <kbd>Space</kbd> when the circle is green. When time slows, hold <kbd>Space</kbd>, then let go to take the salmon.</p>').words).toEqual([]);
  });
  it('a compass, buttons of a menu', () => {
    const keys = '<p><b>F</b> light</p><p><b>R</b> reload</p><p><b>G</b> grenade</p>';
    expect(list(keys + '<div><span>E</span><span>120</span><span>S</span></div><button>Levels <kbd>L</kbd></button><p>[ CLICK TO FLY ]</p>')).toEqual({ F: 'light', R: 'reload', G: 'throw' });
  });
  it('what was read before stays, and the same text says nothing new', () => {
    const w = new KeyWords();
    expect(w.read(dom('<p>Press E to use</p>'))).toBe(true);
    expect(w.read(dom('<p>Press E to use</p>'))).toBe(false);
    expect(w.read(dom('<p>Press R to reload</p>'))).toBe(true);
    expect(w.words.map((x) => x.act)).toEqual(['use', 'reload']);
  });
  it('a score beside a key is not its name for the moment', () => {
    const w = new KeyWords(), root = dom('<p><b>R</b> replay</p><p><b>F</b> light</p><p><b>G</b> grenade</p><p><b>C</b> crouch</p>');
    const says = (text: string) => { for (const el of root.children as unknown as Array<Record<string, unknown>>) Object.assign(el, { isConnected: true, textContent: text }); (root.childNodes[0]!.childNodes[1] as Text).data = text; w.readNow(); return w.now.get('KeyR'); };
    Object.assign(root, { children: root.childNodes });
    w.read(root);
    expect(['Watch it', '111 ms early', '+1 clean', 'Fly'].map(says)).toEqual(['Watch it', undefined, undefined, 'Fly']);
  });
  it('a score beside a key that only the scripts have named does not rename it for good', () => {
    const w = new KeyWords();
    w.readList([{ keys: 'R', does: 'Replay' }]);
    w.read(dom('<p><b>R</b> 92 ms early</p><p><b>F</b> light</p><p><b>Q</b> reload</p><p><b>C</b> crouch</p>'));
    expect(w.labelOf('KeyR')).toBe('Replay');
    w.read(dom('<p><b>G</b> 2 grenades to throw</p>'));
    expect(w.words.map((x) => x.code)).toContain('KeyG');
  });
  it('buttons stay where they are, whatever a game shows about its keys while it is played', () => {
    const w = new KeyWords();
    w.readList(pairsIn('k=[[`Mouse`,`Look and steer`],[`[W]`,`Flap (hold)`],[`[S]`,`Brake`],[`[A] [D]`,`Bank hard`],[`[Shift] or right mouse`,`Focus`],[`[Space] or left click`,`Tap to dive. Hold, let go to strike`],[`[E]`,`Perch`],[`[Q]`,`Sense`],[`[F]`,`Call`],[`[K]`,`Skills`],[`[V]`,`Camera`],[`[R]`,`Replay`]]'));
    const layout = () => layoutOf('keys', { flies: true, cursor: true, words: w }), names = () => ['ShiftLeft', 'Button2', 'Space', 'Button0', 'KeyE', 'KeyQ', 'KeyF', 'KeyK', 'KeyV', 'KeyR'].map((c) => [c, w.labelOf(c)].join(' ')), was = layout(), named = names();
    const k = (n: string) => `<kbd>${n}</kbd>`, row = (keys: string, does: string) => `<dt>${keys}</dt><dd>${does}</dd>`;
    for (const html of [
      `<div><i>Flying</i><span>Sense ${k('Q')}</span></div><button>Skills <b>0</b> ${k('K')}</button><button>${k('Esc')}</button>`,
      `<p>Move the mouse to look and steer. Hold ${k('W')} to flap and climb.</p>`,
      `<div>${k('E')}<b>Perch</b></div>`, `<div>${k('W')}<b>Take off</b></div>`,
      `<p>Hold ${k('Shift')} or the right mouse button to focus and zoom.</p>`,
      `<p>Tap ${k('Space')} when the circle is green. When time slows, hold ${k('Space')}, then let go when the circle is green again to take the salmon.</p>`,
      `<p>Every catch feeds you. Branch marks show where you can land. Press ${k('E')} when one is green.</p>`,
      `<p>Press ${k('Q')} to sense what is hidden. Press ${k('F')} to call.</p>`,
      `<button><i>Clean</i> +1 <small>124 ms early</small>${k('R')}</button>`,
      `<h3>Controls</h3><dl>${row('Mouse', 'Look and steer')}${row(k('W'), 'Flap (hold)')}${row(k('S'), 'Brake')}${row(`${k('A')} ${k('D')}`, 'Bank hard')}${row(`${k('Shift')} or right mouse`, 'Focus')}${row(`${k('Space')} or left click`, 'Tap to dive. Hold, let go to strike')}${row(k('E'), 'Perch')}${row(k('Q'), 'Sense')}${row(k('F'), 'Call')}${row(k('K'), 'Skills')}${row(k('V'), 'Camera')}${row(k('R'), 'Replay')}</dl>`,
    ]) { w.read(dom(html)); expect(layout(), html).toEqual(was); }
    expect(names()).toEqual(named);
  });
});

it('a wide gap between two keys with colons ends what the first one does', () => {
  const w = read('<div><span>W / S: loop \u00a0 A / D: turn</span><span>Shift: boost \u00a0 C: brake for tight turns</span><span>Space / click: fire \u00a0 P: pause</span></div>');
  expect(w.labelOf('ShiftLeft')).toBe('Boost');
  expect(w.labelOf('KeyC')).toBe('Brake for tight');
});

it('one key to hover and land: it flies, and both triggers boost; who also jumps is on foot', () => {
  const help = '<div><span><kbd>Space</kbd> boost</span><span><kbd>Shift</kbd> hover and land</span><span><kbd>Tab</kbd> map</span></div>';
  const w = read(help);
  expect(w.way).toBe('fly');
  expect(layoutOf('keys', { words: w, flies: true })).toMatchObject({ 'right-trigger': 'Space', 'left-trigger': 'Space' });
  expect(read(help.replace('map', 'jump')).way).not.toBe('fly');
  expect(read(help.replace('hover and land', 'land mines')).way).not.toBe('fly');
});

it('a page that flies and walks: a click for the map leaves the trigger to the boost', () => {
  const w = read('<div><div><span><b>Space</b> boost</span><span><b>Shift</b> hover and land</span><span><b>Tab</b> map</span><span><b>C</b> film camera</span></div><div><span><b>Shift</b> land</span><span><b>Mouse or arrows</b> run</span><span><b>Shift</b> sprint</span><span><b>Space</b> take off</span></div><ul><li><span>Your pin. <span>Click</span> the map to move it</span></li></ul></div>');
  expect(layoutOf('keys', { words: w, flies: true, cursor: true })).toMatchObject({ 'left-trigger': 'Space', 'right-trigger': 'Space+Button0' });
  expect(layoutOf('keys', { words: w, flies: true, cursor: true, menu: true })['right-trigger']).toBe('Button0');
  expect(layoutOf('keys', { words: w, flies: true })).toMatchObject({ 'left-trigger': 'Space', 'right-trigger': 'Space' }); // a click does nothing there that anybody knows of
});

it('a key that does one thing in the air and another on the ground keeps the name that was shown last, also when the line has faded', () => {
  const root = dom('<p><b>Shift</b> hover and land</p><p><b>Shift</b> sprint</p>'), [air, ground] = root.childNodes as unknown as Array<Record<string, unknown> & { childNodes: object[]; on: boolean }>;
  for (const line of [air!, ground!]) for (const el of [line, ...line.childNodes]) Object.assign(el, { isConnected: true, textContent: 'Shift', childElementCount: 1, checkVisibility: () => line.on });
  const w = new KeyWords(), show = (a: boolean, g: boolean) => { air!.on = a; ground!.on = g; w.readNow(); return w.now.get('ShiftLeft') ?? w.labelOf('ShiftLeft'); };
  air!.on = true; ground!.on = false;
  w.read(root);
  expect([show(false, false), show(false, true), show(false, false), show(true, false), show(false, false)]).toEqual(['Hover and land', 'Sprint', 'Sprint', 'Hover and land', 'Hover and land']);
});

it('a letter together with Shift is a key of its own', () => {
  expect(codesOf('⇧T')).toEqual(['Shift:KeyT']);
  expect(codesOf('Shift+T')).toEqual(['Shift:KeyT']);
  expect(codesOf('⇧')).toEqual(['ShiftLeft']);
  expect(codesOf('Shift + W')).toEqual(['ShiftLeft', 'KeyW']);
  expect(onlyKeys('⇧/')).toBe(false);
  const w = read('<p><code>A</code> <code>D</code> lean · hold <code>⇧</code> for speed · <code>⇧T</code> turbo · <code>⇧H</code> hover and open the doors · <code>⇧F</code> drone (then <code>W</code><code>A</code><code>S</code><code>D</code> fly it)</p><button title="Hover (⇧H)"></button><button title="Turbo (⇧T)"></button><button title="Map (M)"></button>');
  expect(w.actOf('Shift:KeyT')).toBe('boost');
  expect(w.labelOf('Shift:KeyT')).toBe('Turbo');
  expect(w.actOf('KeyT')).toBeUndefined();
  expect(w.actOf('KeyM')).toBe('map');
});

it('a bracket that does not end is no part of the name', () => {
  expect(labelFrom('drone (then')).toBe('Drone');
  expect(labelFrom('drone (free) view')).toBe('Drone view');
});

it('a caption with a colon is about the keys after it, what stands before the dot is about the key before', () => {
  // The page has other lists as well, in which the key comes last.
  const others = ['Crouch', 'Reload', 'Jump'].map((t, i) => `<div><span>${t}</span><kbd>${'XRT'[i]}</kbd></div>`).join('');
  const w = read(others + '<div><span><kbd>C</kbd> camera · <kbd>N</kbd> sound · <kbd>Esc</kbd> menu · manual gearbox: <kbd>Q</kbd> <kbd>E</kbd> · <kbd>Space</kbd> handbrake</span></div>');
  expect(w.pauseKey, 'Escape').toBe(null);
  expect(w.words.filter((x) => x.act === 'pause')).toEqual([]);
  expect(w.words.find((x) => x.code === 'Space')?.act).toBe('handbrake');
});

describe('a bird', () => {
  const row = (k: string, does: string) => `<div><kbd>${k}</kbd><span>${does}</span></div>`;
  it('flaps its wings with W, and that is said beside the stick', () => {
    const w = read(row('Mouse', 'Look and steer') + row('[W]', 'Flap (hold)') + row('[S]', 'Brake') + row('[E]', 'Perch') + row('[F]', 'Call') + row('[Shift]', 'Boost') + row('[C]', 'Camera') + row('[R]', 'Reload'));
    expect(w.ahead).toEqual({ up: 'Flap', down: 'Brake' });
    expect(read(row('W', 'Forward') + row('S', 'Back') + row('Shift', 'Sprint') + row('C', 'Crouch') + row('R', 'Reload')).ahead).toEqual({});
    expect(read(row('W', 'Throttle') + row('S', 'Brake') + row('Space', 'Handbrake')).ahead.up).toBeUndefined();
  });
  it('how a key is pressed is no name for it', () => expect(read('<p>Tap <kbd>Space</kbd> when the circle is green.</p>').labelOf('Space')).toBeUndefined());
});

describe('the line under a menu', () => {
  const key = (k: string, does: string) => `<span><kbd>[${k}]</kbd> ${does}</span>`;
  it('says what the keys do in that menu, and the game has its own beside it', () => {
    const w = read('<footer>' + key('←→', 'CAR') + key('↑↓', 'TRACK') + key('F', 'FREE RUN') + key('ENTER', 'START') + key('ESC', 'GARAGE')
      + '<span><kbd>[WASD]</kbd> DRIVE <kbd>[SPACE]</kbd> HANDBRAKE <kbd>[SHIFT]</kbd> BOOST <kbd>[ESC]</kbd> MENU</span></footer>');
    expect(String(w)).toBe('drive: Space handbrake, ShiftLeft boost');
    expect(w.labelOf('KeyF')).toBeUndefined();
    expect(list('<p>↑↓ select · R random · Enter confirm · Esc back</p>')).toEqual({});
  });
  it('nor does a choice in a menu say it in its tooltip', () => {
    expect(list('<button role="radio" title="No laps, no finish (F)">FREE RUN</button>')).toEqual({});
  });
  it('is no list of the game with Enter and Escape in it', () => {
    expect(list('<div>' + key('F', 'Lights') + key('Enter', 'Chat') + key('Esc', 'Pause') + '</div>')).toMatchObject({ F: 'light' });
    expect(list('<div>' + key('WASD', 'Move') + key('F', 'Lights') + key('Enter', 'Chat') + key('Esc', 'Leave') + '</div>')).toMatchObject({ F: 'light' });
  });
});

describe('a flight simulator', () => {
  const row = (keys: string, does: string) => `<div><span>${keys}</span><span>${does}</span></div>`;
  it('has pairs of arrows for pitch and roll, and letters for the throttle and the rudder', () => {
    const w = read(row('Mouse', 'Steer (aim to fly)') + row('↑ / ↓', 'Pitch (climb / dive)') + row('← / →', 'Roll (bank)') + row('Z / S', 'Throttle up / down') + row('Q / D', 'Rudder (yaw)') + row('F / G', 'Flaps down / up') + row('Esc', 'Pause'));
    expect(String(w)).toBe('fly (arrows), roll KeyQ/KeyD: KeyZ faster, KeyS slower, KeyF gear');
    expect(layoutOf('keys', { flies: true, arrows: w.arrows, words: w })).toMatchObject({ 'left-stick-up': 'ArrowUp', 'left-stick-down': 'ArrowDown', 'left-stick-left': 'ArrowLeft', 'left-stick-right': 'ArrowRight', 'left-trigger': 'KeyZ', 'left-grip': 'KeyS', 'right-stick-left': 'KeyQ', 'right-stick-right': 'KeyD' });
  });
  it('W and S for the throttle, A and D for the rudder stay what moves it', () => expect(String(read(row('W / S', 'Throttle up / down') + row('A / D', 'Rudder (yaw)')))).toBe('fly: '));
});

it('a long text without keys is read at once', () => {
  const t = performance.now();
  read(`<div>${'A line of a story. '.repeat(100)} · ${'Another line of it, '.repeat(100)}</div>`);
  expect(performance.now() - t).toBeLessThan(1000);
});

describe('one thing at each side', () => {
  const flippers = [{ keys: 'A', does: 'Left flipper' }, { keys: 'D', does: 'Right flipper' }];
  it('is found in the scripts, with the first key of each', () => {
    expect(sidesIn('X(K,{w:9,title:"Left flipper",copy:"A · ← · left Shift"}),X(K,{title:"Right flipper",copy:"D · → · right Shift"}),X(K,{title:"Plunger",copy:"Hold to pull"})')).toEqual(flippers);
    expect(sidesIn('{title:"Left side",copy:"Nothing of a key"}')).toEqual([]);
  });
  it('is on the triggers, and the page is not said to drive or to walk for it', () => {
    const words = new KeyWords();
    words.readList(flippers);
    expect(words.sides).toEqual({ name: 'flipper', left: 'KeyA', right: 'KeyD' });
    expect(words.way).toBe(null);
    expect(layoutOf('keys', { words })).toMatchObject({ 'left-trigger': 'KeyA', 'right-trigger': 'KeyD' });
  });
  it('a way to go or to look is none, and one side alone changes nothing', () => {
    for (const does of ['turn', 'move', 'strafe', 'lean', 'arrow', 'click']) { const w = new KeyWords(); w.readList([{ keys: 'A', does: `Left ${does}` }, { keys: 'D', does: `Right ${does}` }]); expect(w.sides, does).toBe(null); }
    const words = new KeyWords();
    words.readList(flippers.slice(0, 1));
    expect(layoutOf('keys', { words })['right-trigger']).toBe('Button0+KeyW');
  });
});

it('a list for the help of a page says itself what is a key', () => {
  const list = 'v=[{keys:["Enter"],text:"Start a new game (attract screen)"},{keys:["Space"],text:"Shake the table (frees a stuck ball)"},{keys:["Esc"],text:"Settings · pause"},{keys:["N"],text:"Next track"},{keys:["id"],text:"no key"}]';
  expect(keyedIn(list)).toEqual([{ keys: 'Enter', does: 'Start a new game' }, { keys: 'Space', does: 'Shake the table' }, { keys: 'Esc', does: 'Settings · pause' }, { keys: 'N', does: 'Next track' }]);
  expect(keyedIn('{keys:["Space"],text:"Jump"}'), 'one is no list').toEqual([]);
});

it('a page that waits for a key before it begins gets it from A, for as long as it asks', () => {
  const words = read('<p>PRESS ENTER TO START</p>');
  expect(words.asks).toBe('Enter');
  expect(layoutOf('keys', { words }).a).toBe('Enter');
  const sign = read('<p>press <kbd>enter</kbd> to start</p><p>created by <button>Somebody</button> © 2026</p>');
  expect(sign.asks).toBe('Enter');
  expect(layoutOf('keys', { words: sign }).a).toBe('Enter');
  expect(list('<p>Press <kbd>E</kbd> to open doors</p><p><kbd>Q</kbd> Drop</p>')).toEqual(list('<p>Press E to open doors</p><p>Q Drop</p>'));
  words.read(dom('<p>Ball 1</p>'));
  expect(words.asks).toBe(null);
  expect(layoutOf('keys', { words }).a).not.toBe('Enter');
});
it('where A and D adjust the aim nobody walks or drives: the trigger only clicks', () => {
  const words = read('<dl><dt>Keyboard</dt><dd>Hold/release Space to shoot. A/D or ←/→ adjusts aim. Q/E raises or lowers the cue.</dd></dl>');
  expect([words.way, words.swings]).toEqual([null, true]);
  const keys = layoutOf('keys', { words });
  expect(keys).toMatchObject({ 'right-trigger': 'Button0', 'left-stick-left': 'KeyA' });
  expect(keys).not.toHaveProperty('left-trigger', 'KeyS');
  expect(layoutOf('keys', { words: read('<p>←/→ aim · Space shoot</p>') })['left-stick-left']).toBe('KeyA');
  for (const html of ['<p>WASD move · A/D aim</p>', '<p>A/D aim</p><p>WASD drive</p>', '<p>WASD aim</p>']) expect(read(html).swings, html).toBe(false);
});

it('a row of a list may tell of two keys at once, each with its own', () => {
  const row = (does: string, keys: string) => `<div class="row"><span>${does}</span><b>${keys}</b></div>`;
  const w = read('<h2>Controls</h2>' + row('Move  /  Sprint', 'W A S D  /  Shift') + row('Look  /  Focus', 'Mouse  /  Right click') + row('Fire  /  Reload', 'Left click  /  R')
    + row('Interact  /  First aid', 'E  /  H') + row('Flashlight  /  Objective', 'F  /  Tab') + row('Quick turn  /  Pause', 'Q  /  Esc') + row('Mission map', 'M'));
  for (const [act, code] of [['use', 'KeyE'], ['heal', 'KeyH'], ['reload', 'KeyR'], ['sprint', 'ShiftLeft'], ['light', 'KeyF'], ['map', 'KeyM']] as const) expect(w.codeOf(act), act).toBe(code);
  expect(w.labelOf('KeyH')).toBe('First aid');
  // the same rows in the page's scripts, when what it shows has already told of E
  const w2 = read('<p>Press E to use</p>');
  w2.readList([{ keys: 'W A S D  /  Shift', does: 'Move  /  Sprint' }, { keys: 'E  /  H', does: 'Interact  /  First aid' }, { keys: 'Left click  /  R', does: 'Fire  /  Reload' }, { keys: 'F / T', does: 'Look around' }]);
  for (const [act, code] of [['use', 'KeyE'], ['heal', 'KeyH'], ['reload', 'KeyR'], ['sprint', 'ShiftLeft'], ['fire', 'Button0']] as const) expect(w2.codeOf(act), act).toBe(code);
  const one = read(row('Jump  /  Double jump', 'Space  /  J') + row('Reload', 'R'));
  expect(one.codeOf('jump')).toBe('Space');
});

it('the keys may stand first, and in small letters what they do', () => {
  const row = (keys: string, does: string) => `<p><kbd>${keys}</kbd> ${does}</p>`;
  const w = read(row('W A S D', 'Move') + row('MOUSE', 'Look') + row('LMB / RMB', 'Fire / aim') + row('R', 'Reload') + row('SHIFT / C', 'Sprint / crouch') + row('SPACE', 'Jump') + row('Q', 'Heal'));
  for (const [act, code] of [['aim', 'Button2'], ['fire', 'Button0'], ['sprint', 'ShiftLeft'], ['crouch', 'KeyC'], ['heal', 'KeyQ']] as const) expect(w.codeOf(act), act).toBe(code);
});

it('a letter on a button for fingers has nothing to do with what the button beside it says', () => {
  const touch = '<div><button>FIRE</button><button>AIM</button><button>R</button><button>+</button></div>';
  expect(read(touch).words).toEqual([]);
  expect(read(touch + '<div><div><b>LMB / RMB</b> Fire / aim</div><div><b>R</b> Reload</div><div><b>Shift / C</b> Sprint / crouch</div></div>').codeOf('reload')).toBe('KeyR');
  expect(list('<div><button>R</button> Reload</div>')).toEqual({ R: 'reload' });
  expect(list('<div><button>R</button><span>Reload</span></div>')).toEqual({ R: 'reload' });
});

it('a key with a name of its own in the list, and a sentence in play that wants it held', () => {
  const row = (k: string, does: string) => `<span><b>${k}</b>${does}</span>`;
  const keys = `<div>${row('WASD', 'move')}${row('Mouse', 'aim and fire')}${row('Q', 'stop the storm')}${row('R', 'reload')}${row('Shift', 'sprint')}${row('Space', 'jump')}${row('C', 'crouch')}</div>`, play = '<div><i></i><span>Hold Q to stop the storm</span></div>';
  for (const parts of [[keys + play], [keys, play], [play, keys]]) {
    const w = new KeyWords();
    for (const part of parts) w.read(dom(part));
    expect(w.words.find((k) => k.code === 'KeyQ'), parts.join(', then ')).toMatchObject({ act: 'other', held: true });
  }
  expect(read(keys).words.find((w) => w.code === 'KeyQ')).not.toHaveProperty('held');
});

describe('a city to walk in, where one can fly too', () => {
  const keys = `b=[["On foot",["W A S D","Move"],["Mouse","Look"],["Shift","Sprint"],["Space","Jump / vault"],["F / Enter","Enter vehicle"],["R","Reload"]],["Flight",["W / S","Throttle"],["A / D","Bank"],["Space / Ctrl","Climb / descend"],["L","Lights"]]]`;
  const pad = `p.pad?[["On foot",["LS","Move"],["RS","Look"],["LS press","Sprint"],["A","Jump"],["Y","Enter vehicle"],["X","Interact"]],["Flight",["RT / LT","Throttle / brake"],["A","Climb"],["← / →","Hold / lights"]]]:0;`;
  it('is walked in, and only a list without a jump is an aircraft', () => {
    const w = new KeyWords();
    w.readList(pairsIn(keys));
    expect(w.way).toBe('walk');
    const plane = new KeyWords();
    plane.readList(pairsIn(keys.replace('Jump / vault', 'Air brake')));
    expect(plane.way).toBe('fly');
  });
  it('the buttons of its gamepad are not the keys of the same letter', () => {
    const w = new KeyWords();
    w.readList(pairsIn(pad + ' '.repeat(1000) + keys));
    expect(w.codeOf('car')).toBe('KeyF');
    expect(w.words.map((x) => x.code)).not.toEqual(expect.arrayContaining(['KeyY']));
    expect(w.words.some((x) => /^(?:KeyA|KeyX|KeyY|Arrow)/.test(x.code))).toBe(false);
  });
});

it('a name that is cut short leaves no word that waits for the next one', () => {
  expect(labelFrom('Return to the first arch')).toBe('Return to first arch');
  expect(labelFrom('Return to the first arch of the reef')).toBe('Return');
  expect(labelFrom('moves the manta’s shelf')).toBe('Moves manta’s shelf');
  expect(labelFrom('moves the manta’s wide shelf')).toBe('Moves');
  expect(labelFrom('Sing to invite your companions')).toBe('Sing');
  expect(labelFrom('Go to garage and sell the car')).toBe('Go to garage');
  expect(labelFrom('Show or hide this long guide')).toBe('Show or hide');
  expect(labelFrom('Flare and hold still')).toBe('Flare and hold still');
});

it('two arrows with "rise or dive" beside them are one for each', () => {
  const swim = (does: string) => read(`<dl><dt><kbd>W</kbd></dt><dd>Swim or glide forward</dd><dt><kbd>A</kbd><kbd>D</kbd></dt><dd>Bank left or right</dd><dt><kbd>↑</kbd><kbd>↓</kbd></dt><dd>${does}</dd><dt><kbd>Shift</kbd></dt><dd>Sprint</dd></dl>`);
  expect(layoutOf('keys', { words: swim('Rise or dive') })).toMatchObject({ 'right-stick-up': 'ArrowUp', 'right-stick-down': 'ArrowDown' });
  expect(swim('Dive or rise').words).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'ArrowUp', act: 'down' }), expect.objectContaining({ code: 'ArrowDown', act: 'up' })]));
});
