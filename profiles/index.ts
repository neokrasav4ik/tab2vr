import type { Profile } from '../src/core/profile';
import bfcm from './bfcm.json';
import lightcone from './lightcone.json';
import oldLondonBridge from './old-london-bridge.json';
import ridgeline from './ridgeline-mtb.json';
import skyflare from './skyflare.json';
import sundownTrails from './sundown-trails.json';
import voltane from './voltane.json';
import waterKeeps from './what-the-water-keeps.json';

// JSON has no tuples, so its button pairs are typed as plain arrays.
export const profiles = [ridgeline, oldLondonBridge, lightcone, bfcm, voltane, sundownTrails, waterKeeps, skyflare] as unknown as Profile[];
