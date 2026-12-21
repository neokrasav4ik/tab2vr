import type { Profile } from '../src/core/profile';
import oldLondonBridge from './old-london-bridge.json';
import ridgeline from './ridgeline-mtb.json';

// JSON has no tuples, so its button pairs are typed as plain arrays.
export const profiles = [ridgeline, oldLondonBridge] as unknown as Profile[];
