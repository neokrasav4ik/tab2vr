# tab2vr

Open three.js websites and games in PCVR. A browser extension for Chrome and Edge that puts you inside the page's 3D scene through WebXR.

Early development: expect many sites not to work yet.

## Install

1. Download `tab2vr-extension.zip` from [Releases](https://github.com/neokrasav4ik/tab2vr/releases) and unpack it.
2. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, press **Load unpacked** and pick the unpacked folder.

## Use

1. Connect the headset to the PC (Virtual Desktop, Link, SteamVR).
2. Open a site, click the tab2vr icon and press **VR on this site**. The page reloads.
3. Start the game and press **Enter VR** at the top of the page.

| Action | Keyboard | Controllers |
|---|---|---|
| Enter / exit VR | Alt+V / Alt+X | hold Y for 1.5 s to exit |
| Recenter | Alt+R | hold the left stick for 0.8 s |
| Settings | Alt+S | hold the right stick for 0.8 s |
| Move the view | Alt+I / K forward, back; Alt+O / L up, down (with Shift: bigger steps); Alt+0 reset | |
| View from behind | Alt+C | |
| Page menus in VR | Alt+M | |
| HUD during play | Alt+U | |
| Hide the panel | Alt+H | |

Controllers act as a standard gamepad. The page's menus appear on a screen in front of you; use the mouse to press things on it, including the settings.
Settings are remembered for each site. If the picture stutters, lower **Resolution** (then press **Restart VR**) or make shadows cheaper. If something goes wrong, press **Copy diagnostics** and attach the text to an [issue](https://github.com/neokrasav4ik/tab2vr/issues).

## Build

```
npm ci
npm run build      # dist/extension, dist/tab2vr.user.js
npm run check      # types and unit tests
npx playwright install chromium
npm run e2e        # browser tests with an emulated headset
```

## License

AGPL-3.0
