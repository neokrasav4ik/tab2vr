// How sharp a page draws its picture in VR. Pages have limits of their own, made for a monitor: at most 1920 pixels, 80 % of the window. An eye
// of a headset shows far more, so such a picture looks washed out there. The graphics card decides instead: while it has time to spare,
// the picture gets as sharp as the eye can see, and a little more, which smooths its edges; when it runs late, the picture gets smaller.
// How long the card works tells only half of it: a strong one that has little to do slows its clock down, and then seems as busy as a weak one.
// So the picture gets smaller only when frames really come late, and while none does, a somewhat larger one is tried: a strong card just speeds up.
const FULL = 1.2; // times the pixels of the eye, along a side: more shows no more
const WIDEST = 1.51; // times the size of the eye, for all buffers of a page that makes its world smaller than the rest
const LEAST = 0.6;
export const FREE = 0.6; // of the time of a frame: below that there is room for more
const AIM = 0.72; // what a change aims at
const LATE = 0.88; // above that frames are about to be late
const SAMPLES = 9; // about a second of the game
const FEW = 3, HOPELESS = 1.4; // so many samples do when all of them take so many times a frame: at 15 fps a second of samples would take six
const SKIP = 2; // samples after a change: buffers are being made
const STEP = 0.06; // smaller changes aren't worth the hitch
const SHARP = 1 / (1 + STEP); // from here on edges are what is missing most
const REST = 30_000; // ms after more was too much, twice as long each time
const BRIEF = 12_000; // ms after running late with nothing new: another program, or a heavy place, and that passes
const SETTLING = 15_000; // ms after the first frame: the page is still starting, and what is too much now may be nothing in a moment
const EASED = 0.7; // ms for a pixel, against those before a step that was too much then: so much less, and it is worth another one
const LOOK = 6, WAIT = 500; // frames and ms until the page draws at a new size: many wait for the window to come to rest first
const SMOOTH = 1.4; // times the work, at most, with several samples on every edge
const TRY = 1.15; // times the size, when the ms alone don't promise that there is room
const LEAP = 1.35; // the same on a card that has just sped up for more: few large changes are over sooner than many small ones
const EAGER = 6; // samples, as long as nothing has been too much yet: the player has just come in, and looks at a picture that is not sharp
const SOON = 300; // frames after a change
const IN_VAIN = 10_000; // ms after a smaller picture: frames that still come late have another reason
const LATE_FRAME = 1.4; // times a frame
const MORE = 1.05, AS_MUCH = 1.15; // ms against a frame, and against before: see `inTime`
const MEMORY = 0.03; // of a frame in the share of late ones: that is about the last half second
const CALM_SHARE = 0.02, LATE_SHARE = 0.12, BAD_SHARE = 0.3;
const LATELY = 3000, LONGER = 12_000; // ms that tell how many frames there really are: a card that is behind lets many begin in time, and then none for half a second
const BEHIND = 1.03; // times a frame from one to the next, on average, in both halves of one of these
const LINE = 2.5, LONG_LINE = 5; // times a frame from the start of one until the card is done with it: usually about two. When it can't keep up, frames wait in line for it, more and more
const ITS_OWN = 0.8; // so much of that time the card must have worked for it to be the reason
const FITS = 0.85; // of a frame: what a change aims at when the ms are known to be right
const ROOM = 0.9; // of a frame: what a larger picture may take where the ms for a pixel are known
const KNOWN = 60_000, LONGEST = 240_000; // ms that they are remembered when a larger picture was too much again, twice as long each time
const PROVOKED = 20_000; // ms after a larger picture: so late it may still be the reason
const SPEEDS_UP = 0.93; // ms for a pixel, against before: the card has raised its clock
const HELPED = 0.5; // of what so many pixels less should have saved: below that it is not the pixels that take the card so long
const PLAIN = 0.65; // of the pixels: a smaller step saves less than a game's own ups and downs, and tells nothing
const PROOF = 5000; // ms at one size before a smaller picture is called no help: a second may just have been a heavier one
const SURE = 15_000; // ms at one size until a smaller picture has been a help for good
const KEPT_UP = 1.1; // times the script of the same frame: a card that takes no longer has waited for the script, and not the other way round
const TRIES = 3;
const OTHER = 0.04;
const CALM = 1500; // ms of the right shape
const AGAIN = 10_000; // ms until the next try with a page that insists
const MANY = 500; // shares: a page may work out anything while it makes itself another size

