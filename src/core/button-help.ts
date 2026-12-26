// Pages without a profile: up and down for who flies, the names of the buttons in VR, and the ring for what has no button. All of it in one place.
import { AloftWatch, Climb, TakeOff, type AirKeys, type Press } from './aloft';
import { airKeys, choicesOf, PadNames, rowsOf, type State } from './button-labels';
import type { ControlChoice, Vec } from './controls';
import { FirstSteps, OwnFlight } from './first-steps';
import type { Ray } from './flat-screen';
import { GpuPictures } from './gpu-screen';
import { type CardPicture, HandCards, type Head, Ring } from './hand-cards';
import type { Hand, Pads, VirtualGamepad } from './input';
import type { KeySender } from './keys';
import { readSources, type Said } from './page-source';
import type { Rig } from './rig';
import type { Scene, WebGLRenderer, WebGLRenderTarget } from './three';
import { OverPictures } from './vr-screen';

const RETRY_MS = 1000; // the page had nothing yet to make the pictures from
const CHOSEN_MS = 140; // how long the page sees what was chosen from the ring
const HELD_MS = 2200; // … and what it wants held down
const NOW_MS = 300; // the page's hints for the moment are looked at so often
const SOON_MS = 60; // while he takes off
const AFTER = 1500; // the pictures stay so long after the last thing they had to say about the sticks
const TIMES = 3; // the news that he flies is told so often, and then only shown

export interface HelpHost {
  win: Window & typeof globalThis;
  controls: ControlChoice;
  gamepad: VirtualGamepad;
  keys: KeySender;
  /** Our settings are open: the pictures are there, whatever is switched on. */
  asked?(): boolean;
  /** The player wants to see the pictures of the controllers. */
  shows(): boolean;
  note(text: string): void;
  error(what: string, e: unknown): void;
}

export class ButtonHelp {
  readonly names = new PadNames();
  readonly aloft = new AloftWatch();
  readonly ring = new Ring();
  private readonly steps = new FirstSteps();
  private readonly flight = new OwnFlight();
  private readonly climb = new Climb();
  private readonly takeOff = new TakeOff();
  /** what is pressed for the take-off */
  private holds = new Set<Press>();
  private leaves = false;
  private fly: Press | null = null;
  private said: Said | null = null;
  /** … and the words about the keys do not have it yet */
  private newKeys = false;
  private asked = false;
  private cards: HandCards | null = null;
  private over: OverPictures | null = null;
  private direct: GpuPictures | null = null;
  /** the scene the pictures could not be made from, and when: the page may still be loading it */
  private failed: { main: Scene; at: number } | null = null;
  private told = 0;
  private nowAt = 0;
  private readonly news = new Map<string, number>();
  private stale = true;
  private fresh = false;
  private aims = false;
  private looks = false;
  private choices: ReturnType<typeof choicesOf> = [];
  private rows: ReturnType<typeof rowsOf> = [];
  private pedals: Record<number, number> = {};
  shown: string | null = null;

  constructor(private readonly on: HelpHost) {}

  /** The page's scripts, once: they may say what no text on the page says yet. */
  readScripts(): void {
    if (this.asked) return;
    this.asked = true;
    try { readSources(this.on.win, (said) => { this.said = said; this.names.take(said.pad); const side = this.names.sideways; this.on.gamepad.sideways = side && (side.only ? 'only' : 'too'); this.stale = this.newKeys = true; if (said.keys.length || Object.keys(said.pad).length) this.on.note(`controls: the scripts name ${said.keys.length} keys, ${Object.keys(said.pad).length} buttons of a gamepad${side ? `, the left stick takes its D-pad: ${side.does}` : ''}`); }, (e) => this.on.error('a script of the page', e)); } catch (e) { this.on.error('scripts of the page', e); }
  }

