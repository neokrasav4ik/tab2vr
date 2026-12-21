import type { Profile } from '../src/core/profile';
import lightcone from './lightcone.json';
import oldLondonBridge from './old-london-bridge.json';
import ridgeline from './ridgeline-mtb.json';

// JSON has no tuples, so its button pairs are typed as plain arrays.
export const profiles = [ridgeline, oldLondonBridge, lightcone] as unknown as Profile[];