export interface Told { /** times the size of the eye */ scale: number; /** the page's own limits don't count */ free: boolean }

/** The page's world is so sharp: 1 as the eye, 0.5 half as many pixels along a side. */
export class Detail {
  told: Told = { scale: 1, free: false };
  /** what the page draws by itself at the size of the eye, and what it draws now */
  own = 0;
  now = 0;
  /** Several samples on the edges of the world. `canSmooth`: the page's own buffer for it can have them, and has none yet. */
  smooth = false;
  canSmooth = false;
  /** The page does not care what it is told. */
  fixed = false;
  private want = 0;
  private samples: number[] = [];
  /** Of each of these: the card was done as soon as the script was. */
  private waited: boolean[] = [];
  /** ms since the last change of the size, for as long as it takes to know what that has changed. */
  private long: number[] = [];
  private frames = 0;
  private since = 0;
  /** when the very first frame began */
  private first = Infinity;
  /** ms for a pixel before a step in the first moments that was too much, 0: none was. */
  private busy = 0;
  private tries = 0;
  /** The page has drawn as large as was wanted since it was last told: what it changes from then on is its own doing. */
  private met = false;
  private odd = 0;
  private oddAt = 0;
  /** The shape that it was first told about, and the one that it keeps whatever it is told: some draw 4:3 in any window that is higher than wide. */
  private oddShape = 0;
  private ownShape = 1;
  /** The shape was right when last seen, or at least once. */
  private right = false;
  private known = false;
  /** as sharp as it is worth here, and as sharp as the card can do for now */
  private most = FULL;
  private top = FULL;
  private rest = 0;
  private brief = 0;
  private restUntil = -Infinity;
  /** share of late frames lately */
  private late = 0;
  private last = 0;
  private lastSize = 0;
  /** The last change asked more of the card; `size` was fine. */
  private rise: { size: number; smooth: boolean; rate: number; leap?: boolean; sure?: boolean } | null = null;
  /** Smooth edges have been tried once, whatever the ms promised: at worst that costs a moment, and they are worth a lot. */
  private dared = false;
  /** This card raises its clock when it gets more to do. */
  private speedsUp = false;
  /**
   * The ms of the card say that it takes longer than a frame, and yet frames were in time at this size: the browser's own work and that of the frame
   * before are in them too. When frames come late later on and the card takes no longer than then, it is the script that is late, and a smaller picture
   * would only be a worse one.
   */
  private inTime: { size: number; ms: number } | null = null;
  /** when the last frames began, those that the page has left out as well */
  private turns: number[] = [];
  /** ms of script in a frame of the page, 0: not known. When that alone fills a frame, a smaller picture is no help. */
  script = 0;
  /**
   * ms of the card for a picture as sharp as the eye, where a larger one was too much last: it had no reason to slow its clock down there. When nobody had
   * asked for more, it may have been another program, and nothing is remembered.
   */
  private heavy = { ms: 0, until: -Infinity, pause: KNOWN };
  private rose = -Infinity;
  /** When frames came late, and the picture got smaller for it. */
  private fellLate = -Infinity;
  /** The ms of the card are to be believed: frames were missing just as they said. */
  private telling = false;
  /** Frames have come late right after a step that the ms were sure about. */
  private doubted = false;
  /**
   * The picture has got smaller, and was `size` and took `ms` before; `from`: its size before the first of several steps. The ms of the card also hold the time in which it waits for the page's next piece
   * of work, and a card with little to do slows its clock down: then half the pixels take as long as all of them, and are only a worse picture.
   */
  private fell: { size: number; ms: number; from: number } | null = null;
  /** The picture is much smaller, and that has been no help so far: another step waits until it is known. */
  private unsure = false;
  /** Fewer pixels were no help with so many ms. `not`: no second look before that. `less`: what fewer took, until it is known that more really take no longer. */
  private vain = { ms: 0, until: -Infinity, not: -Infinity, pause: KNOWN, less: 0, share: 1 };
  /** A large step has been too much. */
  private careful = false;
  private period = 0;
  /** ms of the last sample. */
  private took = 0;
  /** The last frames in a row that took the card too long: how long, and how many ms after their start it was done. */
  private line: Array<{ ms: number; after: number }> = [];

