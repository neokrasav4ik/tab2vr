// Pages stop their game when their window is no longer the one in front. With the headset on the player can't even see that,
// and plays on: during a session such pages are not told.

const TOLD = ['blur', 'visibilitychange', 'webkitvisibilitychange'] as const;

/** Has to come before the scripts of the page. */
export function stayAwake(win: Window & typeof globalThis, inVr: () => boolean): void {
  const { document: doc, Document } = win;
  for (const type of TOLD) win.addEventListener(type, (e) => {
    if (inVr() && (e.target === win || e.target === doc)) e.stopImmediatePropagation(); // an input may lose the focus
  }, true);
  const fake = (name: 'hidden' | 'visibilityState', value: unknown) => {
    const own = Object.getOwnPropertyDescriptor(Document.prototype, name)?.get;
    if (own) Object.defineProperty(doc, name, { configurable: true, get: () => (inVr() ? value : own.call(doc)) });
  };
  fake('hidden', false);
  fake('visibilityState', 'visible');
  const hasFocus = doc.hasFocus.bind(doc);
  doc.hasFocus = () => inVr() || hasFocus();
}
