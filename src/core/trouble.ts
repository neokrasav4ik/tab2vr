// What to tell the player when the graphics card or the memory gives up.

const MEMORY = /out[ _]?of[ _]?memory|0x8007000E|allocation failed|not enough memory/i;

export const OUT_OF_MEMORY = 'The PC has run out of memory: close other programs, reload the page, and check that the Windows paging file is turned on (see “White picture or crashes” in the README)';
export const GRAPHICS_LOST = 'The graphics card has stopped working for this page: reload it. If it happens again, the PC may be out of memory: close other programs and check that the Windows paging file is turned on (see “White picture or crashes” in the README)';
/** Many games prepare their sky and lights only once, while they load. */
export const GRAPHICS_BACK = 'The graphics card was lost for a moment and works again. If the picture is dark or parts of it are missing, reload the page';

/** An error of the browser, WebGPU or the page, or its text. */
export function isOutOfMemory(error: unknown): boolean {
  if (typeof error === 'string') return MEMORY.test(error);
  const e = error as { message?: unknown; constructor?: { name?: string } } | null | undefined;
  return e?.constructor?.name === 'GPUOutOfMemoryError' || MEMORY.test(String(e?.message ?? ''));
}
