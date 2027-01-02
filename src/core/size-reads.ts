// Pages that ask for the size of their window in every frame of their own, and never listen to a new one. Whatever they are told between two frames is
// forgotten by the next, and each eye gets the picture of the monitor. So those who ask are told the size of an eye one after another, for a frame or
// two each, until the world comes out in its shape. From then on only that one sees an eye: what else the page puts on the monitor (words over the
// world, menus) still belongs into the real window.

const NEAR = 2; // calls that tell who asks: the function itself, and where it is called
const LOOKS = 2; // frames until all have asked
const TRIES = 2; // frames for each of them: a page may draw first, and ask then
const MOST = 40;

const lines = (stack = ''): string[] => stack.split('\n').filter((l) => /^\s*at /.test(l)).map((l) => l.trim());
/** The file of a call, without the place in it. */
export const file = (line = ''): string => /\(?([^\s(]*):\d+:\d+\)?$/.exec(line)?.[1] ?? '';

export class SizeReads {
  private readonly askers = new Set<string>();
  private readonly undo: Array<() => void> = [];
  /** Which of the askers is told, null: they are still being found. */
  private at: string | null = null;
  private frames = 0;
  private readonly ours: string;
  /** null: not known yet. */
  found: boolean | null = null;

  /** `size`: what the right one is to see, in px. `boxes`: the canvas, and what it is in. `ratio`: pixels to a px. */
  constructor(private readonly win: Window, boxes: readonly HTMLElement[], private readonly size: () => readonly [number, number], ratio: () => number = () => 1) {
    this.ours = file(this.calls(null, 1)[0]);
    this.watch(win, 'innerWidth', () => this.size()[0]);
    this.watch(win, 'innerHeight', () => this.size()[1]);
    this.watch(win, 'devicePixelRatio', ratio);
    for (const el of boxes) for (const [k, i] of [['clientWidth', 0], ['offsetWidth', 0], ['clientHeight', 1], ['offsetHeight', 1]] as const) this.watch(el, k, () => this.size()[i]);
  }

  private watch(o: object, k: string, told: () => number): void {
    const own = Object.getOwnPropertyDescriptor(o, k);
    if (own && !own.configurable) return;
    let from = own;
    for (let p = Object.getPrototypeOf(o) as object | null; !from && p; p = Object.getPrototypeOf(p) as object | null) from = Object.getOwnPropertyDescriptor(p, k);
    if (!from) return;
    const { get, value } = from;
    const seen = (): unknown => (this.isTold(seen) ? told() : get ? get.call(o) : value);
    Object.defineProperty(o, k, { configurable: true, enumerable: true, get: seen, set: (v: unknown) => { Object.defineProperty(o, k, { value: v, configurable: true, writable: true, enumerable: true }); } });
    this.undo.push(() => {
      if (Object.getOwnPropertyDescriptor(o, k)?.get !== seen) return;
      if (own) Object.defineProperty(o, k, own); else delete (o as Record<string, unknown>)[k];
    });
  }

  /** Who has called `below`, the innermost first. */
  private calls(below: (() => unknown) | null, deep: number): string[] {
    const E = Error as ErrorConstructor & { captureStackTrace?(o: object, below?: unknown): void }, own = E as { prepareStackTrace?: unknown };
    if (!E.captureStackTrace) return [];
    const { stackTraceLimit } = E, { prepareStackTrace } = own, at: { stack?: string } = {};
    try {
      E.stackTraceLimit = deep;
      own.prepareStackTrace = undefined;
      if (below) E.captureStackTrace(at, below); else E.captureStackTrace(at);
      return lines(at.stack);
    } finally { E.stackTraceLimit = stackTraceLimit; own.prepareStackTrace = prepareStackTrace; }
  }

  private isTold(below: () => unknown): boolean {
    if (this.found === false) return false;
    const [asks, ...callers] = this.calls(below, NEAR);
    if (!asks || (this.ours && file(asks) === this.ours)) return false;
    const who = `${asks.replace(/:\d+:\d+\)?$/, '')} < ${callers.join(' < ')}`; // wherever in that function: its shape belongs to its size
    if (this.at === null && this.askers.size < MOST) this.askers.add(who);
    return who === this.at;
  }

  /** After each frame. `right`: the world has come out in the shape that was told. */
  frame(right: boolean): void {
    if (this.found !== null) return;
    if (this.at !== null && right) { this.found = true; return; }
    if (++this.frames < (this.at === null ? LOOKS : TRIES)) return;
    this.frames = 0;
    const all = [...this.askers], next = all[this.at === null ? 0 : all.indexOf(this.at) + 1];
    if (next === undefined) { this.found = false; this.dispose(); } else this.at = next;
  }

  dispose(): void { for (const back of this.undo.splice(0)) back(); }
}
