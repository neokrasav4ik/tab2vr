// WebXR emulator (iwer) as a page script: a headset without a headset.
import { metaQuest3, XRDevice } from 'iwer';

const device = new XRDevice(metaQuest3);
device.installRuntime({ forceInstall: true });
device.stereoEnabled = true;
device.position.set(0, 1.6, 0);
Object.assign(window, { __xrDevice: device });
