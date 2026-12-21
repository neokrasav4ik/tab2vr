// Runs in the page's own world at document_start, only on sites the user has turned on.
import { profiles } from '../../profiles';
import { start } from '../core';

declare const __VERSION__: string;

start(window, profiles, __VERSION__);