  /** `free`: may it be changed at all. */
  constructor(private readonly note: (text: string) => void) {}

  /** The page has been told a size, or has begun anew. */
  begin(): void { this.unsure = false; this.frames = 0; this.samples = []; this.waited = []; this.long = []; this.late = 0; this.turns = []; this.line = []; }

  /** What the page has made of a size so far tells nothing any more. */
  anew(why: string): void {
    this.note(`sharpness: ${why}`);
    this.told = { scale: 1, free: false };
    this.own = this.now = this.want = this.tries = this.odd = 0;
    this.fixed = this.known = this.right = this.met = false;
    this.ownShape = 1;
    this.top = this.most;
    this.rise = this.inTime = this.fell = null;
    this.vain = { ms: 0, until: -Infinity, not: -Infinity, pause: KNOWN, less: 0, share: 1 };
    this.begin();
  }

  /** The page does not get over another size: it keeps this one. */
  stay(told: Told = this.told): void {
    this.told = told;
    this.fixed = true;
    this.begin();
  }

  /** Nothing has been too much for the card yet, and it may have room for more: it should be asked often how long it works. */
  get eager(): boolean { return !this.rest && !this.brief && this.frames < SOON; }

  /** The card has just taken longer than a frame. Whether it goes on like that should be known within moments. */
  get pressed(): boolean { return this.period > 0 && this.took > this.period; }

  /** Frames have been in time for a while. */
  get calm(): boolean { return this.frames > (this.eager ? 20 : 40) && this.late < CALM_SHARE; }

  /**
   * ms of the graphics card for a frame of the game (not of a menu), and how many ms after its start the card was done with it, 0: not known.
   * `handing`: ms that the script took to hand that frame over, 0: the ms of the card hold no waiting for it.
   */
  card(ms: number, after = 0, handing = 0): void {
    const waited = ms <= handing * KEPT_UP;
    this.took = ms;
    if (this.pressed && !waited && after > this.period * LINE) this.line = [...this.line.slice(-1), { ms, after }]; else this.line = [];
    this.samples.push(ms);
    this.waited.push(waited);
    if (this.samples.length > SAMPLES + SKIP) { this.samples.splice(SKIP, 1); this.waited.splice(SKIP, 1); }
    if (this.fell || this.vain.less) this.long.push(ms);
  }