  /** The words of the page have been read again: now the rest. True: there is something new about its keys. */
  read(body: Element): boolean {
    if (this.on.controls.channel === 'gamepad' && this.names.read(body, this.aloft.aloft || this.hangs)) { this.stale = true; this.on.note('controls: the page names the buttons of the gamepad'); }
    const { said } = this, { words } = this.on.controls;
    if (!said || !this.newKeys) return false;
    this.newKeys = false;
    words.scripted = { ...(said.pause && { pause: said.pause }), ...(said.menu && { menu: true }), ...(said.uses && { uses: said.uses }), ...(said.moves !== undefined && { moves: said.moves }), ...(said.reads && { reads: said.reads, arms: said.arms }) };
    const drags = !!said.drags && !words.dragLooks;
    words.dragLooks ||= drags;
    return [drags, words.readList(said.keys), !!said.pause, !!said.uses, 7 in this.names.pedals(words), said.moves === false, !!said.reads].some(Boolean);
  }

  /** The controls are others now, or their words. */
  changed(): void { this.stale = true; }

  /** What the page shows from above lies before the player: he can go round it, and the pictures of the controllers do not cover it. */
  set board(is: boolean) { if (is !== this.before) { this.before = is; this.stale = true; } if (this.cards) this.cards.high = is; }
  private before = false;

  begin(): void { this.aloft.forget(); this.flight.stop(); this.stale = true; }
  end(): void { this.on.gamepad.pedals = {}; this.shown = null; this.takeOff.stop(); this.hold(new Set()); this.on.gamepad.ahead = 0; this.on.gamepad.chosen.clear(); this.ring.open = false; }

  private get state(): State {
    const { controls } = this.on;
    return { channel: controls.channel, keys: controls.keys, words: controls.words, pad: this.names, aims: this.aims, looks: this.looks, aloft: this.aloft.aloft, drives: controls.wheel || controls.words.drives, flies: controls.flies, strolls: controls.strolls, round: this.before, untried: { left: this.steps.untried('left'), right: this.steps.untried('right') }, waits: this.flight.on, leaves: this.leaves, fly: this.air.known ?? null };
  }

  /** Once per headset frame, before the page reads its controls. */
  poll(pads: Pads, place: { pos: Vec; dir: Vec; pitch: number; yaw: number }, plays: boolean, aims: boolean, looks: boolean, now: number): void {
    const { controls, gamepad, keys } = this.on, { gate } = gamepad;
    if (aims !== this.aims || looks !== this.looks) { this.aims = aims; this.looks = looks; this.stale = true; }
    const { left, right } = pads, moves = Math.hypot(left?.axes[2] ?? 0, left?.axes[3] ?? 0) > 0.3;
    // What flies all the time is steered, and its right stick is the page's. A car or a boat rolls on by itself, and is not in the air for that.
    if (!plays || !aims || controls.flies || (controls.words.drives && controls.words.car) || (controls.channel === 'gamepad' && this.names.flies)) { if (this.aloft.aloft) { this.aloft.forget(); this.stale = true; } }
    else if (this.aloft.poll(moves, place.pos, place.pitch, now, this.hangs, place.yaw)) {
      this.stale = true;
      if (this.aloft.aloft) { this.on.note('controls: he flies, the right stick takes him up and down'); if (this.told++ < TIMES) this.cards?.watch.announce(now); }
    }
    this.watchStroll(pads, place, plays && controls.strolls, now);
    this.rise(right, plays && aims, moves, now);
    if (plays && now - this.nowAt > (this.takeOff.pressed.size ? SOON_MS : NOW_MS)) {
      this.nowAt = now;
      const { words } = this.on.controls;
      if ([words.readNow(), this.names.readNow(), words.readOffered(this.on.win.document)].some(Boolean)) {
        this.stale = true;
        // "Fly" on a button that was "Run" a moment ago: nobody would look for it there.
        for (const said of [...words.now, ...this.names.now, ...words.offered, ...[...this.names.asked].map(([b, a]) => [`pad${b}`, a.what])]) { const id = said.join(), n = this.news.get(id) ?? 0; this.news.set(id, n + 1); if (n < 2) this.fresh = true; }
      }
    }
    // While he chooses, nothing on the ring changes its place.
    if (this.stale && !this.ring.open) { this.stale = false; this.pedals = this.names.pedals(controls.words); this.rows = rowsOf(this.state); this.choices = choicesOf(this.state); if (this.choices.length) this.rows.push({ hand: 'right', part: 'stick', how: 'press + tilt', icon: '⭕', text: 'More' }); if (this.fresh && (this.rows.some((r) => r.now) || this.on.controls.words.offered.size || this.names.asked.size)) this.cards?.watch.announce(now); this.fresh = false; }
    // In a menu of the page A is still A.
    gamepad.pedals = plays && controls.channel === 'gamepad' ? this.pedals : {};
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
    this.on.win.setTimeout(() => set.delete(what), it.held ? HELD_MS : CHOSEN_MS);
  }

