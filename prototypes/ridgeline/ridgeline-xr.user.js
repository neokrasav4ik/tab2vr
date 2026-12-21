// ==UserScript==
// @name         Three XR Inject — Ridgeline MTB
// @namespace    treejs-vr
// @version      0.4.3
// @description  Experimental: play Ridgeline MTB (three.js) in PCVR via WebXR (Quest Link / SteamVR / WiVRn)
// @match        https://ridgeline-mtb.vercel.app/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
 * How it works
 *  1. Grab three.js's WebGLRenderer and scenes via the official __THREE_DEVTOOLS__ hook
 *     (fallback: catch them on the fly via WeakMap.get + scene.onBeforeRender).
 *  2. Wrap renderer.render():
 *       - the main scene (perspective camera) is drawn straight into the XR framebuffer from the head camera,
 *       - helper passes into the game's own render targets run as usual (XR off),
 *       - the game's final fullscreen post pass (lens, motion blur) is skipped.
 *  3. While the XR session runs, window.requestAnimationFrame is redirected to the headset's frames.
 *  4. Quest controllers are presented to the game as a standard gamepad via navigator.getGamepads().
 *  5. The page's HTML interface (menus, HUD) is copied as text onto a canvas and shown in VR as a screen.
 *
 * Nothing here relies on the game's minified names, only the public three.js API and the DOM.
 *
 * Keys (Alt+…, the game ignores Alt combos):
 *   V — Enter VR     T — VR test (no game)   P — SBS preview   H — hide/show the panel
 *   I / K — view forward / back    O / L — view up / down    C — camera behind (chase)   0 — reset view
 *   S — VR settings panel (graphics, fps)
 *   R — recenter     X — exit VR     M — the whole menu/HUD screen in VR on/off     U — riding HUD (timer/speed) on/off
 *   With Shift, the view moves in 25 cm steps instead of 5 cm.
 */
