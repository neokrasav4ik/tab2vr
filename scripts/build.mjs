// Builds the extension (dist/extension), the userscript, and the test scenes (dist/test).
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const common = { bundle: true, target: 'chrome120', legalComments: 'none', define: { __VERSION__: JSON.stringify(version) } };
await rm('dist', { recursive: true, force: true });
await Promise.all(['dist/extension', 'dist/test'].map((d) => mkdir(d, { recursive: true })));

const header = `// ==UserScript==
// @name         tab2vr
// @namespace    https://github.com/neokrasav4ik/tab2vr
// @version      ${version}
// @description  Open three.js websites and games in PCVR via WebXR
// @match        https://ridgeline-mtb.vercel.app/*
// @match        https://old-london-bridge-1600.denis-shiryaev.chatgpt.site/*
// @match        https://edge2.uk/lc*
// @match        https://bfcm.shopify.com/*
// @match        https://playvoltane.com/play/*
// @match        https://sundowntrails.com/*
// @match        https://what-the-water-keeps.vercel.app/*
// @match        https://skyflare-game.vercel.app/*
// @match        https://x.danielfarina.com/*
// @match        https://games.deni.io/games/rally/*
// @match        https://starknightt.github.io/golden-line/*
// @match        https://glider.game/*
// @match        https://dead-headway.vercel.app/*
// @match        https://survivethenightgame.com/*
// @match        https://red-sands.vercel.app/*
// @match        https://riffshift.wasd.fly/*
// @match        https://www.londonrush.online/*
// @match        https://londonrush.online/*
// @match        https://starknightt.github.io/skate-park/*
// @match        https://planet0drive.vercel.app/*
// @match        https://abyssal-infinite.wasd.fly/*
// @match        https://bikenyc.netlify.app/*
// @match        https://html-classic.itch.zone/html/21740611/*
// @match        https://pelagos.wasd.fly/*
// @match        http://127.0.0.1:37269/*
// @run-at       document-start
// @grant        none
// ==/UserScript==`;

const manifest = { ...JSON.parse(await readFile('src/extension/manifest.json', 'utf8')), version };

// The WebXR emulator drives its frames with requestAnimationFrame; give it the browser's own one,
// as a real headset doesn't depend on what the page (or tab2vr) does with it.
const emulator = build({
  ...common, entryPoints: ['tests/e2e/emulator.ts'], outfile: 'dist/test/emulator.js', format: 'iife',
  banner: { js: 'var __nativeRAF = window.requestAnimationFrame.bind(window);' },
  define: { ...common.define, 'globalThis.requestAnimationFrame': '__nativeRAF' },
});

const scene = (three) => build({
  ...common, entryPoints: ['fixtures/scene.ts'], outfile: `dist/test/${three}.js`, format: 'esm', alias: { three },
});

await Promise.all([
  build({ ...common, entryPoints: ['fixtures/webgpu.ts'], outfile: 'dist/test/webgpu.js', format: 'esm', target: 'chrome140' }),
  build({ ...common, entryPoints: ['fixtures/direct.ts'], outfile: 'dist/test/direct.js', format: 'esm', target: 'chrome140' }),
  build({ ...common, entryPoints: ['tests/e2e/depth-probe.ts'], outfile: 'dist/test/depth-probe.js', format: 'iife' }),
  build({ ...common, entryPoints: ['tests/e2e/emulator-webgpu.ts'], outfile: 'dist/test/emulator-webgpu.js', format: 'iife' }),
  build({
    ...common, entryPoints: ['src/extension/background.ts', 'src/extension/popup.ts'], outdir: 'dist/extension', format: 'esm',
  }),
  build({ ...common, entryPoints: ['src/extension/inject.ts'], outdir: 'dist/extension', format: 'iife' }),
  build({ ...common, entryPoints: ['src/userscript/main.ts'], outfile: 'dist/tab2vr.user.js', format: 'iife', banner: { js: header } }),
  cp('src/extension/popup.html', 'dist/extension/popup.html'),
  cp('src/extension/icons', 'dist/extension/icons', { recursive: true, filter: (f) => !f.endsWith('.svg') }),
  writeFile('dist/extension/manifest.json', JSON.stringify(manifest, null, 2)),
  emulator, scene('three'), scene('three-r150'), scene('three-r128'),
  cp('fixtures/index.html', 'dist/test/index.html'),
  cp('fixtures/frame.html', 'dist/test/frame.html'),
  cp('fixtures/other.html', 'dist/test/other.html'),
]);
console.log('built tab2vr ' + version);
