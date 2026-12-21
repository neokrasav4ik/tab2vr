import { profiles } from '../../profiles';
import { start } from '../core';

declare const unsafeWindow: (Window & typeof globalThis) | undefined;
declare const __VERSION__: string;

start(typeof unsafeWindow !== 'undefined' ? unsafeWindow : window, profiles, __VERSION__);