  /**
   * After each frame, `now`: when it began. `size`: of the picture of the world, times the eye's; `shape`: how much wider it is than the eye's; `period`: ms between
   * two frames of the headset. True: tell the page.
   */
  frame(size: number, shape: number, period: number, now: number): boolean {
    const took = now - this.last;
    this.period = period;
    this.last = now;
    this.first = Math.min(this.first, now);
    if (took >= 1000) this.turns = [];
    this.turns.push(now);
    while (now - this.turns[0]! > LONGER) this.turns.shift();
    if (!size) return false; // the page has left this one out, to keep a rate of its own: the next one is not late for that
    if (!this.frames++) this.since = now;
    // Pages that find themselves too slow, or quick again, change their size on their own, and take it from the real window. That is seen at
    // once, and must not last. Those that do it again and again within moments are asked less often.
    const other = Math.abs(shape - 1) > OTHER && Math.abs(shape / this.ownShape - 1) > OTHER;
    const there = !!this.want && this.known && Math.abs(size / this.want - 1) <= STEP; // no need to wait for the window any more
    if (this.samples.length && Math.abs(size / this.lastSize - 1) > 0.01) { this.samples = []; this.waited = []; } // they are about the old size
    this.lastSize = size;
    if (!(other && this.right) && (this.frames < LOOK || (!there && now - this.since < WAIT))) return false;
    if (other && !this.known && this.odd >= TRIES && Math.abs(shape / this.oddShape - 1) <= OTHER) this.ownShape = shape; // as sharp as any other from now on
    else if (other) {
      if (this.odd >= TRIES && (!this.known || now - this.oddAt < AGAIN)) return false;
      if (!this.odd++) this.oddShape = shape;
      this.oddAt = now;
      this.right = false;
      this.begin();
      return true;
    }
    this.right = this.known = true;
    if (period && took < 1000) this.late += MEMORY * (+(took > period * LATE_FRAME) - this.late);
    if (now - this.oddAt > CALM) this.odd = 0;
    const before = this.now;
    this.now = size;
    if (!this.own) { this.own = this.want = size; return false; }
    if (!this.fixed && this.want && Math.abs(size / this.want - 1) > STEP) return this.correct(before, now);
    this.tries = 0;
    this.met = true;
    if (now >= this.restUntil) this.top = this.most;
    // More than the card can do shows within moments.
    if (this.rise && this.late > BAD_SHARE && !this.innocent(period)) return this.fall(now, this.rise.size, 0);
    if (this.inLine && this.script < period * LATE) { // no need to miss frames for seconds first
      const ms = Math.min(...this.line.map((l) => l.ms));
      this.line = [];
      this.telling = true;
      this.inTime = null;
      return this.fall(now, Math.max(this.rise?.size ?? 0, size * Math.sqrt((FITS * period) / ms)), ms);
    }
    const last = this.samples.slice(SKIP).sort((a, b) => a - b), ms = last[Math.floor(last.length * (last.length < EAGER ? 0.5 : 0.8))]; // one long frame among three says nothing
    const hopeless = last.length >= FEW && last[0]! > period * HOPELESS;
    if ((last.length < (this.eager ? EAGER : SAMPLES) && !hopeless) || !ms || !period) return false;
    const { rise } = this, room = period / ms, rate = ms / size ** 2;
    const back = this.back(size, ms, period, now);
    if (back) return this.go(back, ms);
    if (this.unsure) return false;
    if (rate < this.busy * EASED && this.calm) { // it was the start of the page that was too much, and that is over
      this.busy = this.rest = 0;
      this.restUntil = now;
      this.top = this.most;
    }
    if (this.scripted && !this.calm) return false; // a smaller picture would only be a worse one
    const awake = now >= this.restUntil;
    if (last[Math.floor(last.length / 2)]! > period && this.behind(ms, period, now)) { // a card that is done in time with most frames never gets behind
      this.telling = true;
      this.inTime = null; // whatever has been in time with so many ms, this is not
      return this.fall(now, Math.max(rise?.size ?? 0, size * Math.sqrt(FITS * room)), ms);
    }
    if (this.late > LATE_SHARE) {
      if (room * LATE >= 1 || (room >= 1 && now - this.fellLate < IN_VAIN)) return false; // the card is done in time, and less work for it has just been no help
      const fell = this.fall(now, Math.max(rise?.size ?? 0, size * Math.sqrt(AIM * room)), ms);
      if (fell) this.fellLate = now;
      return fell;
    }
    if (!this.calm) return false;
    if (ms > period * MORE && this.pace(period, now) < BEHIND && size >= (this.inTime?.size ?? 0) * SHARP) this.inTime = { size: Math.max(size, this.inTime?.size ?? 0), ms: Math.max(ms, this.inTime?.ms ?? 0) };
    if (rise) { // it went well
      this.rise = null;
      if (rise.smooth === this.smooth) this.speedsUp = rate < rise.rate * SPEEDS_UP;
    }
    if (!this.smooth && this.canSmooth && (this.fixed || size >= SHARP) && awake && (room * AIM > SMOOTH || this.speedsUp || !this.dared)) {
      this.dared = true;
      this.rise = { size, smooth: false, rate };
      return this.edges(true, ms);
    }
    if (this.fixed) return false;
    const sure = room * FREE > 1 ? size * Math.sqrt(AIM * room) : 0;
    // Not sure at all: one step, and only on if the card has sped up for it. Beyond the pixels of the eye that isn't worth it.
    if (!sure && (size >= SHARP || !awake)) return false;
    if (!sure && rise && !this.speedsUp) { this.wait(now); return false; }
    if (!sure && ms > period && (this.rest || this.brief)) return false; // the card fills the frame, and more has been too much here or elsewhere
    // Where a pixel takes as long as where more was too much, the same size would be too much again.
    // The same goes for ms that have been right before: no step to where they say it is too much.
    const heavy = now < this.heavy.until ? this.heavy.ms : this.telling ? rate : 0;
    const known = !sure && heavy ? Math.sqrt((period * ROOM) / Math.min(rate, heavy)) : Infinity;
    const leap = !sure && this.speedsUp && !this.careful, next = Math.min(this.top, known, sure || Math.min(1, size * (leap ? LEAP : TRY)));
    if (next <= size * (1 + STEP)) return false;
    this.rose = now;
    this.rise = { size, smooth: this.smooth, rate, leap, sure: !!sure };
    return this.go(next, ms);
  }

