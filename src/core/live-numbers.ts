// Numbers of an instrument: a speed, a clock, a count. Reading the whole page takes many small pieces, and by the end of it a number that was
// read in the first one is old. So those that are on our screen are looked at by themselves: only the text, and the place only of what has changed.

import type { Rect, TextItem } from './page-ui';

/** A text of the page with a number in it, shown as it is. Pages put a new text into the same element: it is found by its place there. */
export interface LiveNumber { item: TextItem; el: Element; at: number; raw: string; upper: boolean; r: Rect }

const DIGITS = /[\d.,:+\-−\s]+/g;
/** What stays the same when only the number changes. Other words may name a key, and those are read with the whole page. */
const around = (s: string): string => s.replace(DIGITS, '#');

export const tidy = (s: string): string => s.replace(/\s+/g, ' ').trim();
export const hasNumber = (s: string): boolean => /\d/.test(s);

export function liveNumber(node: Text, item: TextItem, raw: string, upper: boolean): LiveNumber | null {
  const el = node.parentElement;
  if (!el) return null;
  let at = 0;
  for (let n = node.previousSibling; n; n = n.previousSibling) at++;
  const { x, y, w, h } = item;
  return { item, el, at, raw, upper, r: { x, y, w, h } };
}

/** Brings the items up to date. Returns the places that look different now, the old and the new ones. */
export function refresh(live: readonly LiveNumber[]): Rect[] {
  const out: Rect[] = [];
  let range: Range | null = null;
  for (const l of live) {
    const node = l.el.childNodes[l.at];
    if (node?.nodeType !== 3 || !l.el.isConnected) continue;
    const raw = (node as Text).data;
    if (raw === l.raw || !hasNumber(raw) || around(raw.trim()) !== around(l.raw.trim())) continue;
    range ??= l.el.ownerDocument.createRange();
    range.selectNodeContents(node);
    const rects = range.getClientRects(), r = rects[0];
    if (rects.length !== 1 || !r!.width || !r!.height) continue;
    const now = { x: Math.round(r!.left), y: Math.round(r!.top), w: Math.round(r!.width), h: Math.round(r!.height) }, { item } = l, text = tidy(raw);
    out.push({ x: item.x, y: item.y, w: item.w, h: item.h });
    item.text = l.upper ? text.toUpperCase() : text;
    item.x += now.x - l.r.x; item.y += now.y - l.r.y; item.w += now.w - l.r.w; item.h += now.h - l.r.h;
    out.push({ x: item.x, y: item.y, w: item.w, h: item.h });
    l.raw = raw; l.r = now;
  }
  return out;
}