  private watchStroll({ left, right }: Pads, place: { pos: Vec; dir: Vec }, on: boolean, now: number): void {
    const { controls, gamepad: { gate } } = this.on, { steps, flight } = this, before = `${steps.untried('left')}${steps.untried('right')}${flight.on}`;
    if (!on) flight.stop();
    else {
      const [x, y] = gate.hides('right', 'stick') ? [0, 0] : [right?.axes[2] ?? 0, right?.axes[3] ?? 0], went = !gate.hides('left', 'stick') && Math.hypot(left?.axes[2] ?? 0, left?.axes[3] ?? 0) > 0.3;
      flight.poll(place.pos, place.dir, !!right?.buttons[0]?.pressed || !!left?.buttons[0]?.pressed, now);
      const untried = steps.poll(went && controls.goes, Math.abs(x) > 0.3 && Math.abs(x) > Math.abs(y), now), waits = flight.tells(now);
      if (untried || waits) this.cards?.watch.announce(now, AFTER);
    }
    if (`${steps.untried('left')}${steps.untried('right')}${flight.on}` !== before) this.stale = true;
  }

  private hangs = false;
  private airAt = -Infinity;
  private air: AirKeys = { fly: null, jump: null, hangs: false };
  /** Up on the right stick takes him off the ground, and then up and down are up and down, also without the left stick. */
  private rise(right: Gamepad | undefined, on: boolean, moves: boolean, now: number): void {
    const { controls, gamepad, keys } = this.on, free = on && !controls.flies && !gamepad.gate.hides('right', 'stick') && !this.ring.open;
    const [x, y] = free ? [right?.axes[2] ?? 0, right?.axes[3] ?? 0] : [0, 0], up = Math.abs(y) > Math.abs(x) ? -y : 0;
    if (now - this.airAt > (this.takeOff.pressed.size ? SOON_MS : NOW_MS)) { this.airAt = now; this.air = airKeys({ channel: controls.channel, words: controls.words, pad: this.names }); const key = this.said?.flyKey; this.air.known = this.fly ?? (key ? (controls.channel === 'gamepad' ? this.names.buttonOf(key) : key) : null); }
    const { air } = this, can = on && !controls.flies && !controls.keys['right-stick-up'] && air.jump !== null && (!!this.canFly || air.fly !== null);
    this.hangs = air.hangs;
    if (air.fly !== null) this.fly = air.fly;
    if (can !== this.leaves) {
      this.leaves = can;
      this.stale = true;
      if (can && !this.toldLeaves) { this.toldLeaves = true; this.cards?.watch.announce(now); this.on.note('controls: up on the right stick takes off'); }
    }
    if (!can) this.takeOff.stop();
    else if (this.takeOff.poll(up, this.aloft.aloft, air, now)) { this.aloft.begin(); this.stale = true; this.on.note('controls: he has taken off'); }
    this.hold(this.takeOff.pressed);
    const ahead = this.aloft.aloft && !moves && Math.abs(up) > 0.3 ? Math.min(1, Math.abs(up)) : 0, walk = controls.keys['left-stick-up'];
    gamepad.ahead = controls.channel === 'gamepad' ? ahead : 0;
    const goes = ahead > 0.5 && controls.channel !== 'gamepad' && !!walk;
    if (goes) keys.chosen.add(walk!); else if (this.went) keys.chosen.delete(this.went);
    this.went = goes ? walk! : null;
  }
  private went: string | null = null;
  private toldLeaves = false;
  /** The page's scripts say that one can fly. */
  private get canFly(): boolean { return !!this.said?.flies; }
  private hold(next: ReadonlySet<Press>): void {
    const set = (k: Press): Set<Press> => (typeof k === 'number' ? this.on.gamepad.chosen : this.on.keys.chosen) as Set<Press>;
    for (const k of this.holds) if (!next.has(k)) set(k).delete(k);
    for (const k of next) set(k).add(k);
    this.holds = new Set(next);
  }