  /** Times a frame from one to the next in the last `span` ms, 0: not known yet. The better half counts: what happens once is no reason. */
  private pace(period: number, now: number, span = LATELY): number {
    const { turns } = this, from = turns.findIndex((t) => now - t <= span), half = turns.findIndex((t) => now - t <= span / 2), end = turns.length - 1;
    if (now - turns[0]! < span * 0.9 || half <= from || end <= half) return 0;
    return Math.min((turns[half]! - turns[from]!) / (half - from), (now - turns[half]!) / (end - half)) / period;
  }

  /** The card is done in time with all it has drawn at this size: a page that loads or prepares something is late, and would be with any picture. */
  private innocent(period: number): boolean { return this.samples.length >= SKIP && this.samples.every((ms, i) => ms <= period * LATE || this.waited[i]); }

  /** Where the card takes long, it mostly waits for the script: that is what frames are late for. */
  private get scripted(): boolean {
    const all = this.waited.slice(SKIP), long = all.filter((_, i) => this.samples[i + SKIP]! > this.period * LATE), l = long.length ? long : all;
    return l.filter(Boolean).length * 2 > l.length;
  }

  /** Frames wait in line for the card: it can't keep up, whether the headset has missed one yet or not. */
  private get inLine(): boolean { return this.line.length > 1 && this.line[1]!.after > this.period * LONG_LINE; }

  /** There are fewer frames than there should be, and as few as the card can do in its ms. */
  private behind(ms: number, period: number, now: number): boolean {
    if (ms <= period || !this.script || this.script >= period * LATE) return false;
    return [LATELY, LONGER].some((span) => { const pace = this.pace(period, now, span); return pace > BEHIND && ms > pace * period * ITS_OWN; });
  }

  /**
   * The size to go back to when a smaller picture has been no help, 0: it has been, or that is not known yet. A game has heavier and lighter moments of
   * its own, and frames come late in the heavier ones: a second after the change tells more about the place than about the pixels.
   * Where frames are in time now, it has been a help, whatever the ms say.
   */
  private back(size: number, ms: number, period: number, now: number): number {
    const { fell, vain } = this, span = now - this.since, proven = span >= PROOF;
    if (!fell && !(vain.less && proven)) return 0;
    const all = proven ? this.long.slice(SKIP).sort((a, b) => a - b) : [], usual = all[Math.floor(all.length * 0.8)] ?? ms;
    if (vain.less && proven) { // the larger one again: does it take longer after all?
      if (usual > vain.less * (1 + (1 / vain.share - 1) / 2)) { vain.until = -Infinity; vain.not = now + vain.pause; }
      vain.less = 0;
    }
    if (!fell) return 0;
    const share = (size / fell.size) ** 2, helped = fell.ms * (1 - HELPED * (1 - share));
    const plain = share <= PLAIN || size <= LEAST * 1.01; // no smaller step will tell more
    this.unsure = plain && !proven && ms > period && ms >= helped && ms <= fell.ms * AS_MUCH;
    if (now < vain.not) this.fell = null;
    if (!proven || !this.fell) return 0;
    const { scripted } = this;
    // Much more than before is a heavier place, and tells nothing about the size.
    const pace = span / this.frames / period; // times a frame from one to the next since the change
    if (pace < BEHIND || (!scripted && (!plain || usual <= period || usual < helped || usual > fell.ms * AS_MUCH))) {
      if (span >= SURE && !scripted) this.fell = null; // until then it may have been a lighter place
      return 0;
    }
    this.fell = null;
    this.vain = { ms: Math.max(usual, fell.ms), until: now + vain.pause, not: -Infinity, pause: Math.min(LONGEST, vain.pause * 2), less: usual, share };
    this.top = Math.max(this.top, fell.from);
    this.note(scripted ? `sharpness: at ${percent(size)} of the eye the graphics card waits for the script` : `sharpness: ${percent(size)} of the eye takes the graphics card as long as ${percent(fell.from)}`);
    return fell.from;
  }

