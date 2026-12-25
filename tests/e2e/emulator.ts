// WebXR emulator (iwer) as a page script: a headset without a headset.
import { metaQuest3, XRDevice } from 'iwer';

// A computer has one headset: a frame of the same site gets the one of the page around it.
const around = (() => { try { return parent === window ? undefined : (parent as typeof window).__xrDevice; } catch { return undefined; } })();
const device = around ?? new XRDevice(metaQuest3), { userAgent } = navigator;
if (around) {
  for (const name of Object.getOwnPropertyNames(parent)) if (/^XR[A-Z]/.test(name)) Object.defineProperty(window, name, { value: (parent as unknown as Record<string, unknown>)[name], configurable: true, writable: true });
  Object.defineProperty(navigator, 'xr', { value: parent.navigator.xr, configurable: true });
  for (const { prototype } of [WebGLRenderingContext, WebGL2RenderingContext]) prototype.makeXRCompatible = async () => {};
} else device.installRuntime({ forceInstall: true });
// The headset hangs on a computer, and its browser says so. With the name of the headset's own browser three.js throws samples away early, and pages take it for a phone.
Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
if (!around) {
  device.stereoEnabled = true;
  device.position.set(0, 1.6, 0);
}
Object.assign(window, { __xrDevice: device });
