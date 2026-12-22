import type { Profile } from '../src/core/profile';
import abyssalInfinite from './abyssal-infinite.json';
import pelagos from './pelagos.json';
import bfcm from './bfcm.json';
import bikeNyc from './bike-nyc.json';
import deadHeadway from './dead-headway.json';
import glider from './glider.json';
import goldenLine from './golden-line.json';
import gravelRally from './gravel-rally.json';
import hellDebug from './hell-debug.json';
import lightcone from './lightcone.json';
import londonRush from './london-rush.json';
import oldLondonBridge from './old-london-bridge.json';
import planet0Drive from './planet0-drive.json';
import redSands from './red-sands.json';
import riffshift from './riffshift.json';
import ridgeline from './ridgeline-mtb.json';
import skatepark from './skatepark.json';
import skyflare from './skyflare.json';
import squadronX from './squadron-x.json';
import sundownTrails from './sundown-trails.json';
import surviveTheNight from './survive-the-night.json';
import tailfin from './tailfin.json';
import voltane from './voltane.json';
import waterKeeps from './what-the-water-keeps.json';

// JSON has no tuples, so its button pairs are typed as plain arrays.
export const profiles = [ridgeline, oldLondonBridge, lightcone, bfcm, voltane, sundownTrails, waterKeeps, skyflare, goldenLine, tailfin, glider, squadronX, gravelRally, deadHeadway, surviveTheNight, redSands, riffshift, londonRush, skatepark, planet0Drive, abyssalInfinite, hellDebug, pelagos, bikeNyc] as unknown as Profile[];