  /** Frames come late: less work for the card, `next` at least. */
  private fall(now: number, next: number, ms: number): boolean {
    const { rise } = this, size = this.now;
    this.rise = null;
    if (ms && now < this.vain.until && ms <= this.vain.ms * AS_MUCH) return false;
    if (ms && now - this.rose < PROVOKED) this.heavy = { ms: ms / size ** 2, until: now + this.heavy.pause, pause: Math.min(LONGEST, this.heavy.pause * 2) };
    if (ms && this.inTime && ms <= this.inTime.ms * AS_MUCH) {
      next = Math.max(next, this.inTime.size);
      if (next > size * (1 - STEP)) return false;
    }
    next = Math.max(Math.min(LEAST, this.own), next);
    // Smooth edges are worth more than pixels: they only go if they have just been tried and are too much, or if the picture can't get any smaller.
    if (this.smooth && (rise ? !rise.smooth : this.fixed || next > size * (1 - STEP))) { this.wait(now, true); return this.edges(false, ms); }
    if (this.fixed || next > size * (1 - STEP)) return false;
    if (ms && (!this.fell || ms > this.fell.ms * AS_MUCH)) this.fell = { size, ms, from: this.fell?.from ?? size }; // a much heavier place is a new beginning
    if (rise?.leap) { this.careful = true; return this.go(next, ms); } // a smaller step may do
    // The ms had promised plenty of room, and nothing but late frames speaks against it: once, that may have been anything.
    this.busy = rise && now - this.first < SETTLING ? rise.rate : 0;
    this.wait(now, !rise || (!ms && !!rise.sure && !this.doubted));
    if (!ms && rise?.sure) this.doubted = true;
    this.top = next;
    return this.go(next, ms);
  }

  /** No larger picture for a while, longer each time. `brief`: never very long. */
  private wait(now: number, brief = false): void {
    if (!brief) this.rest = Math.max(this.rest * 2, REST);
    // A second step down before the first pause is over belongs to the same moment: the picture was too large by more than one step.
    else if (now >= this.restUntil || !this.brief) this.brief = Math.min(REST, Math.max(this.brief * 2, BRIEF));
    this.restUntil = now + (brief ? this.brief : this.rest);
  }

  /** No news for the page: its buffer changes behind its back. */
  private edges(smooth: boolean, ms: number): false {
    this.smooth = smooth;
    this.note(`sharpness: ${smooth ? 'smooth edges' : 'no smooth edges any more'}, ${needs(ms)}`);
    this.begin();
    return false;
  }

  private go(next: number, ms: number): boolean {
    this.note(`sharpness: ${percent(this.now)} → ${percent(next)} of the eye, ${needs(ms)}`);
    const scale = (this.told.scale * next) / this.now, free = this.told.free || next > this.own || scale > 1; // it may have come down with its own limits meanwhile
    // Without its limits a page may draw as large as it is told: the first time that must not be too much.
    this.told = { scale: free && !this.told.free ? Math.min(scale, next) : scale, free };
    this.want = next;
    this.met = false;
    this.begin();
    return true;
  }

