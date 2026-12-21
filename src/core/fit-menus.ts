// Menus of the page that don't fit its window are made smaller while in VR, so that everything is on the screen at once, without scrolling.

const MIN_ZOOM = 0.5;

interface Fitted { key: string; zoom: number; before: string }

export class MenuFitter {
  private readonly fitted = new Map<HTMLElement, Fitted>();

  constructor(private readonly win: Window) {}

  /** `selector`: the page's scrolling containers. */
  update(selector: string): void {
    const { innerWidth, innerHeight, document } = this.win;
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      if (!el.checkVisibility()) continue;
      const known = this.fitted.get(el);
      const key = `${innerWidth}×${innerHeight} ${el.innerHTML}`;
      if (known?.key === key && (known.zoom === MIN_ZOOM || !overflows(el))) continue;
      const before = known ? known.before : el.style.zoom;
      // From the full size again: the new contents may need less room.
      el.style.zoom = before;
      let zoom = 1;
      for (let i = 0; i < 6 && zoom > MIN_ZOOM && overflows(el); i++) {
        zoom = Math.max(MIN_ZOOM, zoom * (el.clientHeight / el.scrollHeight) * 0.99);
        el.style.zoom = String(zoom);
      }
      this.fitted.set(el, { key, zoom, before });
    }
  }

  restore(): void {
    for (const [el, { before }] of this.fitted) el.style.zoom = before;
    this.fitted.clear();
  }
}

function overflows(el: Element): boolean { return el.scrollHeight > el.clientHeight + 1; }
