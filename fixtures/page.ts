// The page around a test scene: HTML interface over the canvas, and what the tests want to know.

export interface PageState { frames: number; connected: number; pressed: number[]; axes: number[]; events: string[]; loading?: boolean; /** its finished picture goes elsewhere than to the screen */ astray?: boolean; worlds?: number; prepare?: () => void; close?: () => void }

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
  if (params.get('ui') === 'canvas') {
    // A HUD on a canvas over the whole window, and a picture behind everything that is not one.
    for (const hud of [false, true]) {
      const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
      Object.assign(c, { width: innerWidth, height: innerHeight });
      c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:' + (hud ? 1 : -1);
      ctx.fillStyle = hud ? '#0ff' : '#f0f';
      if (hud) ctx.fillRect(300, 200, 150, 40); else ctx.fillRect(0, 0, c.width, c.height);
      document.body.append(c);
    }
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

export function readPad(state: PageState): void {
  const pad = navigator.getGamepads()[0];
  state.pressed = pad ? pad.buttons.flatMap((b, i) => (b.pressed ? [i] : [])) : [];
  state.axes = pad ? [...pad.axes] : [];
}
