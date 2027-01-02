// The page around a test scene: HTML interface over the canvas, and what the tests want to know.

export interface PageState { frames: number; connected: number; pressed: number[]; axes: number[]; events: string[]; loading?: boolean; portrait?: boolean; /** it draws its scene without its pipeline, to get the shaders ready */ warming?: boolean; /** its finished picture goes elsewhere than to the screen */ astray?: boolean; /** it waits for its start: only a small picture on the side is drawn */ waits?: boolean; worlds?: number; /** how often it drew what its river shows */ reflected?: number; prepare?: () => void; trail?: (much: number) => void; close?: () => void; story?: (on: boolean) => void; shop?(): void; pauseLoop?(): void; /** it stops its loop and has only half of a new pipeline and world, until it is told `false` */ rebuild?(on: boolean): void }

export function mountPage(params: URLSearchParams): PageState {
  // Cyan blocks are easy to find in a screenshot. The menu is in the middle, the HUD in the corner.
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:40px monospace;color:#0ff';
  const place = (css: string, text: string, className = '') => {
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;' + css;
    el.className = className;
    el.textContent = text;
    ui.append(el);
  };
  if (params.get('ui') === 'menu') {
    place('left:560px;top:300px', '██████', 'selected');
    place('left:560px;top:400px;opacity:.2', 'fading');
    place('left:560px;top:450px;width:100px;height:0;overflow:hidden', 'clipped');
    place('left:560px;top:500px;display:none', 'hidden');
  }
  if (params.get('ui') === 'hud') place('left:300px;top:200px', '██████');
  if (params.get('ui') === 'drawings') {
    // A ring whose colour is in the page's styles, a bar that is an element with a colour, and a shade over all of the window.
    document.head.append(Object.assign(document.createElement('style'), { textContent: '.gauge{position:fixed;left:300px;top:200px;width:120px;height:120px;pointer-events:none}.gauge .ring{fill:none;stroke:#0ff;stroke-width:16}' }));
    document.body.insertAdjacentHTML('beforeend', '<svg class="gauge" viewBox="0 0 100 100"><defs><circle r="50" fill="#0ff"/></defs><circle class="ring" cx="50" cy="50" r="40"/></svg>'
      + '<div style="position:fixed;left:800px;top:220px;width:200px;height:30px;pointer-events:none"><i style="display:block;height:100%;background:#0ff;transform-origin:0 0;transform:scaleX(.5)"></i></div>'
      + '<div style="position:fixed;inset:0;background:#f0f;opacity:.6;z-index:-1;pointer-events:none"></div>');
  }
  if (params.get('ui') === 'dash') {
    // A dashboard that is a picture, with a hand that turns, and a picture under the game that nobody sees. The emulator puts the game over the page: so high up.
    const image = (color: string) => { const c = Object.assign(document.createElement('canvas'), { width: 64, height: 32 }), g = c.getContext('2d')!; g.fillStyle = color; g.fillRect(0, 0, 64, 32); return c.toDataURL(); };
    document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;left:440px;bottom:80px;width:400px;height:160px;pointer-events:none;z-index:1000"><img src="${image('#0ff')}" style="width:100%;height:100%;display:block">`
      + '<b class="hand" style="position:absolute;left:150px;bottom:20px;width:16px;height:120px;background:#ff0;transform-origin:50% 100%;transform:rotate(60deg)"></b></div>'
      + `<img src="${image('#f0f')}" style="position:fixed;left:200px;top:100px;width:300px;height:200px;z-index:-1;pointer-events:none">`);
  }
  if (params.get('ui') === 'canvas') {
    // A HUD on a canvas over the whole window, and a picture behind everything that is not one.
    for (const hud of [false, true]) {
      const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
      Object.assign(c, { width: innerWidth, height: innerHeight });
      c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:' + (hud ? 1 : -1);
      ctx.fillStyle = hud ? '#0ff' : '#f0f';
      if (hud) ctx.fillRect(300, 200, 150, 40); else ctx.fillRect(0, 0, c.width, c.height);
      Object.assign(c, { __reactFiber$test: { stateNode: c } }); // as React does
      document.body.append(c);
    }
  }
  if (params.get('ui') === 'eye-hud') {
    // It is made as large as the window is said to be, and its letters are not.
    const c = document.createElement('canvas'), ctx = c.getContext('2d')!, fine = params.has('dpr');
    let [w, h, k] = [0, 0, 1];
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
    const size = () => { [w, h, k] = [innerWidth, innerHeight, fine ? Math.min(devicePixelRatio, 2) : 1]; Object.assign(c, { id: 'eye-hud', width: Math.round(w * k), height: Math.round(h * k) }); };
    size();
    addEventListener('resize', size);
    const draw = () => {
      requestAnimationFrame(draw);
      if (fine) ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0ff';
      ctx.fillRect(20, h - 50, 60, 30);
      ctx.font = '6px monospace';
      ctx.fillText('SPEED', 20, h - 52);
    };
    draw();
    document.body.append(c);
  }
  if (params.get('ui') === 'window-hud') {
    // Its canvas gets a size when the window changes, and everything on it goes by the window as it is in the frame. The edges are dark.
    const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
    const size = () => { Object.assign(c, { width: innerWidth, height: innerHeight }); ctx.fillStyle = '#0ff'; ctx.fillRect(0, innerHeight - 40, innerWidth, 40); };
    size();
    addEventListener('resize', size);
    const draw = () => {
      requestAnimationFrame(draw);
      const [w, h] = [innerWidth, innerHeight], edges = ctx.createRadialGradient(w / 2, h / 2, h * 0.24, w / 2, h / 2, Math.hypot(w, h) / 2);
      ctx.clearRect(0, 0, w, h);
      edges.addColorStop(0, '#08131c00');
      edges.addColorStop(1, '#010710ab');
      ctx.fillStyle = edges;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0ff';
      ctx.fillRect(20, h - 50, 60, 30);
      ctx.fillRect(w - 80, 20, 60, 30);
    };
    draw();
    document.body.append(c);
  }
  if (params.get('ui') === 'picture') {
    // A menu with a picture behind it, over the game.
    const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
    Object.assign(c, { width: 64, height: 36 });
    ctx.fillStyle = '#0ff';
    ctx.fillRect(0, 0, 64, 36);
    const menu = document.createElement('div');
    menu.style.cssText = `position:fixed;inset:0;z-index:1000;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,0)),url(${c.toDataURL()}) center/cover`;
    menu.innerHTML = '<button style="position:absolute;left:500px;top:300px">Start</button>';
    document.body.append(menu);
  }
  if (params.get('ui') === 'sparks') {
    // A menu with something moving behind it, on a canvas over the game.
    const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
    Object.assign(c, { width: innerWidth, height: innerHeight });
    c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:999';
    const w = window as unknown as { __pageCanvas: HTMLCanvasElement; __color?: string };
    w.__pageCanvas = c;
    const draw = (t: number) => {
      requestAnimationFrame(draw);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = w.__color ?? '#0ff';
      ctx.fillRect(300 + (t / 50) % 20, 200, 150, 40);
    };
    draw(0);
    const menu = document.createElement('div');
    menu.style.cssText = 'position:fixed;inset:0;z-index:1000';
    menu.innerHTML = '<button style="position:absolute;left:500px;top:300px">Start</button>';
    document.body.append(c, menu);
  }
  // The game draws its menu itself, and has buttons over it that only a label names: `named` in a column, `broad` two large ones, `icons` the small ones of a HUD.
  const drawn = ({ named: [[60, 115, 310, 90], [60, 290, 420, 90], [60, 410, 420, 90]], broad: [[80, 250, 410, 360], [815, 250, 430, 350]], icons: [[20, 100, 48, 48], [20, 160, 48, 48], [20, 220, 48, 48], [20, 280, 48, 48]] } as Record<string, number[][]>)[params.get('ui') ?? ''];
  drawn?.forEach(([x, y, w, h], i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', ['Solo', 'Garage', 'Settings', 'Mute'][i]!);
    b.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:1000;background:none;border:0;cursor:pointer`;
    document.body.append(b);
  });
  if (params.get('ui') === 'column') {
    // The same list right on the game, without a sheet.
    document.body.insertAdjacentHTML('beforeend', ['Manual', 'Assisted', 'Trail select', 'Leaderboard'].map((t, i) => `<button style="position:fixed;z-index:1000;left:108px;top:${200 + i * 84}px;width:330px;height:${i < 2 ? 80 : 40}px">${t}</button>`).join(''));
  }
  if (params.get('ui') === 'list' || params.get('ui') === 'tools') {
    // list: a sheet over the game that nobody sees, with things to buy at its side; tools: the same with small buttons in a row, as during play.
    const menu = document.createElement('div'), rows = params.get('ui') === 'list';
    menu.style.cssText = 'position:fixed;inset:0;z-index:1000';
    menu.innerHTML = ['Carbine', 'Shotgun', 'Pistol'].map((t, i) => `<button style="position:absolute;${rows ? `right:20px;top:${80 + i * 80}px;width:380px;height:70px` : `right:${20 + i * 90}px;top:10px;width:80px;height:30px`}">${t}</button>`).join('');
    document.body.append(menu);
  }
  if (params.get('ui') === 'map') {
    // A map of the city over the game, on a canvas. While it is there the page does not ask for a gamepad, and Escape closes it.
    const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
    Object.assign(c, { width: innerWidth, height: innerHeight, hidden: true, id: 'map' });
    c.style.cssText = 'position:fixed;inset:0;z-index:1000;background:#050d18ee;cursor:crosshair';
    ctx.fillStyle = '#0ff';
    ctx.fillRect(500, 300, 150, 40);
    c.addEventListener('pointerdown', (e) => { state.events.push(`map ${Math.round(e.clientX / 50)} ${Math.round(e.clientY / 50)}`); });
    addEventListener('keydown', (e) => { if (e.code === 'Escape') c.hidden = true; });
    document.body.append(Object.assign(document.createElement('style'), { textContent: '#map[hidden]{' + (params.has('faded') ? 'display:block;opacity:0;pointer-events:none}' : 'display:none}') }), c);
  }
  if (params.get('ui') === 'result') {
    // The run is over: a panel in the corner. The buttons at the bottom have been there all the time.
    document.body.insertAdjacentHTML('beforeend', `<div id="result" hidden style="position:fixed;right:18px;top:18px;z-index:1000;width:330px;background:#0d1012e0"><p>Co-driver anxiety</p><b>87</b><p>He got out and walked home</p><button style="width:200px;height:46px">Again, Samir</button></div>
      <nav style="position:fixed;left:18px;bottom:18px;z-index:1000;background:#0d1012e0"><button>Repair</button><button>Camera</button><button>Restart</button></nav>`);
  }
  if (params.get('ui') === 'form') {
    // A menu that knows only the mouse. Above the emulator, which covers the page with its own layer.
    ui.style.zIndex = '1000';
    ui.insertAdjacentHTML('beforeend', `<div role="menu" style="position:absolute;left:400px;top:200px;pointer-events:auto;font-size:24px">
      <p aria-selected="true">Menu</p>
      <button id="start" style="width:300px;height:60px">Start</button><br><br>
      <select id="level" style="width:300px;height:50px"><option>Easy<option>Normal<option>Hard</select><br><br>
      <input id="volume" type="range" min="0" max="100" value="50" style="width:300px;height:40px">
      <div id="list" style="height:60px;width:300px;overflow:auto"><div style="height:400px">Long list</div></div></div>`);
  }
  document.body.append(ui);

  const state: PageState = { frames: 0, connected: 0, pressed: [], axes: [], events: [] };
  for (const type of ['click', 'change'] as const) {
    addEventListener(type, (e) => { state.events.push(type + ' ' + ((e.target as HTMLElement).id || (e.target as HTMLElement).localName)); });
  }
  Object.assign(window, { __fixture: state });
  addEventListener('gamepadconnected', () => { state.connected++; });
  return state;
}

export function readPad(state: PageState, onlyKeys = false): void {
  const pad = navigator.getGamepads()[0];
  if (onlyKeys) { // it knows no pause on a gamepad
    state.pressed = pad ? [0, 1, 7].filter((i) => pad.buttons[i]!.pressed) : [];
    state.axes = pad ? [...pad.axes] : [];
    return;
  }
  state.pressed = pad ? pad.buttons.flatMap((b, i) => (b.pressed ? [i] : [])) : [];
  state.axes = pad ? [...pad.axes] : [];
}

/** `?loads=stars | nothing`: until START is pressed there is not one mesh in the world, only points or nothing at all, and a menu right over the picture. */
export function mountTitle(params: URLSearchParams, start: () => void): boolean {
  if (!params.get('loads')) return false;
  document.body.insertAdjacentHTML('beforeend', '<div id="title" style="position:fixed;inset:0;z-index:150;display:flex;flex-direction:column;align-items:center;justify-content:center;font:40px monospace;color:#fff">'
    + '<h1 style="background:linear-gradient(#f80,#fff);-webkit-background-clip:text;background-clip:text;color:transparent">STARS</h1><p>Find the way home</p>'
    + '<button id="begin" style="font:inherit;padding:24px 120px;border:0;background:#0ff;color:#000">START</button></div>');
  document.querySelector('#begin')!.addEventListener('click', () => { document.querySelector('#title')!.remove(); start(); });
  return true;
}