  /** The page has made something else of it: a part of what it was told, or what it always makes. */
  private correct(before: number, time: number): boolean {
    const { now, want, told } = this;
    // It draws less because it finds itself late, and rightly so. More will be tried when there is time again.
    if (!this.tries && now < before && this.late > LATE_SHARE) { this.want = now; this.begin(); return false; }
    // Some set their size while they play, by how long a frame takes them. More by itself is welcome, unless it was too much before.
    if (this.met && now > want && this.late <= LATE_SHARE && now <= this.top * (1 + STEP)) {
      this.want = now;
      if (told.scale === 1 && !told.free) this.own = now;
      this.begin();
      return false;
    }
    this.met = false;
    // The first answer may be the same size by chance: its limit is gone, but so far it was told less than it needs.
    const vain = ++this.tries > TRIES || (this.tries > 1 && Math.abs(now / before - 1) < 0.01);
    // Some hold their world at a number of pixels, by a share of their window that they pick from a few: whatever they are told, it comes out
    // about the same, up to a window that is too large for the least share. So it is that one before giving up.
    const all = Math.min(WIDEST, want / this.own), widen = vain && now < want && told.scale < all * 0.99;
    if (vain && !widen) {
      if (Math.abs(now / this.own - 1) < 0.01) {
        this.fixed = true;
        this.note(`sharpness: the page always draws ${percent(now)} of the eye`);
        this.told = { scale: 1, free: false };
        return told.scale !== 1;
      }
      this.want = now; // the best it can do
      this.top = Math.min(this.top, now);
      this.wait(time); // asking again at once would only cost another hitch
      this.tries = 0;
      return false;
    }
    let scale = widen ? all : Math.min(4, Math.max(0.25, (told.scale * want) / now));
    if (now > want && now < told.scale) scale = Math.min(scale, want); // less was not less than its limit yet
    // Everything but the world is drawn larger than that already: it is only about what is still missing in the world.
    if (told.free && want > 1 && scale > WIDEST) {
      this.most = this.top = this.want = 1;
      if (now >= SHARP) { this.tries = 0; return false; }
      scale /= want;
    }
    const free = told.free || now < want; // a lower limit of its own, maybe
    this.told = { scale: free && !told.free ? Math.min(scale, Math.max(want, told.scale)) : scale, free };
    this.begin();
    return true;
  }
}

const needs = (ms: number): string => (ms ? `the graphics card needs ${ms.toFixed(1)} ms` : 'frames came late at once');
const percent = (k: number): string => Math.round(k * 100) + ' %';

const round = (n: number, to: number): boolean => Math.abs(n - to * Math.round(n / to)) < 1e-3 * to;
/** 0.5 or 0.525 is a share that somebody has chosen, 1920 / 2689 isn't. */
const chosen = (n: number): boolean => round(n * 1000, 1);

/** `size` or a little more, so that no share of it that a page may calculate looks like a limit. */
export function unround(size: number): number {
  let n = Math.round(size);
  while (!(n % 2 && n % 3 && n % 5)) n++;
  return n;
}

/** What the limits of a page have left it. */
export class Left {
  readonly shares = new Set<number>();
  /** Numbers of pixels that may be limits, each with the size of the window and the share that they were first seen with. */
  private readonly pixels = new Map<number, { area: number; share: number; sure?: boolean }>();

  /** A page may have measured what this card can do: such a limit is no round number, but it leaves as many pixels at another size. A share of its own doesn't. */
  limits(pixels: number, area: number, share: number): boolean {
    const key = Math.round(pixels), first = [key, key - 1, key + 1].map((k) => this.pixels.get(k)).find((p) => p);
    if (!first) {
      if (this.pixels.size > MANY) this.pixels.clear();
      this.pixels.set(key, { area, share });
      return false;
    }
    if (!first.sure && Math.abs(first.area / area - 1) < 0.01) return false;
    first.sure = true;
    this.shares.add(first.share);
    return true;
  }
}

type Min = Math['min'];
/** What stands in for `Math.min`, with a way to have it answer something else for a moment. */
const standIns = new WeakMap<Min, { own: Min; answer(other: Min | null): void }>();

