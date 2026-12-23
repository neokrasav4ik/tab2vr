// WebXR emulator (iwer) as a page script: a headset without a headset.
import { metaQuest3, XRDevice } from 'iwer';

const device = new XRDevice(metaQuest3), { userAgent } = navigator;
device.installRuntime({ forceInstall: true });
// The headset hangs on a computer, and its browser says so. With the name of the headset's own browser three.js throws samples away early, and pages take it for a phone.
Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
device.stereoEnabled = true;
device.position.set(0, 1.6, 0);
Object.assign(window, { __xrDevice: device });