(function () {
  'use strict';
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  // ---------------------------------------------------------------- settings
  const CFG = {
    levelHorizon: true,      // true: take only position and yaw from the game camera (horizon stays level)
    framebufferScale: 1.0,   // headset render resolution (1.0 = whatever Link provides)
    hideLayersAPI: true,     // hide WebXR Layers from three.js → the classic, proven XRWebGLLayer path
    forceAntialias: false,   // 4x MSAA for the XR buffer: on Windows/D3D11 it hit GL_OUT_OF_MEMORY → context lost
    prewarmShaders: true,    // compile shaders in advance for drawing straight to the screen/headset (fewer stutters on entry)
    previewIPD: 0.064,       // eye separation in the SBS preview, meters
    previewFov: 90,
    chase: { back: 2.6, up: 0.9 }, // camera behind: how far back and up
    ui: {                    // the menu/HUD screen in VR (relative to the body, meters)
      enabled: true,
      ridingHud: false,      // timer/speed while riding (on Windows texture refreshes cost frames) — Alt+U
      width: 1.5, distance: 1.6, down: 0.12,
      canvasWidth: 1280,
      updateMs: 200,         // how often the page text is re-read (outside the headset frame)
      minOpacity: 0.5,       // elements fading in/out are not shown (they flickered)
    },
    // Quest controllers (xr-standard) -> standard gamepad (what Ridgeline expects)
    // standard: 0=A 1=B 2=X 3=Y 4=LB 5=RB 6=LT 7=RT 8=Back 9=Start 10=L3 11=R3 12-15=D-pad
    // xr-standard per hand: 0=trigger 1=grip 3=stick press 4=A/X 5=B/Y
    buttons: {
      0: ['R', 4],  // A        -> pedal / confirm in menus
      1: ['R', 5],  // B        -> brake / back
      2: ['L', 4],  // X        -> jump
      9: ['L', 5],  // Y        -> pause / menu
      6: ['L', 0],  // L trigger -> front brake
      7: ['R', 0],  // R trigger -> rear brake
      4: ['L', 1],  // L grip   -> whip left
      5: ['R', 1],  // R grip   -> whip right
      11: ['R', 3], // R3
    },
    recenterButton: ['L', 3], // left stick: HOLD for 0.8 s = recenter (a short press goes to the game)
    recenterHoldMs: 800,
    exitButton: ['L', 5],     // Y: HOLD for 1.5 s = exit VR (a short press = pause in the game)
    exitHoldMs: 1500,
  };

  const S = (W.__xrInject = {
    cfg: CFG,
    renderer: null, origRender: null,
    scenes: new Set(), mainScene: null, mainLastSeen: 0, gameCam: null,
    rig: null, eye: null, m: null,
    session: null, presenting: false, preview: false, testMode: false, entering: false,
    inXRFrame: false, mainDrawnThisFrame: false, xrTarget: null,
    rafQueue: [], frames: 0, skippedPost: 0, recenterPending: false, prewarmed: false,
    log: [], mouse: { x: 0, y: 0, t: 0 }, stats: {}, fpsList: [], layerInfo: null,
  });

  // ------------------------------------------------------------------- log
  // Mirrored to localStorage: after a crash and F5 you can see how far it got (copy(localStorage['xrInject.log'])).
  const LS_KEY = 'xrInject.log';
  try { S.prevLog = JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (_) { S.prevLog = []; }
  const persisted = [];
  const log = (...a) => {
    const s = a.map(String).join(' ');
    S.log.push(s); if (S.log.length > 80) S.log.shift();
    persisted.push(new Date().toISOString().slice(11, 23) + ' ' + s);
    if (persisted.length > 80) persisted.shift();
    try { localStorage.setItem(LS_KEY, JSON.stringify(persisted)); } catch (_) {}
    console.log('%c[xr-inject]', 'color:#4af', ...a);
    try { ui.status(); } catch (_) {}
  };
  if (S.prevLog.length) console.log('%c[xr-inject] log from the previous page load:', 'color:#fa4', '\n' + S.prevLog.join('\n'));

  // Uncaught page errors (including inside three.js during an XR frame) — into our log too.
  let errCount = 0;
  const logErr = (kind, msg, where) => {
    if (++errCount > 30) return;
    log(kind + ': ' + String(msg).slice(0, 300) + (where ? ' @ ' + where : ''));
  };
  W.addEventListener('error', (e) => {
    if (!e.message) return; // a resource failed to load, not a script error
    logErr('page error', e.message, (e.filename || '').split('/').pop() + ':' + e.lineno);
  });
  W.addEventListener('unhandledrejection', (e) => {
    const r = e.reason; const m = (r && (r.message || r)) || '';
    if (/Receiving end does not exist|AudioContext/.test(m)) return; // noise from other extensions / audio
    logErr('unhandled rejection', m);
  });

  // ------------------------------------------------- view (saved between visits)
  const VIEW_KEY = 'xrInject.view';
  const view = (S.view = Object.assign({ fwd: 0, up: 0, chase: false },
    (() => { try { return JSON.parse(localStorage.getItem(VIEW_KEY) || '{}'); } catch (_) { return {}; } })()));
  function changeView(d) {
    if (d === 'reset') { view.fwd = 0; view.up = 0; view.chase = false; }
    else if (d === 'chase') view.chase = !view.chase;
    else { view.fwd += d.fwd || 0; view.up += d.up || 0; }
    view.fwd = Math.round(view.fwd * 100) / 100; view.up = Math.round(view.up * 100) / 100;
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch (_) {}
    log('view: ' + (view.chase ? 'behind, ' : '') + 'forward ' + view.fwd.toFixed(2) + ' m, up ' + view.up.toFixed(2) + ' m');
    uiFlash('View: ' + (view.chase ? 'behind · ' : '') + 'forward ' + view.fwd.toFixed(2) + ' m · up ' + view.up.toFixed(2) + ' m');
  }

  // ------------------------------------------------- graphics settings (saved; the "VR settings" panel)
  const SET_KEY = 'xrInject.settings';
  const SET_DEFAULTS = {
    xrScale: 1.0,      // XR buffer resolution — applied on the next VR entry ("Restart VR" button)
    fps: 0,            // headset frame rate, 0 = runtime default
    shadows: true,
    shadowSize: 0,     // 0 = as in the game, otherwise 512…4096
    shadowSoft: true,  // soft shadows (PCFSoft, as in the game) / plain PCF — faster
    shadowEvery: 1,    // re-render the shadow map every N frames in VR (the shadow pass is ~2.4M of the 6.8M triangles per frame)
    drawDist: 0,       // meters, 0 = as in the game
    exposure: 1.0,     // brightness in VR
    layers: false,     // WebXR Layers (the new output path) — next entry
    msaa: false,       // 4x MSAA — after page reload
  };
  const SET = (S.settings = Object.assign({}, SET_DEFAULTS,
    (() => { try { return JSON.parse(localStorage.getItem(SET_KEY) || '{}'); } catch (_) { return {}; } })()));
  function syncCfgFromSet() {
    CFG.framebufferScale = SET.xrScale;
    CFG.hideLayersAPI = !SET.layers;
    CFG.forceAntialias = SET.msaa; // read by the getContext patch at context creation, i.e. on page load
  }
  syncCfgFromSet();
  function saveSet() { syncCfgFromSet(); try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch (_) {} }

  const gameDef = {};                 // the game's own values, so they can be restored
  const lightDefSize = new WeakMap(); // the original shadow map size for each light
  function applyGraphics() {
    const r = S.renderer, sc = S.mainScene;
    if (!r || !sc) return;
    if (gameDef.shadowType === undefined) {
      gameDef.shadowType = r.shadowMap.type; gameDef.shadows = r.shadowMap.enabled; gameDef.exposure = r.toneMappingExposure;
    }
    let recompile = false;
    const wantOn = gameDef.shadows && SET.shadows;
    if (r.shadowMap.enabled !== wantOn) { r.shadowMap.enabled = wantOn; recompile = true; }
    const wantType = SET.shadowSoft ? gameDef.shadowType : Math.min(gameDef.shadowType, 1); // 1 = PCFShadowMap
    if (r.shadowMap.type !== wantType) { r.shadowMap.type = wantType; recompile = true; }
    sc.traverse((o) => {
      if (!o.isLight || !o.castShadow || !o.shadow) return;
      if (!lightDefSize.has(o)) lightDefSize.set(o, o.shadow.mapSize.x);
      const want = SET.shadowSize || lightDefSize.get(o);
      if (o.shadow.mapSize.x !== want) {
        o.shadow.mapSize.set(want, want);
        if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
      }
    });
    if (recompile) {
      sc.traverse((o) => {
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of ms) m.needsUpdate = true;
      });
    }
    r.shadowMap.needsUpdate = true;
  }

  // ------------------------------------------------- 1. catching three.js
  try {
    const hub = W.__THREE_DEVTOOLS__ || new EventTarget();
    W.__THREE_DEVTOOLS__ = hub;
    hub.addEventListener('observe', (e) => {
      const o = e.detail;
      if (!o) return;
      if (o.isWebGLRenderer) attachRenderer(o, 'devtools');
      else if (o.isScene) S.scenes.add(o);
    });
  } catch (e) { console.warn('[xr-inject] devtools hook failed', e); }

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (type === 'webgl2' || type === 'webgl') {
      attrs = Object.assign({}, attrs, { xrCompatible: true });
      if (CFG.forceAntialias) attrs.antialias = true;
    }
    return origGetContext.call(this, type, attrs);
  };

  // Fallback: if the script loaded late, the renderer is already built.
  function lateCapture() {
    if (S.renderer) return;
    const origGet = WeakMap.prototype.get;
    const found = new Set();
    WeakMap.prototype.get = function (k) { if (k && k.isScene) found.add(k); return origGet.call(this, k); };
    setTimeout(() => {
      WeakMap.prototype.get = origGet;
      for (const sc of found) {
        S.scenes.add(sc);
        sc.onBeforeRender = function (r) {
          delete sc.onBeforeRender; // back to the prototype method
          if (r && r.isWebGLRenderer) attachRenderer(r, 'late');
        };
      }
      if (!found.size) setTimeout(lateCapture, 1000);
    }, 300);
  }
  if (document.readyState === 'complete') setTimeout(lateCapture, 100);
  else W.addEventListener('load', () => setTimeout(lateCapture, 500));

  // ------------------------------------------------ 2. wrapping render()
  function attachRenderer(r, how) {
    if (S.renderer) return;
    S.renderer = r;
    const orig = (S.origRender = r.render);
    log('renderer found (' + how + '), three r' + (W.__THREE__ || '?'));
    try {
      const gl = r.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const a = gl.getContextAttributes();
      log('GPU: ' + (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?') +
        ' | ctx xrCompatible=' + a.xrCompatible + ' antialias=' + a.antialias);
    } catch (e) { log('GPU info error: ' + e.message); }
    r.domElement.addEventListener('webglcontextlost', () => {
      log('WebGL context LOST (GPU out of memory?) — reload the page; try a lower framebufferScale');
      try { S.session && S.session.end(); } catch (_) {}
    });

    r.render = function (scene, camera) {
      const active = S.presenting || S.preview;
      const candidate = scene && scene.isScene && camera && camera.isPerspectiveCamera;
      // Each trail is a separate scene. If the previous main scene hasn't been drawn for half a second while another one is,
      // switch to it (otherwise the headset would show the old trail).
      if (candidate && scene !== S.mainScene &&
          (S.mainScene === null || performance.now() - S.mainLastSeen > 500)) {
        const first = !S.mainScene;
        S.mainScene = scene; S.gameCam = camera;
        log(first ? 'main scene found' : 'main scene switched (new trail?)');
        applyGraphics();
        S.prewarmed = false; schedulePrewarm();
      }
      const isMain = candidate && scene === S.mainScene;
      if (isMain) S.mainLastSeen = performance.now();

      if (!active) {
        if (isMain) S.gameCam = camera;
        return orig.call(this, scene, camera);
      }

      if (isMain) {
        S.mainScene = scene; S.gameCam = camera;
        return S.presenting ? drawXR(scene, camera) : drawPreview(scene, camera);
      }

      // the game's final fullscreen pass to the screen (lens/blur/vignette) — not needed in VR
      if (!scene || !scene.isScene || (r.getRenderTarget() === null && !camera.isPerspectiveCamera)) {
        S.skippedPost++;
        return;
      }

      // helper passes into the game's own targets: render normally, without the XR camera swap
      if (S.presenting) {
        const en = r.xr.enabled;
        r.xr.enabled = false;
        try { return orig.call(this, scene, camera); } finally { r.xr.enabled = en; }
      }
      return orig.call(this, scene, camera);
    };
  }

  // Shader warm-up: the game draws into its own target without tone mapping, while in VR we draw
  // straight to the screen/headset — different shader variants. Compile them in advance, while you're still in the menu.
  function schedulePrewarm() {
    if (!CFG.prewarmShaders || S.prewarmed) return;
    setTimeout(prewarm, 1500);
  }
  async function prewarm() {
    const r = S.renderer;
    if (S.prewarmed || !r || !S.mainScene || !S.gameCam || S.presenting) return;
    S.prewarmed = true;
    const t0 = performance.now();
    const prev = r.getRenderTarget();
    try {
      r.setRenderTarget(null); // program parameters (tone mapping/output) are taken from the current target
      if (r.compileAsync) await r.compileAsync(S.mainScene, S.gameCam);
      else r.compile(S.mainScene, S.gameCam);
      log('shaders warmed up for VR in ' + Math.round(performance.now() - t0) + ' ms');
    } catch (e) {
      log('shader prewarm failed: ' + e.message);
    } finally {
      if (!S.presenting) r.setRenderTarget(prev);
    }
  }

  // three.js classes are taken from the game's own instances (they live in its bundle)
  function ensureRig(cam) {
    if (S.rig) return;
    const shallow = () => new cam.constructor().copy(cam, false); // without the camera's children
    S.rig = shallow();
    S.rig.matrixAutoUpdate = false;
    S.eye = shallow();
    S.rig.add(S.eye);
    const V3 = cam.position.constructor, Q = cam.quaternion.constructor,
      M4 = cam.matrix.constructor, E = cam.rotation.constructor;
    S.m = {
      pos: new V3(), quat: new Q(), scl: new V3(), one: new V3(1, 1, 1),
      eul: new E(), mat: new M4(), recenterInv: new M4(), tmp: new M4(),
    };
  }

  function yawOnly(q) {
    const m = S.m;
    m.eul.setFromQuaternion(q, 'YXZ');
    m.eul.set(0, m.eul.y, 0, 'YXZ');
    return q.setFromEuler(m.eul);
  }

  function updateRig(cam) {
    ensureRig(cam);
    const m = S.m;
    if (cam.parent === null) cam.updateMatrixWorld();
    cam.matrixWorld.decompose(m.pos, m.quat, m.scl);
    if (CFG.levelHorizon) yawOnly(m.quat);
    m.mat.compose(m.pos, m.quat, m.one);
    // view offset in the body's axes: forward = -Z
    const up = view.up + (view.chase ? CFG.chase.up : 0);
    const back = -view.fwd + (view.chase ? CFG.chase.back : 0);
    if (up || back) m.mat.multiply(m.tmp.makeTranslation(0, up, back));
    if (S.presenting) m.mat.multiply(m.recenterInv);
    S.rig.matrix.copy(m.mat);
    S.rig.matrixWorld.copy(m.mat);

    const e = S.eye;
    e.near = cam.near; e.far = SET.drawDist ? Math.min(cam.far, SET.drawDist) : cam.far;
    e.layers.mask = cam.layers.mask;
  }

  function recenter() {
    // the eye's last pose in reference space ('local') becomes the "zero"
    const m = S.m, e = S.eye;
    if (!m || !e) return;
    e.matrix.decompose(m.pos, m.quat, m.scl);
    yawOnly(m.quat);
    m.recenterInv.compose(m.pos, m.quat, m.one).invert();
    log('recenter');
    uiFlash('Recenter');
  }

  function drawXR(scene, cam) {
    if (!S.inXRFrame) return; // drawing outside an XR frame is pointless
    const tR = performance.now();
    try { drawXRInner(scene, cam); } finally { S.frameRender += performance.now() - tR; }
  }
  function drawXRInner(scene, cam) {
    const r = S.renderer;
    const dbg = S.frames <= 2;
    updateRig(cam);
    r.setRenderTarget(S.xrTarget);
    if (dbg) log('drawXR: render begin');
    const exp = r.toneMappingExposure;
    r.toneMappingExposure = exp * SET.exposure;
    if (SET.shadowEvery > 1) {
      // the shadow map is redrawn only on every N-th frame; in between, the previous one is used (its matrix is consistent with it)
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = S.frames % SET.shadowEvery === 0 || S.frames < 3;
    } else r.shadowMap.autoUpdate = true;
    try { S.origRender.call(r, scene, S.eye); } finally { r.toneMappingExposure = exp; } // three swaps in the stereo XR camera from eye.parent (our rig)
    drawOverlay(S.eye);
    if (dbg) log('drawXR: render end, gl error=' + r.getContext().getError());
    S.mainDrawnThisFrame = true;
  }

  function drawPreview(scene, cam) {
    const r = S.renderer;
    updateRig(cam);
    const pr = r.getPixelRatio();
    const w = r.domElement.width / pr, h = r.domElement.height / pr;
    const e = S.eye;
    r.setRenderTarget(null);
    r.setScissorTest(true);
    [-1, 1].forEach((side, i) => {
      e.position.set(side * CFG.previewIPD / 2, 0, 0);
      e.quaternion.set(0, 0, 0, 1);
      e.fov = CFG.previewFov; e.aspect = (w / 2) / h; e.zoom = 1;
      e.updateProjectionMatrix();
      e.updateMatrixWorld(true);
      r.setViewport(i * w / 2, 0, w / 2, h);
      r.setScissor(i * w / 2, 0, w / 2, h);
      S.origRender.call(r, scene, e);
      drawOverlay(e);
    });
    r.setScissorTest(false);
    r.setViewport(0, 0, w, h);
  }

  // ------------------------------------ 5. menu/HUD screen in VR (mirror of the page's HTML text)
  const HUD = (S.hud = {
    yaw: null, snap: true, following: false, pose: null,
    ready: false, failed: false, canvas: null, ctx: null, tex: null, mesh: null, scene: null, group: null,
    sig: '', last: 0, flash: '', flashUntil: 0, aspect: 0,
  });

  // base class from the prototype chain (CanvasTexture → Texture → EventDispatcher → Object)
  function baseCtor(obj, depthFromObject) {
    let p = Object.getPrototypeOf(obj);
    for (let i = 0; i < 10 && p; i++) {
      let q = p; for (let k = 0; k < depthFromObject; k++) q = q && Object.getPrototypeOf(q);
      if (q === Object.prototype) return p.constructor;
      p = Object.getPrototypeOf(p);
    }
    return null;
  }

  function hudInit() {
    if (HUD.ready) return true;
    if (HUD.failed || !S.mainScene) return false;
    try {
      let MeshC = null, TexC = null, AttrC = null;
      S.mainScene.traverse((o) => {
        if (!MeshC && o.isMesh && o.constructor) MeshC = o.constructor;
        const map = o.material && !Array.isArray(o.material) && o.material.map;
        if (!TexC && map && map.isTexture) TexC = baseCtor(map, 2);      // Texture extends EventDispatcher
        const pa = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
        if (!AttrC && pa && pa.isBufferAttribute) AttrC = baseCtor(pa, 1); // BufferAttribute has no parent
      });
      if (!TexC && S.renderer.getRenderTarget()) TexC = baseCtor(S.renderer.getRenderTarget().texture, 2);
      if (!MeshC || !TexC || !AttrC) throw new Error('three classes not found ' + [!!MeshC, !!TexC, !!AttrC]);

      // new Mesh() with no arguments creates a BufferGeometry and a MeshBasicMaterial — exactly what's needed
      const mesh = new MeshC();
      const geo = mesh.geometry, mat = mesh.material;

      const cw = CFG.ui.canvasWidth;
      const aspect = innerHeight / innerWidth;
      const canvas = document.createElement('canvas');
      canvas.width = cw; canvas.height = Math.round(cw * aspect);
      const tex = new TexC(canvas);
      tex.colorSpace = 'srgb';
      tex.generateMipmaps = false;  // no per-update mipmaps — saves GPU time
      tex.minFilter = 1006;         // LinearFilter

      const w = CFG.ui.width, h = w * aspect;
      geo.setAttribute('position', new AttrC(new Float32Array([-w / 2, h / 2, 0, w / 2, h / 2, 0, -w / 2, -h / 2, 0, w / 2, -h / 2, 0]), 3));
      geo.setAttribute('uv', new AttrC(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
      geo.setIndex([0, 2, 1, 2, 3, 1]);
      mat.map = tex; mat.transparent = true; mat.depthTest = false; mat.depthWrite = false;
      mat.toneMapped = false; mat.side = 2; mat.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.renderOrder = 9999;
      mesh.position.set(0, -CFG.ui.down, -CFG.ui.distance);

      const scene = new S.mainScene.constructor();
      // a camera as a "group": it isn't drawn itself, but its children are traversed as usual
      const group = new S.gameCam.constructor();
      group.matrixAutoUpdate = false;
      group.add(mesh);
      scene.add(group);

      // mouse cursor in VR: a small arrow in the screen plane
      const cur = new MeshC();
      const cc = document.createElement('canvas'); cc.width = cc.height = 64;
      const c2 = cc.getContext('2d');
      c2.beginPath(); c2.moveTo(4, 4); c2.lineTo(4, 54); c2.lineTo(18, 41); c2.lineTo(28, 62); c2.lineTo(37, 58); c2.lineTo(27, 37); c2.lineTo(46, 37); c2.closePath();
      c2.fillStyle = '#fff'; c2.fill(); c2.lineWidth = 4; c2.strokeStyle = '#000'; c2.stroke();
      const ct = new TexC(cc); ct.colorSpace = 'srgb'; ct.needsUpdate = true;
      const cz = 0.04;
      cur.geometry.setAttribute('position', new AttrC(new Float32Array([0, 0, 0, cz, 0, 0, 0, -cz, 0, cz, -cz, 0]), 3));
      cur.geometry.setAttribute('uv', new AttrC(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
      cur.geometry.setIndex([0, 2, 1, 2, 3, 1]);
      Object.assign(cur.material, { map: ct, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: 2 });
      cur.material.needsUpdate = true;
      cur.renderOrder = 10000; cur.frustumCulled = false; cur.visible = false;
      mesh.add(cur);
      HUD.cursor = cur;

      Object.assign(HUD, { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) /* CPU canvas: uploading to WebGL without a GPU sync */, tex, mesh, scene, group, aspect, ready: true });
      log('VR screen for menu/HUD ready');
      return true;
    } catch (e) {
      HUD.failed = true;
      log('VR menu screen unavailable: ' + e.message);
      return false;
    }
  }

  function drawOverlay(cam) {
    if (!CFG.ui.enabled || !hudInit()) return;
    if (!HUD.hasContent) return; // the text is refreshed by a separate timer (hudTick), not in the headset frame
    HUD.mesh.scale.setScalar(ui.setOpen ? 1.15 : 1); // settings — slightly larger
    const mo = S.mouse;
    const curOn = performance.now() - mo.t < 3000 && mo.x >= 0 && mo.y >= 0 && mo.x <= innerWidth && mo.y <= innerHeight;
    HUD.cursor.visible = curOn;
    if (curOn) HUD.cursor.position.set((mo.x / innerWidth - 0.5) * CFG.ui.width, (0.5 - mo.y / innerHeight) * CFG.ui.width * HUD.aspect, 0.002);
    const r = S.renderer;
    panelPose();
    const ac = r.autoClear;
    r.autoClear = false;
    try { S.origRender.call(r, HUD.scene, cam); } finally { r.autoClear = ac; }
  }

  // The screen stays in front of the head (in rig space, independent of the game camera's turns):
  // the position follows the head, the turn "catches up" only when you look away by more than ~35° —
  // like menus in Quest itself. When a menu appears it lands exactly where you're looking.
  function panelPose() {
    const m = S.m;
    let P = HUD.pose;
    if (!P) {
      P = HUD.pose = {
        hp: m.pos.clone(), hq: m.quat.clone(), hs: m.scl.clone(), pos: m.pos.clone(),
        e: m.eul.clone(), q: m.quat.clone(), local: m.mat.clone(),
      };
    }
    if (S.presenting) {
      S.eye.matrix.decompose(P.hp, P.hq, P.hs);
      P.e.setFromQuaternion(P.hq, 'YXZ');
    } else { P.hp.set(0, 0, 0); P.e.set(0, 0, 0, 'YXZ'); } // in the preview the eyes are spread apart — take the center
    const yaw = P.e.y;
    if (HUD.yaw === null || HUD.snap) { HUD.yaw = yaw; P.pos.copy(P.hp); HUD.snap = false; HUD.following = false; }
    let d = Math.atan2(Math.sin(yaw - HUD.yaw), Math.cos(yaw - HUD.yaw));
    if (Math.abs(d) > 0.6) HUD.following = true;
    if (HUD.following) { HUD.yaw += d * 0.1; if (Math.abs(d) < 0.05) HUD.following = false; }
    P.pos.lerp(P.hp, 0.2);
    P.e.set(0, HUD.yaw, 0, 'YXZ');
    P.q.setFromEuler(P.e);
    P.local.compose(P.pos, P.q, m.one);
    HUD.group.matrix.multiplyMatrices(S.rig.matrixWorld, P.local);
  }

  function uiFlash(text) { HUD.flash = text; HUD.flashUntil = performance.now() + 2000; }

  // Reading the page's text is a relatively expensive DOM operation; run it on a timer between frames, not inside render.
  let hudSlowLogged = 0;
  function hudTick() {
    try {
      if ((S.presenting || S.preview) && CFG.ui.enabled && HUD.ready) {
        const t0 = performance.now();
        hudUpdate();
        const dt = performance.now() - t0;
        HUD.cost = HUD.cost ? HUD.cost * 0.8 + dt * 0.2 : dt;
        if (dt > 8 && t0 - hudSlowLogged > 5000) { hudSlowLogged = t0; log('HUD update took ' + dt.toFixed(1) + ' ms'); }
      }
    } catch (e) { log('HUD update error: ' + e.message); }
    setTimeout(hudTick, CFG.ui.updateMs);
  }
  setTimeout(hudTick, 1000);

  const isVisible = (el) => !el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const opCache = new WeakMap();
  function opacityOf(el) {
    const now = performance.now();
    const c = opCache.get(el);
    if (c && now - c.t < 400) return c.o;
    const o = opacityUncached(el);
    opCache.set(el, { o, t: now });
    return o;
  }
  function opacityUncached(el) {
    let o = 1;
    for (let i = 0; el && el !== document.body && i < 15; i++, el = el.parentElement) {
      const v = parseFloat(getComputedStyle(el).opacity); if (!isNaN(v)) o *= v;
    }
    return o;
  }

  function collectPageUI() {
    const vw = innerWidth, vh = innerHeight;
    const onScreen = (r) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
    const items = [], boxes = [];
    const range = document.createRange();
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      const raw = n.nodeValue;
      if (!raw || !raw.trim()) continue;
      const el = n.parentElement;
      if (!el || el.closest('script,style,noscript,select,option,template')) continue;
      const own = !!el.closest('#xr-inject-ui');
      if (!isVisible(el)) continue;
      range.selectNodeContents(n);
      const rects = [...range.getClientRects()].filter(onScreen);
      if (!rects.length) continue;
      const cs = getComputedStyle(el);
      const op = opacityOf(el);
      if (op < CFG.ui.minOpacity) continue;
      const up = cs.textTransform === 'uppercase';
      const push = (r, text) => items.push({ x: r.left, y: r.top, w: r.width, h: r.height, text: up ? text.toUpperCase() : text, cs, op, own });
      if (rects.length === 1) push(rects[0], raw.replace(/\s+/g, ' ').trim());
      else {
        const re = /\S+/g; let m;
        while ((m = re.exec(raw))) {
          range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
          const r = range.getBoundingClientRect();
          if (onScreen(r)) push(r, m[0]);
        }
      }
    }
    for (const sel of document.querySelectorAll('select')) {
      if (!isVisible(sel)) continue;
      const r = sel.getBoundingClientRect(); if (!onScreen(r)) continue;
      const cs = getComputedStyle(sel);
      items.push({ x: r.left + 4, y: r.top, w: r.width, h: r.height, text: (sel.options[sel.selectedIndex]?.text || '') + ' ▾', cs, op: opacityOf(sel), own: !!sel.closest('#xr-inject-ui') });
    }
    for (const cb of document.querySelectorAll('input[type=checkbox],input[type=radio]')) {
      if (!isVisible(cb)) continue;
      const r = cb.getBoundingClientRect(); if (!onScreen(r)) continue;
      boxes.push({ kind: 'check', x: r.left, y: r.top, w: r.width, h: r.height, on: cb.checked, own: !!cb.closest('#xr-inject-ui') });
    }
    for (const rg of document.querySelectorAll('input[type=range]')) {
      if (!isVisible(rg)) continue;
      const r = rg.getBoundingClientRect(); if (!onScreen(r)) continue;
      const min = +rg.min || 0, max = rg.max === '' ? 100 : +rg.max;
      boxes.push({ kind: 'range', x: r.left, y: r.top, w: r.width, h: r.height, on: (+rg.value - min) / ((max - min) || 1), own: !!rg.closest('#xr-inject-ui') });
    }
    for (const b of document.querySelectorAll('#xr-inject-ui button')) {
      if (!isVisible(b)) continue;
      const r = b.getBoundingClientRect(); if (!onScreen(r)) continue;
      boxes.push({ kind: 'btn', x: r.left, y: r.top, w: r.width, h: r.height, own: true, accent: !b.classList.contains('sec') });
    }
    const hi = new Set(document.querySelectorAll('.selected,[aria-selected="true"],[aria-current="true"],[aria-current="page"]'));
    const ae = document.activeElement;
    if (ae && ae !== document.body && ae.tagName !== 'CANVAS' && !ae.closest('#xr-inject-ui')) hi.add(ae);
    for (const el of hi) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect(); if (!onScreen(r)) continue;
      boxes.push({ kind: 'hi', x: r.left, y: r.top, w: r.width, h: r.height, own: !!el.closest('#xr-inject-ui') });
    }
    return { items, boxes, vw, vh };
  }

  function hudUpdate() {
    const now = performance.now();
    let { items, boxes, vw } = collectPageUI();
    // Menu = the game has a selected item, an open dialog, or a lot of text; or our settings are open;
    // or the mouse is moving (then the script panel with the Exit VR / Settings buttons shows up). Otherwise it's the riding HUD.
    const gameItems = items.filter((i) => !i.own);
    const settingsOpen = !!ui.setOpen;
    const mouseActive = now - S.mouse.t < 3000;
    const isMenu = boxes.some((b) => b.kind === 'hi' && !b.own) || !!document.querySelector('dialog[open]') ||
      gameItems.length > 10 || settingsOpen || mouseActive;
    if (isMenu && !HUD.wasMenu) HUD.snap = true; // a new menu — put it in front of the eyes
    HUD.wasMenu = isMenu;
    if (!isMenu) {
      if (CFG.ui.ridingHud) { items = gameItems; boxes = boxes.filter((b) => !b.own); }
      else { items = []; boxes = []; }
    }
    const flash = now < HUD.flashUntil ? HUD.flash : '';
    const sig = flash + '|' + items.map((i) => i.text + (i.x | 0) + ',' + (i.y | 0) + (i.op * 10 | 0)).join(';') +
      '|' + boxes.map((b) => b.kind + (b.x | 0) + ',' + (b.y | 0) + (typeof b.on === 'number' ? b.on.toFixed(3) : b.on ? 1 : 0)).join(';');
    if (sig === HUD.sig) return;
    HUD.sig = sig;

    const { canvas, ctx } = HUD;
    const s = canvas.width / vw;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    HUD.hasContent = items.length > 0 || !!flash;
    if (!HUD.hasContent) { HUD.tex.needsUpdate = true; return; }

    const pad = 10 * s;
    const rr = (x, y, w, h, rad) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, rad) : ctx.rect(x, y, w, h); };

    // a dark "subtitle" backing behind each text. (In 0.2.0 a big menu got one shared backing across the
    // bounding box of all texts — while riding, the HUD sits in the corners and that box became a grey window across the whole screen.)
    ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(0,0,0,0.55)';
    for (const i of items) { rr(i.x * s - pad, i.y * s - pad / 2, i.w * s + pad * 2, i.h * s + pad, 12); ctx.fill(); }

    for (const b of boxes) {
      if (b.kind === 'btn') {
        ctx.globalAlpha = 1; ctx.fillStyle = b.accent ? 'rgba(42,109,244,0.95)' : 'rgba(70,70,70,0.95)';
        rr(b.x * s, b.y * s, b.w * s, b.h * s, 8); ctx.fill();
      } else if (b.kind === 'range') {
        const cy = (b.y + b.h / 2) * s, x0 = b.x * s, w = b.w * s;
        ctx.globalAlpha = 1; const th = Math.max(4, b.h * 0.18) * s;
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(x0, cy - th / 2, w, th, th / 2); ctx.fill();
        ctx.fillStyle = '#2a6df4'; rr(x0, cy - th / 2, w * Math.max(0, Math.min(1, b.on)), th, th / 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x0 + w * Math.max(0, Math.min(1, b.on)), cy, Math.max(7, b.h * 0.32) * s, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const b of boxes) {
      if (b.kind === 'hi') {
        ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.strokeStyle = 'rgba(255,200,90,0.95)'; ctx.lineWidth = 3 * s;
        rr(b.x * s - pad / 2, b.y * s - pad / 2, b.w * s + pad, b.h * s + pad, 14); ctx.fill(); ctx.stroke();
      }
    }
    for (const b of boxes) {
      if (b.kind === 'check') {
        ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * s;
        rr(b.x * s, b.y * s, b.w * s, b.h * s, 6); ctx.stroke();
        if (b.on) { ctx.fillStyle = '#ffc85a'; rr(b.x * s + 4 * s, b.y * s + 4 * s, b.w * s - 8 * s, b.h * s - 8 * s, 4); ctx.fill(); }
      }
    }

    ctx.textBaseline = 'middle';
    for (const i of items) {
      const cs = i.cs;
      ctx.globalAlpha = Math.min(1, i.op);
      ctx.fillStyle = cs.color || '#fff';
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize) * s}px ${cs.fontFamily}`;
      const ls = parseFloat(cs.letterSpacing);
      if ('letterSpacing' in ctx) ctx.letterSpacing = (isNaN(ls) ? 0 : ls * s) + 'px';
      ctx.fillText(i.text, i.x * s, (i.y + i.h / 2) * s, i.w * s * 1.08 + 4);
    }

    if (flash) {
      ctx.globalAlpha = 1;
      ctx.font = `600 ${22 * s}px system-ui,sans-serif`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      const tw = ctx.measureText(flash).width;
      const x = (canvas.width - tw) / 2, y = canvas.height * 0.18;
      ctx.fillStyle = 'rgba(20,60,160,0.85)'; rr(x - pad * 2, y - 22 * s, tw + pad * 4, 44 * s, 16); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(flash, x, y);
    }
    HUD.tex.needsUpdate = true;
  }

  // ------------------------------------------- 3. animation frames: game ↔ headset
  const origRAF = W.requestAnimationFrame.bind(W);
  const origCAF = W.cancelAnimationFrame.bind(W);
  const FAKE_BASE = 1e9; let fakeId = FAKE_BASE;
  W.requestAnimationFrame = function (cb) {
    if (S.presenting) { const id = ++fakeId; S.rafQueue.push({ id, cb }); return id; }
    return origRAF(cb);
  };
  W.cancelAnimationFrame = function (id) {
    if (id > FAKE_BASE) { S.rafQueue = S.rafQueue.filter((x) => x.id !== id); return; }
    return origCAF(id);
  };

  function xrLoop(time, frame) {
    // Until the session starts, three runs this loop on ordinary browser frames — skip those.
    if (!frame) return;
    const r = S.renderer;
    S.xrTarget = r.getRenderTarget();
    S.inXRFrame = true; S.mainDrawnThisFrame = false; S.frames++;
    const tNow = performance.now(), st = S.stats;
    S.frameRender = 0; let cbMs = 0, renderInCb = 0;
    if (st.last) { const dt = tNow - st.last; if (dt < 250) st.dt = st.dt ? st.dt * 0.95 + dt * 0.05 : dt; }
    st.last = tNow;
    if (S.frames === 2) {
      const t = S.xrTarget;
      log('XR buffer: ' + (t ? t.width + 'x' + t.height + (t.samples ? ' msaa' + t.samples : '') + (t.isXRRenderTarget ? '' : ' (NOT XR!)') : 'null'));
    }
    const dbg = S.frames <= 2;
    if (dbg) log('XR frame ' + S.frames + ' start' + (S.testMode ? ' (TEST)' : ''));
    try {
      if (S.testMode) { const t0 = performance.now(); drawTest(); S.frameRender += performance.now() - t0; return; }
      pollRecenter();
      pollExit();
      pollSettingsButton();
      if (S.recenterPending && S.frames > 2) { recenter(); S.recenterPending = false; }
      const q = S.rafQueue; S.rafQueue = [];
      const tCb = performance.now(), r0 = S.frameRender;
      for (const { cb } of q) { try { cb(time); } catch (e) { console.error(e); if (dbg) log('game frame threw: ' + e.message); } }
      cbMs = performance.now() - tCb; renderInCb = S.frameRender - r0;
      if (dbg) log('XR frame ' + S.frames + ': game callbacks done (' + q.length + '), drawn=' + S.mainDrawnThisFrame);
      // The game didn't draw this frame (menus are drawn every Nth frame) — repeat the last view,
      // otherwise the headset freezes or goes black.
      if (!S.mainDrawnThisFrame && S.mainScene && S.gameCam) drawXR(S.mainScene, S.gameCam);
    } catch (e) {
      log('XR frame error: ' + (e && e.message));
    } finally {
      S.inXRFrame = false;
      const ema = (k, v) => { st[k] = st[k] === undefined ? v : st[k] * 0.95 + v * 0.05; };
      ema('cpu', performance.now() - tNow);        // all JS in the frame: game + three.js + script
      ema('render', S.frameRender);                // three.js main scene + screen draw (CPU side, command submission)
      ema('game', Math.max(0, cbMs - renderInCb)); // game logic (physics, camera, DOM) without drawing
      if (dbg) log('XR frame ' + S.frames + ' end');
    }
  }

  // VR test without the game: an empty scene filled with color. Rules out the game and its passes.
  function drawTest() {
    const r = S.renderer;
    if (!S.testScene) {
      ensureRig(S.gameCam);
      S.testScene = new S.mainScene.constructor();
      let color = null;
      S.mainScene.traverse((o) => { if (!color && o.material && o.material.color) color = o.material.color.clone(); });
      if (color) { color.setRGB(0.1, 0.45, 0.2); S.testScene.background = color; }
    }
    S.rig.matrix.identity(); S.rig.matrixWorld.identity();
    r.setRenderTarget(S.xrTarget);
    S.origRender.call(r, S.testScene, S.eye);
  }

  // ---------------------------------------------------------------- XR session
  async function enterVR(test) {
    const r = S.renderer;
    if (S.entering || S.session) return; // repeated click while a session is starting/running
    S.testMode = !!test;
    if (!r) return log('three.js renderer not found yet — start a ride first');
    if (!S.mainScene || !S.gameCam) return log('game scene not found yet — start a ride first');
    if (r.getContext().isContextLost()) return log('WebGL context is lost — reload the page (F5)');
    S.entering = true;
    try { await startSession(r); } finally { S.entering = false; }
  }

  async function startSession(r) {
    if (!navigator.xr) return log('navigator.xr missing: this browser has no WebXR');
    let session;
    try {
      log('requestSession…' + (S.testMode ? ' (TEST mode, no game)' : '') +
        ' | scene objects: ' + (S.mainScene ? S.mainScene.children.length : '?') +
        ', programs: ' + (r.info.programs ? r.info.programs.length : '?') +
        ', textures: ' + r.info.memory.textures + ', geometries: ' + r.info.memory.geometries +
        ', XR scale: ' + CFG.framebufferScale);
      session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      log('requestSession ok, layers API: ' + (session.renderState.layers !== undefined));
    } catch (e) { return log('requestSession failed: ' + e.message); }

    if (!S.prewarmed) await prewarm(); // if you didn't wait in the menu — warm up now, before the first frame
    session.addEventListener('visibilitychange', () => log('session visibility: ' + session.visibilityState));
    session.addEventListener('end', () => log('session end event (frames received: ' + S.frames + ')'));
    S.session = session;
    S.preview = false;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local');
    r.xr.setFramebufferScaleFactor(CFG.framebufferScale);
    r.xr.cameraAutoUpdate = true;
    r.setAnimationLoop(xrLoop);
    session.addEventListener('end', onSessionEnd);
    const restoreLayers = CFG.hideLayersAPI ? hideLayers() : null;
    try {
      log('setSession…');
      await r.xr.setSession(session);
      const bl = r.xr.getBaseLayer && r.xr.getBaseLayer();
      if (bl) S.layerInfo = { w: bl.framebufferWidth || bl.textureWidth, h: bl.framebufferHeight || bl.textureHeight, scale: CFG.framebufferScale };
      log('setSession ok, layer: ' + (bl ? bl.constructor.name + ' ' + (bl.framebufferWidth || bl.textureWidth) + 'x' + (bl.framebufferHeight || bl.textureHeight) : '?'));
    } catch (e) {
      log('setSession failed: ' + e.message);
      try { await session.end(); } catch (_) {}
      onSessionEnd();
      return;
    } finally {
      if (restoreLayers) restoreLayers();
    }
    S.presenting = true; S.frames = 0; S.recenterPending = true;
    setTimeout(() => {
      if (S.session === session && S.frames === 0) {
        log('WATCHDOG: no XR frames from the headset in 3 s (visibility=' + session.visibilityState + ').');
      }
    }, 3000);
    log('VR on');
    S.fpsList = session.supportedFrameRates ? [...session.supportedFrameRates] : [];
    log('headset frame rate: ' + (session.frameRate || '?') + ' Hz, supported: ' + (S.fpsList.join('/') || 'n/a'));
    applyFps();
    ui.fillFps();
    ui.sync();
  }

  // three.js r180 picks the WebXR Layers path (XRProjectionLayer) if
  // 'createProjectionLayer' in XRWebGLBinding.prototype. On Windows/Chromium that path delivered no frames
  // (white screen). Hide the method only for the duration of setSession → classic XRWebGLLayer.
  function hideLayers() {
    const P = W.XRWebGLBinding && W.XRWebGLBinding.prototype;
    if (!P || !('createProjectionLayer' in P)) return null;
    const d = Object.getOwnPropertyDescriptor(P, 'createProjectionLayer');
    if (!d || !d.configurable) { log('hideLayers: cannot hide createProjectionLayer'); return null; }
    delete P.createProjectionLayer;
    log('layers API hidden → XRWebGLLayer path');
    return () => Object.defineProperty(P, 'createProjectionLayer', d);
  }

  function onSessionEnd() {
    const r = S.renderer;
    if (!S.session && !S.presenting) return; // already handled
    S.presenting = false; S.session = null;
    r.shadowMap.autoUpdate = true;
    r.setAnimationLoop(null);
    r.xr.enabled = false;
    const q = S.rafQueue; S.rafQueue = [];
    for (const { cb } of q) origRAF(cb); // hand the game loop back to the browser
    log('VR off');
    if (S.restartAfterEnd) { S.restartAfterEnd = false; setTimeout(() => enterVR(false), 400); }
    ui.sync();
  }

  // ------------------------------------------------ 4. controllers -> gamepad
  const hands = () => {
    const out = { L: null, R: null };
    if (!S.session) return out;
    for (const src of S.session.inputSources) {
      if (!src.gamepad) continue;
      if (src.handedness === 'left') out.L = src.gamepad;
      else if (src.handedness === 'right') out.R = src.gamepad;
    }
    return out;
  };

  let recenterSince = 0, recenterFired = false;
  function pollRecenter() {
    const h = hands(); const [hand, i] = CFG.recenterButton;
    const p = !!h[hand]?.buttons[i]?.pressed;
    const now = performance.now();
    if (!p) { recenterSince = 0; recenterFired = false; return; }
    if (!recenterSince) recenterSince = now;
    if (!recenterFired && now - recenterSince > CFG.recenterHoldMs) { recenter(); recenterFired = true; }
  }

  let exitSince = 0;
  function pollExit() {
    const h = hands(); const [hand, i] = CFG.exitButton;
    const p = !!h[hand]?.buttons[i]?.pressed;
    const now = performance.now();
    if (!p) { exitSince = 0; return; }
    if (!exitSince) exitSince = now;
    else if (now - exitSince > CFG.exitHoldMs) { exitSince = 0; exitVR(); }
  }

  function applyFps() {
    const se = S.session;
    if (!se || !SET.fps || !se.updateTargetFrameRate) return;
    if (S.fpsList.length && !S.fpsList.includes(SET.fps)) return log('frame rate ' + SET.fps + ' is not supported by the headset');
    se.updateTargetFrameRate(SET.fps).then(() => log('headset frame rate → ' + SET.fps + ' Hz'), (e) => log('updateTargetFrameRate failed: ' + e.message));
  }

  let setSince = 0, setFired = false;
  function pollSettingsButton() { // hold the right stick 0.8 s = settings panel
    const p = !!hands().R?.buttons[3]?.pressed;
    const now = performance.now();
    if (!p) { setSince = 0; setFired = false; return; }
    if (!setSince) setSince = now;
    if (!setFired && now - setSince > 800) { setFired = true; ui.act('settings'); }
  }

  function exitVR() {
    if (!S.session) return;
    log('exit VR requested');
    S.session.end().catch((e) => log('session.end failed: ' + e.message));
  }

  const blank = () => ({ pressed: false, touched: false, value: 0 });
  function buildPad() {
    const h = hands();
    const buttons = Array.from({ length: 17 }, blank);
    for (const [std, [hand, i]] of Object.entries(CFG.buttons)) {
      const b = h[hand]?.buttons[i];
      if (b) buttons[std] = { pressed: b.pressed, touched: b.touched, value: b.value || (b.pressed ? 1 : 0) };
    }
    const ax = (g, i) => (g && g.axes.length > i ? g.axes[i] : 0);
    return {
      id: 'Quest via WebXR (xr-inject)', index: 0, connected: true, mapping: 'standard',
      timestamp: performance.now(), buttons,
      axes: [ax(h.L, 2), ax(h.L, 3), ax(h.R, 2), ax(h.R, 3)],
      vibrationActuator: null, hapticActuators: [],
    };
  }
  const origGetGamepads = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
  navigator.getGamepads = function () {
    if (S.presenting && S.session) return [buildPad(), null, null, null];
    return origGetGamepads();
  };

  // ------------------------------------------------------------------- UI
  const ui = {
    el: null,
    mount() {
      if (ui.el || !document.body) return;
      const el = (ui.el = document.createElement('div'));
      el.id = 'xr-inject-ui';
      el.innerHTML = `
        <style>
          #xr-inject-ui{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;
            font:12px/1.3 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.65);padding:6px 8px;border-radius:8px;
            display:flex;gap:6px;align-items:center;pointer-events:auto;user-select:none;flex-wrap:wrap;justify-content:center;max-width:96vw}
          #xr-inject-ui button{font:inherit;color:#fff;background:#2a6df4;border:0;border-radius:6px;padding:4px 8px;cursor:pointer}
          #xr-inject-ui button.sec{background:#444}
          #xr-inject-ui .st{opacity:.8;max-width:380px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          /* the settings panel is large: you hit it with the mouse from the headset, where the cursor moves across the page */
          #xr-inject-ui .set{position:absolute;top:calc(100% + 10px);left:50%;transform:translateX(-50%);
            width:max-content;max-width:94vw;max-height:calc(100vh - 120px);overflow:auto;
            display:grid;grid-template-columns:auto 320px 190px;gap:12px 18px;align-items:center;
            padding:18px 22px;border-radius:14px;background:rgba(10,12,16,.92);font-size:21px;line-height:1.25}
          #xr-inject-ui .set label{display:contents;cursor:pointer}
          #xr-inject-ui .set .stats,#xr-inject-ui .set .row{grid-column:1/-1}
          #xr-inject-ui .set .stats{color:#ffd36b;font-variant-numeric:tabular-nums;font-size:18px}
          #xr-inject-ui .set .row{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:6px}
          #xr-inject-ui .set .row button{font-size:21px;padding:12px 20px;border-radius:10px}
          #xr-inject-ui .set b{font-weight:500;opacity:.85}
          #xr-inject-ui .set input[type=range]{width:320px;height:34px;accent-color:#2a6df4;cursor:pointer}
          #xr-inject-ui .set input[type=checkbox]{width:30px;height:30px;accent-color:#2a6df4;cursor:pointer;justify-self:start}
          #xr-inject-ui .set select{font-size:21px;padding:6px 8px;border-radius:8px;width:320px}
          #xr-inject-ui select{font:inherit;background:#222;color:#fff;border:1px solid #666;border-radius:4px}
        </style>
        <button data-a="vr" title="Alt+V">Enter VR</button>
        <button data-a="test" class="sec" title="Alt+T">VR test</button>
        <button data-a="sbs" class="sec" title="Alt+P">SBS preview</button>
        <button data-a="hor" class="sec">Horizon: level</button>
        <button data-a="chase" class="sec" title="Alt+C">View: first person</button>
        <button data-a="rc" class="sec" title="Alt+R">Recenter</button>
        <button data-a="settings" class="sec" title="Alt+S">Settings</button>
        <button data-a="hide" class="sec" title="Alt+H">×</button>
        <span class="st"></span>
        <div class="set" style="display:none">
          <div class="stats">—</div>
          <label><span>XR resolution</span><input type="range" data-s="xrScale" min="0.4" max="1.2" step="0.05"><b data-v="xrScale"></b></label>
          <label><span>Headset frame rate</span><select data-s="fps"><option value="0">default</option></select><b data-v="fps"></b></label>
          <label><span>Shadows</span><input type="checkbox" data-s="shadows"><b></b></label>
          <label><span>Shadow resolution</span><select data-s="shadowSize"><option value="0">as in the game</option><option value="4096">4096</option><option value="2048">2048</option><option value="1024">1024</option><option value="512">512</option></select><b></b></label>
          <label><span>Soft shadows</span><input type="checkbox" data-s="shadowSoft"><b></b></label>
          <label><span>Shadow updates</span><select data-s="shadowEvery"><option value="1">every frame</option><option value="2">every 2nd frame</option><option value="3">every 3rd frame</option><option value="4">every 4th frame</option></select><b></b></label>
          <label><span>Draw distance</span><input type="range" data-s="drawDist" min="150" max="2500" step="50"><b data-v="drawDist"></b></label>
          <label><span>Brightness</span><input type="range" data-s="exposure" min="0.5" max="1.6" step="0.05"><b data-v="exposure"></b></label>
          <label><span>Riding HUD</span><input type="checkbox" data-c="ridingHud"><b></b></label>
          <label><span>WebXR Layers (experimental)</span><input type="checkbox" data-s="layers"><b>next entry</b></label>
          <label><span>MSAA 4x</span><input type="checkbox" data-s="msaa"><b>after F5</b></label>
          <div class="row">
            <button data-a="restart">Restart VR (apply)</button>
            <button data-a="setreset" class="sec">Defaults</button>
            <button data-a="settings" class="sec">Close</button>
          </div>
        </div>`;
      el.addEventListener('click', (e) => {
        const a = e.target?.dataset?.a; if (!a) return;
        e.stopPropagation(); e.target.blur();
        ui.act(a);
      });
      ['keydown', 'pointerdown', 'mousedown'].forEach((t) => el.addEventListener(t, (e) => e.stopPropagation()));
      el.addEventListener('input', (e) => ui.onSetInput(e));
      el.addEventListener('change', (e) => ui.onSetInput(e));
      document.body.appendChild(el);
      ui.sync();
      ui.status();
    },
    sync() {
      if (!ui.el) return;
      ui.el.querySelector('[data-a=hor]').textContent = 'Horizon: ' + (CFG.levelHorizon ? 'level' : 'follow');
      ui.el.querySelector('[data-a=vr]').textContent = S.session ? 'Exit VR' : 'Enter VR';
      ui.el.querySelector('[data-a=chase]').textContent = 'View: ' + (view.chase ? 'behind' : 'first person');
    },
    setOpen: false,
    onSetInput(e) {
      e.stopPropagation();
      const t = e.target, k = t.dataset.s, c = t.dataset.c;
      if (c === 'ridingHud') CFG.ui.ridingHud = t.checked;
      if (!k) return ui.refreshSet();
      const old = SET[k];
      if (t.type === 'checkbox') SET[k] = t.checked;
      else if (k === 'drawDist') SET[k] = +t.value >= 2500 ? 0 : +t.value;
      else SET[k] = +t.value;
      if (old === SET[k]) return;
      saveSet();
      if (k === 'shadows' || k === 'shadowSize' || k === 'shadowSoft') applyGraphics();
      if (k === 'fps') applyFps();
      ui.refreshSet();
    },
    fillFps() {
      const sel = ui.el?.querySelector('[data-s=fps]'); if (!sel) return;
      sel.innerHTML = '<option value="0">default</option>' + S.fpsList.map((f) => `<option value="${f}">${f} Hz</option>`).join('');
      ui.refreshSet();
    },
    refreshSet() {
      if (!ui.el) return;
      const q = (sel) => ui.el.querySelector(sel);
      for (const inp of ui.el.querySelectorAll('[data-s]')) {
        const k = inp.dataset.s, v = SET[k];
        if (inp.type === 'checkbox') inp.checked = !!v;
        else if (k === 'drawDist') inp.value = v || 2500;
        else inp.value = String(v);
      }
      q('[data-c=ridingHud]').checked = CFG.ui.ridingHud;
      const li = S.layerInfo;
      const est = li ? ' ≈' + Math.round(li.w / li.scale * SET.xrScale) + '×' + Math.round(li.h / li.scale * SET.xrScale) : '';
      q('[data-v=xrScale]').textContent = '×' + SET.xrScale.toFixed(2) + est +
        (S.presenting && li && Math.abs(li.scale - SET.xrScale) > 1e-3 ? ' (needs Restart)' : '');
      q('[data-v=drawDist]').textContent = SET.drawDist ? SET.drawDist + ' m' : 'as in the game';
      q('[data-v=exposure]').textContent = SET.exposure.toFixed(2);
      q('[data-v=fps]').textContent = S.session && S.session.frameRate ? 'now ' + S.session.frameRate + ' Hz' : '';
    },
    refreshStats() {
      const el = ui.el?.querySelector('.set .stats'); if (!el || !ui.setOpen) return;
      const st = S.stats, li = S.layerInfo;
      el.textContent = S.presenting && st.dt
        ? `VR: ${(1000 / st.dt).toFixed(0)} fps · ${st.dt.toFixed(1)} ms/frame = game ${(st.game || 0).toFixed(1)} + render ${(st.render || 0).toFixed(1)}` +
          ` + other JS ${Math.max(0, (st.cpu || 0) - (st.game || 0) - (st.render || 0)).toFixed(1)} + wait ${Math.max(0, st.dt - (st.cpu || 0)).toFixed(1)} ms` +
          (li ? ` · buffer ${li.w}×${li.h}` : '') + (S.session?.frameRate ? ` · headset ${S.session.frameRate} Hz` : '')
        : 'not in VR' + (li ? ` (last buffer ${li.w}×${li.h})` : '');
      const fv = ui.el.querySelector('[data-v=fps]');
      if (fv) fv.textContent = S.session && S.session.frameRate ? 'now ' + S.session.frameRate + ' Hz' : '';
    },
    act(a, shift) {
      const step = shift ? 0.25 : 0.05;
      if (a === 'settings') {
        ui.setOpen = !ui.setOpen;
        ui.el.querySelector('.set').style.display = ui.setOpen ? '' : 'none';
        if (ui.setOpen) { ui.el.style.display = ''; ui.refreshSet(); ui.refreshStats(); }
      }
      else if (a === 'restart') { if (S.session) { S.restartAfterEnd = true; exitVR(); } else enterVR(false); }
      else if (a === 'setreset') { Object.assign(SET, SET_DEFAULTS); saveSet(); applyGraphics(); applyFps(); ui.refreshSet(); }
      if (a === 'vr') { if (S.session) exitVR(); else enterVR(false); }
      else if (a === 'exit') exitVR();
      else if (a === 'hud') { CFG.ui.ridingHud = !CFG.ui.ridingHud; log('riding HUD in VR ' + (CFG.ui.ridingHud ? 'on' : 'off')); uiFlash('Riding HUD: ' + (CFG.ui.ridingHud ? 'on' : 'off')); }
      else if (a === 'test') enterVR(true);
      else if (a === 'sbs') { S.preview = !S.preview; log('SBS preview ' + (S.preview ? 'on' : 'off')); }
      else if (a === 'hor') CFG.levelHorizon = !CFG.levelHorizon;
      else if (a === 'chase') changeView('chase');
      else if (a === 'rc') recenter();
      else if (a === 'fwd') changeView({ fwd: step });
      else if (a === 'back') changeView({ fwd: -step });
      else if (a === 'up') changeView({ up: step });
      else if (a === 'down') changeView({ up: -step });
      else if (a === 'reset') changeView('reset');
      else if (a === 'menu') { CFG.ui.enabled = !CFG.ui.enabled; log('VR menu/HUD screen ' + (CFG.ui.enabled ? 'on' : 'off')); }
      else if (a === 'hide') ui.el.style.display = ui.el.style.display === 'none' ? '' : 'none';
      ui.sync();
    },
    status() {
      const st = ui.el?.querySelector('.st'); if (!st) return;
      st.textContent = [
        S.renderer ? 'three r' + (W.__THREE__ || '?') : 'no renderer yet',
        S.mainScene ? 'scene ✓' : 'scene …',
        S.presenting ? 'VR ●' : S.preview ? 'SBS' : '',
        S.log[S.log.length - 1] || '',
      ].filter(Boolean).join(' · ');
    },
  };
  const KEYS = { KeyV: 'vr', KeyT: 'test', KeyP: 'sbs', KeyH: 'hide', KeyC: 'chase', KeyR: 'rc', KeyM: 'menu', KeyU: 'hud', KeyX: 'exit', KeyS: 'settings',
    KeyI: 'fwd', KeyK: 'back', KeyO: 'up', KeyL: 'down', Digit0: 'reset' };
  W.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return; // the game ignores Alt combos
    const a = KEYS[e.code]; if (!a) return;
    e.preventDefault(); e.stopPropagation();
    ui.act(a, e.shiftKey);
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui.mount);
  else ui.mount();
  setInterval(() => ui.refreshStats(), 500);

  // the mouse position — for the cursor in VR; movement also brings up the script panel in VR for 3 s
  W.addEventListener('mousemove', (e) => { S.mouse.x = e.clientX; S.mouse.y = e.clientY; S.mouse.t = performance.now(); }, true);

  // The game opens some menus (trail select, settings) as a modal <dialog> (showModal):
  // everything outside it is dimmed and doesn't respond to clicks — our panel included. While such a window is open,
  // move the panel inside it.
  setInterval(() => {
    if (!ui.el) return;
    let modal = null;
    for (const d of document.querySelectorAll('dialog[open]')) {
      try { if (d.matches(':modal')) modal = d; } catch (_) {}
    }
    const want = modal || document.body;
    if (ui.el.parentElement !== want) want.appendChild(ui.el);
  }, 250);

  navigator.xr?.isSessionSupported?.('immersive-vr').then(
    (ok) => log(ok ? 'WebXR immersive-vr: available' : 'WebXR immersive-vr: unavailable (headset/runtime not connected?)'),
    () => {}
  );
})();
