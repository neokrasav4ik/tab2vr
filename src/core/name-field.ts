/** A field that asks who is playing: by its own words, or by the few that stand beside it. */
const NAME = /\b(name|nick(name)?|callsign|username|player|pilot|handle)\b|(^|\s)(имя|ник|позывной)/i, OTHER = /mail|password|search|chat|message|code|room|server|find/i;
const BESIDE = 160; // letters: more is not a label of the field, but a whole menu

const parentOf = (el: Element): Element | null => el.parentElement ?? (el.getRootNode() as ShadowRoot).host ?? null;

export function asksName(input: HTMLInputElement): boolean {
  if (input.type !== 'text' || input.readOnly) return false;
  const own = [input.name, input.id, input.placeholder, input.autocomplete, input.getAttribute('aria-label'), ...[...(input.labels ?? [])].map((l) => l.textContent)].join(' ').replace(/([a-z])([A-Z])|[_-]+/g, '$1 $2');
  if (OTHER.test(own)) return false;
  if (NAME.test(own)) return true;
  for (let e = parentOf(input), i = 0; e && i < 3; e = parentOf(e), i++) {
    const words = (e as HTMLElement).innerText?.trim() ?? '';
    if (words.length > BESIDE || OTHER.test(words)) return false;
    if (NAME.test(words)) return true;
  }
  return false;
}