  /** The page looks up or down while he flies and the stick is pushed. */
  pitch(hand: number, stick: { x: number; y: number }, now: number): number {
    const up = this.aloft.aloft && Math.abs(stick.y) > Math.abs(stick.x) ? -stick.y : 0;
    return this.climb.poll(up, hand, now);
  }
  /** The stick says how steep he goes: nothing is aimed at, and what is near must not bend the way up. */
  get climbs(): boolean { return this.climb.on; }
  /** The stick forward and back has a meaning of its own: pulled back it does not turn the player about. */
  get takesStick(): boolean { return this.aloft.aloft || !!this.on.controls.keys['right-stick-down']; }

  /** Over the picture of three.js. */
  draw(renderer: WebGLRenderer, main: Scene, target: WebGLRenderTarget | null, render: WebGLRenderer['render'], rig: Rig, plays: boolean, rays: Partial<Record<Hand, Ray>>, now: number): void {
    if (this.over?.renderer !== renderer) {
      const again = this.failed?.main === main;
      if (again && now - this.failed!.at < RETRY_MS) return;
      try { const over = new OverPictures(renderer, main, target); this.cards = this.cardsOf(over.make); this.over = over; } catch (e) { this.failed = { main, at: now }; if (!again) this.on.error('no pictures of the controllers yet', e); return; }
    }
    this.over!.begin(rig);
    if (this.place({ matrix: rig.eye.matrix.elements, meter: rig.meter, near: rig.eye.near }, plays, rays, now)) this.over!.draw(render);
  }

  /** The same without three.js. Null: nothing to draw. */
  drawDirect(device: GPUDevice, head: XRRigidTransform, plays: boolean, rays: Partial<Record<Hand, Ray>>, now: number): GpuPictures | null {
    if (this.direct?.device !== device) {
      const direct = this.direct = new GpuPictures(device);
      this.cards = this.cardsOf((canvas) => direct.make(canvas));
    }
    return this.place({ matrix: head.matrix, meter: 1, near: 0 }, plays, rays, now) ? this.direct : null;
  }

  private cardsOf(make: (canvas: HTMLCanvasElement) => CardPicture): HandCards { return new HandCards(make, this.on.win.document, this.ring); }
  private place(head: Head, plays: boolean, rays: Partial<Record<Hand, Ray>>, now: number): boolean {
    const cards = this.cards!;
    cards.watch.off = !this.on.shows();
    cards.asked = !!this.on.asked?.();
    cards.rows = this.rows;
    cards.choices = this.choices;
    this.shown = cards.place(head, plays, rays, now);
    return !!this.shown;
  }

  get report(): object { return { rows: this.rows.map((r) => `${r.hand} ${r.part} ${r.how} ${r.text}`.replace(/ +/g, ' ')), ring: this.choices.map((c) => `${c.code ?? 'pad' + c.button} ${c.text}`), aloft: this.aloft.aloft, shown: this.shown }; }
}
