// Pages without a profile: up and down for who flies, the names of the buttons in VR, and the ring for what has no button. All of it in one place.
import { AloftWatch, Climb } from './aloft';
import { choicesOf, PadNames, rowsOf, type State } from './button-labels';
import type { ControlChoice, Vec } from './controls';
import type { Ray } from './flat-screen';
import { HandCards, Ring } from './hand-cards';
import type { Hand, Pads, VirtualGamepad } from './input';
import type { KeySender } from './keys';
import { readSources, type Said } from './page-source';
import type { Rig } from './rig';
import type { Scene, WebGLRenderer, WebGLRenderTarget } from './three';

const CHOSEN_MS = 140; // how long the page sees what was chosen from the ring
const NOW_MS = 300; // the page's hints for the moment are looked at so often
const TIMES = 3; // the news that he flies is told so often, and then only shown

export interface HelpHost {
  win: Window & typeof globalThis;
  controls: ControlChoice;
  gamepad: VirtualGamepad;
  keys: KeySender;
  note(text: string): void;
  error(what: string, e: unknown): void;
}

export class ButtonHelp {
  readonly names = new PadNames();
  readonly aloft = new AloftWatch();
  readonly ring = new Ring();
  private readonly climb = new Climb();
  private said: Said | null = null;
  private asked = false;
  private cards: HandCards | null = null;
  private failed: Scene | null = null;
  private told = 0;
  private nowAt = 0;
  private readonly news = new Map<string, number>();
  private stale = true;
  private fresh = false;
  private aims = false;
  private looks = false;
  private choices: ReturnType<typeof choicesOf> = [];
  private rows: ReturnType<typeof rowsOf> = [];
  shown: string | null = null;

  constructor(private readonly on: HelpHost) {}

  /** The page's scripts, once: they may say what no text on the page says yet. */
  readScripts(): void {
    if (this.asked) return;
    this.asked = true;
    try { readSources(this.on.win, (said) => { this.said = said; this.names.take(said.pad); this.stale = true; if (said.keys.length || Object.keys(said.pad).length) this.on.note(`controls: the scripts name ${said.keys.length} keys, ${Object.keys(said.pad).length} buttons of a gamepad`); }); } catch (e) { this.on.error('scripts of the page', e); }
  }

  /** The words of the page have been read again: now the rest. True: there is something new about its keys. */
  read(body: Element): boolean {
    if (this.on.controls.channel === 'gamepad' && this.names.read(body)) { this.stale = true; this.on.note('controls: the page names the buttons of the gamepad'); }
    const { said } = this;
    if (!said?.keys.length) return false;
    const { keys } = said;
    said.keys = [];
    return this.on.controls.words.readList(keys);
  }

  /** The controls are others now, or their words. */
  changed(): void { this.stale = true; }

  begin(): void { this.aloft.forget(); this.stale = true; }
  end(): void { this.shown = null; this.on.gamepad.chosen.clear(); this.ring.open = false; }

  private get state(): State {
    const { controls } = this.on;
    return { channel: controls.channel, keys: controls.keys, words: controls.words, pad: this.names, aims: this.aims, looks: this.looks, aloft: this.aloft.aloft, drives: controls.wheel || controls.words.way === 'drive', flies: controls.flies };
  }

  /** Once per headset frame, before the page reads its controls. */
  poll(pads: Pads, place: { pos: Vec; pitch: number }, plays: boolean, aims: boolean, looks: boolean, now: number): void {
    const { controls, gamepad, keys } = this.on, { gate } = gamepad;
    if (aims !== this.aims || looks !== this.looks) { this.aims = aims; this.looks = looks; this.stale = true; }
    const { left, right } = pads, moves = Math.hypot(left?.axes[2] ?? 0, left?.axes[3] ?? 0) > 0.3;
    if (!plays || !aims) { if (this.aloft.aloft) { this.aloft.forget(); this.stale = true; } }
    else if (this.aloft.poll(moves, place.pos, place.pitch, now)) {
      this.stale = true;
      if (this.aloft.aloft) { this.on.note('controls: he flies, the right stick takes him up and down'); if (this.told++ < TIMES) this.cards?.watch.announce(now); }
    }
    if (plays && now - this.nowAt > NOW_MS) {
      this.nowAt = now;
      const { words } = this.on.controls;
      if ([words.readNow(), this.names.readNow()].some(Boolean)) {
        this.stale = true;
        // "Fly" on a button that was "Run" a moment ago: nobody would look for it there.
        for (const said of [...words.now, ...this.names.now]) { const id = said.join(), n = this.news.get(id) ?? 0; this.news.set(id, n + 1); if (n < 2) this.fresh = true; }
      }
    }
    if (this.stale) { this.stale = false; this.rows = rowsOf(this.state); this.choices = choicesOf(this.state); if (this.choices.length) this.rows.push({ hand: 'right', part: 'stick', how: 'press + tilt', icon: '⭕', text: 'More' }); if (this.fresh && this.rows.some((r) => r.now)) this.cards?.watch.announce(now); this.fresh = false; }
    const was = this.ring.open, { took } = this.ring.poll(right, controls.channel ? this.choices.length : 0, now, gate.hides('right', 3));
    if (this.ring.open) {
      if (!was) keys.forget('right-stick-press');
      gate.capture('right', 'stick');
      gate.capture('right', 3);
    }
    const it = took === null ? undefined : this.choices[took];
    if (!it) return;
    const set: Set<string | number> = it.button !== undefined ? gamepad.chosen : keys.chosen, what = it.button ?? it.code!;
    set.add(what);
    this.on.win.setTimeout(() => set.delete(what), CHOSEN_MS);
  }

  /** The page looks up or down while he flies and the stick is pushed. */
  pitch(hand: number, stick: { x: number; y: number }, now: number): number {
    const up = this.aloft.aloft && Math.abs(stick.y) > Math.abs(stick.x) ? -stick.y : 0;
    return this.climb.poll(up, hand, now);
  }
  /** The stick forward and back has a meaning of its own: pulled back it does not turn the player about. */
  get takesStick(): boolean { return this.aloft.aloft || !!this.on.controls.keys['right-stick-down']; }

  draw(renderer: WebGLRenderer, main: Scene, target: WebGLRenderTarget | null, render: WebGLRenderer['render'], rig: Rig, plays: boolean, rays: Partial<Record<Hand, Ray>>, now: number): void {
    if (this.cards?.renderer !== renderer) {
      if (this.failed === main) return;
      try { this.cards = new HandCards(this.on.win.document, renderer, main, target, this.ring); } catch (e) { this.failed = main; this.on.error('no pictures of the controllers', e); return; }
    }
    this.cards!.rows = this.rows;
    this.cards!.choices = this.choices;
    this.shown = this.cards!.draw(render, rig, plays, rays, now);
  }

  get report(): object { return { rows: this.rows.map((r) => `${r.hand} ${r.part} ${r.how} ${r.text}`.replace(/ +/g, ' ')), ring: this.choices.map((c) => `${c.code ?? 'pad' + c.button} ${c.text}`), aloft: this.aloft.aloft, shown: this.shown }; }
}
