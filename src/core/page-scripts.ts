// Changes in the page's own script, for the few things that can't be reached from outside: which parts of its world a page
// that draws with WebGPU itself leaves out, because its flat view doesn't show them.
// Only for scripts that are part of the page. The parser lets observers look at such a script before it runs.
import type { Log } from './log';

export interface ScriptPatch {
  /** A regular expression. Names in a packed script change with every version of the page: catch them in groups. */
  find: string;
  /** As for `String.replace`. It must do what the page did for as long as there is no VR. */
  replace: string;
}

/** Null: it doesn't fit exactly once, and nothing is changed. */
export function patchText(text: string, { find, replace }: ScriptPatch): string | null {
  const all = [...text.matchAll(new RegExp(find, 'g'))];
  return all.length === 1 ? text.replace(new RegExp(find), replace) : null;
}

export function patchPageScripts(win: Window & typeof globalThis, patches: readonly ScriptPatch[], log: Log): void {
  const { document: doc } = win;
  let left = [...patches];
  const look = (node: Node) => {
    const script = node.nodeType === 3 ? node.parentElement : (node as Element);
    if (script?.localName !== 'script' || script.hasAttribute('src')) return;
    for (const part of script.childNodes) {
      const text = part as Text; // the same node: the parser may still be adding to it
      if (text.nodeType === 3) left = left.filter((p) => {
        const changed = patchText(text.data, p);
        if (changed !== null) text.data = changed;
        return changed === null;
      });
    }
  };
  const observer = new win.MutationObserver((records) => {
    for (const { type, target, addedNodes } of records) { if (type === 'characterData') look(target); else addedNodes.forEach(look); }
    if (!left.length) observer.disconnect();
  });
  observer.observe(doc, { childList: true, characterData: true, subtree: true });
  doc.addEventListener('DOMContentLoaded', () => {
    observer.disconnect();
    for (const p of left) log.info('the page has changed, a script patch does not fit: ' + p.find.slice(0, 60));
  }, { once: true });
}

/** The page's 2D canvases that the screen in VR shows, too, stay where we can read them without waiting for the graphics card. */
export function keepPicturesNear(win: Window & typeof globalThis, selector: string): void {
  const proto = win.HTMLCanvasElement.prototype, own = proto.getContext as (this: HTMLCanvasElement, ...a: unknown[]) => RenderingContext | null;
  proto.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
    return own.call(this, type, type === '2d' && this.matches(selector) ? { ...options, willReadFrequently: true } : options);
  } as typeof proto.getContext;
}
