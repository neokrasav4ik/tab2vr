import { expect, it } from 'vitest';
import { dragsIn } from '../../src/core/key-words';

it.each(['Drag to look around. Hold the right mouse button to focus', 'RIGHT STROKEDRAG TO LOOK · WASD TO SWIM', 'Drag the mouse to look', 'Click and drag to orbit', 'On touch screens use your left thumb. Drag to look around.', 'drag to rotate the camera'])('%s: a drag turns the view', (t) => expect(dragsIn(t)).toBe(true));
it.each(['Drag right to look', 'On touch screens drag to look', 'Drag to look for clues', 'Drag to rotate the piece', 'Drag the block to the exit', 'const drag = look'])('%s: it does not', (t) => expect(dragsIn(t)).toBe(false));