/** Before the page starts: many write `const { min } = Math` once and for all, and what is put into `Math` later never reaches them. */
export function openMin(math: Pick<Math, 'min'>): void {
  const own = math.min;
  if (standIns.has(own)) return;
  let other: Min | null = null;
  // Pages call it all the time: two numbers, as nearly always, go straight through.
  function min(a: number, b: number): number {
    return other === null && arguments.length === 2 ? own(a, b) : (other ?? own).apply(null, arguments as unknown as number[]);
  }
  standIns.set(min as Min, { own, answer: (f) => { other = f; } });
  math.min = min as Min;
}

/**
 * While `run` runs, a limit for the size of a picture doesn't limit what the page has just been told: `sizes` (of `unround`), at one pixel
 * to a px. The usual ways to write one: `min(1920, width)`, `min(devicePixelRatio, 2200 / width)`, `min(1, sqrt(2e6 / (width * height)))`.
 * The last one often has a least share around it, `max(0.5, sqrt(…))`, so it is already the root that doesn't tell the limit. `share`: what it tells instead.
 * `known`: the shares that this page has worked with, each with the size it was first seen at. `left`: what limits have left it before, or what it
 * was told instead. `ratio`: the pixels to a px that the page is told. Some pages never go back above what they had (`scale = min(scale, limit)`): what they had was that limit, not a wish of their own.
 */
export function withoutLimits(math: Pick<Math, 'min' | 'sqrt'>, sizes: readonly [number, number], run: () => void, share = 1, known?: Map<number, number>, left?: Left, ratio = 1): void {
  const now = math.min, standIn = standIns.get(now), min = standIn?.own ?? now, area = sizes[0] * sizes[1], told = (n: number) => sizes.some((s) => Math.abs(s - n) < 1);
  const limitsSize = (n: number) => n >= 480 && n < Math.max(...sizes) && !told(n);
  // A share that is the same at another size is the page's own idea of how much it can do. At one size in 200 it looks like a limit by chance.
  const itsOwn = (n: number) => {
    if (!known) return false;
    if (known.size > MANY) known.clear();
    if (!known.has(n)) known.set(n, area);
    return known.get(n) !== area;
  };
  const limitsShare = (n: number) => n > 0.1 && n < 1 && n !== share && n !== ratio && !chosen(n) && (left?.shares.has(n) || !itsOwn(n) && (sizes.some((s) => n * s >= 480 && round(n * s, 10)) || round(n * n * area, 100)));
  const answer: Min = (...n) => {
    const least = min(...n);
    if (n.length < 2 || !(n.some(told) ? limitsSize(least) : limitsShare(least))) return least;
    const rest = n.some(told) ? n.filter((x) => !limitsSize(x)) : [1, ...n.filter((x) => !limitsShare(x))];
    return min(...rest);
  };
  if (standIn) standIn.answer(answer); else math.min = answer;
  try { withAreaLimit(math, area, share, run, left); } finally { if (standIn) standIn.answer(null); else math.min = now; }
}

/** Runs `run`. True: the page has worked out in it which share of `area` a limit in pixels leaves. `share`: what it finds instead. */
export function withAreaLimit(math: Pick<Math, 'sqrt'>, area: number, share: number | null, run: () => void, left?: Left): boolean {
  const { sqrt } = math;
  let met = false;
  math.sqrt = (x) => {
    const n = sqrt(x), pixels = x * area;
    if (!(x > 0.01 && x < 1) || chosen(x) || pixels < 480 * 270) return n;
    if (Math.abs(pixels - 100 * Math.round(pixels / 100)) > 1e-3 && !left?.limits(pixels, area, n)) return n;
    met = true;
    const told = share ?? n;
    if (told < 1) left?.shares.add(told);
    return told;
  };
  try { run(); } finally { math.sqrt = sqrt; }
  return met;
}

/**
 * Pages with such a share draw only their world smaller, and everything after it at the full size. `scale`: how sharp the world is to be, `own`: how sharp the
 * page makes it by itself. The full size stays as long as the share alone can do it.
 */
export function shared(scale: number, own: number): { size: number; share: number } {
  if (scale >= 1) return { size: scale, share: 1 };
  return scale >= own ? { size: 1, share: +(+scale.toFixed(3) + 3e-4).toFixed(4) } : { size: scale / own, share: own };
}
