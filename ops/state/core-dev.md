# STATE: Разработчик ядра
Обновлено: 21.12.2026 (заготовка от Стратега, смен ещё не было)

## Сейчас
Каркас начат: `package.json` (TypeScript 7, esbuild, vitest, three 0.188 как devDep для фикстур/типов, iwer, @playwright/test 1.63),
`tsconfig.json`, `src/core/log.ts` (лог с зеркалом в localStorage + перехват ошибок страницы).

## Следующий шаг
M0, минимальный сквозной путь на локальной фикстуре:
1. `src/core`: capture (хук `__THREE_DEVTOOLS__`, патч `getContext` → `xrCompatible`, поздний захват через `WeakMap.get`),
   passes (main / aux / post, выбор главной сцены), loop (rAF и `renderer.setAnimationLoop` → XR-кадры),
   session (обход Layers, масштаб буфера, watchdog), rig (камера игры + голова, ровный горизонт, recenter),
   input (контроллеры → стандартный геймпад по профилю), panel (кнопка Enter VR, статус, «скопировать диагностику»), diag.
2. `fixtures/`: сцена three с режимами `?mode=raf|animloop|composer` (EffectComposer + OutputPass).
3. e2e: Playwright + **iwer** (npm-пакет Meta, эмулятор WebXR; `new XRDevice(metaQuest3).installRuntime()`), вход в VR кликом.
4. `src/extension`: MV3, background регистрирует MAIN-world `document_start` скрипт через `chrome.scripting.registerContentScripts`
   только для включённых сайтов (не на всех сайтах сразу: `xrCompatible` на чужих страницах может переключать GPU).
5. `src/userscript`: та же сборка с заголовком Tampermonkey.

## Заявки от других ролей
—

## Решения роли
- three не импортируется в рантайме: классы берутся из объектов игры (`cam.constructor` и т.п.), типы — `import type` из `three`.
- Классификатор проходов как в прототипе: `!scene.isScene` или (цель null и камера не перспективная) → post (пропуск в XR);
  остальное не-главное → aux (рисуется с `xr.enabled=false`).
- Глобал для тестов и диагностики: `window.__tab2vr`.

## Ловушки
- В контейнере нет GPU: WebGL в Chromium идёт через SwiftShader (может понадобиться `--enable-unsafe-swiftshader`).
- Предустановленный Chromium: `/opt/pw-browsers`, не ставить Playwright заново.
- Живые сайты из облака недоступны — только локальные фикстуры.

## Ссылки
- Прототип: `prototypes/ridgeline/ridgeline-xr.user.js` (v0.4.3)
