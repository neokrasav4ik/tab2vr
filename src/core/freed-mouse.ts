// Pages without a profile that have caught the mouse. When they let go of it, they show a menu. Some never ask for it again after "Resume":
// they are played on with the gamepad. So the menu is over when all that came with it is gone, whatever it says and whoever closed it.

/** What is to be seen of the page. `over`: what lies over the game, where a menu would; the first is what lies over its middle. `texts`: how many there are in the middle. `button`: a real one with words, where a question to the player stands. */
export interface Sight { over: ReadonlyArray<object | null>; texts: number; button?: object | null }

const FEW = 2; // texts: a message may come and go
const STAYS = 400; // ms: one menu fades out before the next one comes
const SETTLES = 600; // ms: getting into a car, the hints of before and those of the wheel are there together for a moment
const MANY = 4; // of the places looked at: a message at the side takes fewer
const PUSHED = 500; // ms: a step of the camera in a menu is over sooner
const FAR = 0.3; // units of the page
const AHEAD = 0.8; // the cosine: he goes where he pushes

/** Does the player walk? His stick is pushed ahead, and the page's camera goes that way for as long. In a menu it stands, or goes its own way. */
export class Walk {
  private from: { x: number; z: number; at: number } | null = null;
  private last: { x: number; z: number; at: number } | null = null;
  /** units a millisecond, while nothing is pushed */
  private drift = 0;

  /** `push`: how far the stick is pushed ahead, back is less than nothing. */
  goes(pos: { x: number; z: number }, dir: { x: number; z: number }, push: number, at: number): boolean {
    const now = { x: pos.x, z: pos.z, at }, { last } = this;
    this.last = now;
    if (Math.abs(push) < 0.6) {
      if (last && at > last.at) this.drift += (Math.hypot(now.x - last.x, now.z - last.z) / (at - last.at) - this.drift) * 0.2;
      this.from = null;
      return false;
    }
    this.from ??= now;
    const took = at - this.from.at, x = now.x - this.from.x, z = now.z - this.from.z, far = Math.hypot(x, z), flat = Math.hypot(dir.x, dir.z);
    if (took < PUSHED || far < FAR || !flat || far / took < this.drift * 4) return false;
    return (x * dir.x + z * dir.z) * Math.sign(push) > AHEAD * far * flat;
  }
}

export class FreedMouse {
  /** The last two looks at the game: the menu may have come a moment before the mouse was let go. */
  private last: Sight | null = null;
  private play: Sight | null = null;
  /** Something has come since the mouse was let go. */
  private came = false;
  private goneAt: number | null = null;
  /** The player has used something, and the page looks like a menu since then. */
  private looksAt: number | null = null;
  /** The menu has been closed, and the game goes on without the mouse. */
  private on = false;
  /** He walks on, whatever the page looks like: only what comes after that can be a menu. */
  private walks = false;

  /** The page has the mouse: this belongs to the game. */
  plays(sight: Sight): void {
    this.play = this.last ?? sight;
    this.last = sight;
    this.came = this.on = this.walks = false;
    this.goneAt = this.looksAt = null;
  }

  /** The player walks without the mouse: the game goes on, unless something lies over its middle. What is to be seen now belongs to it. True: that is new. */
  walked(sight: Sight): boolean {
    const { over } = sight, fresh = over.map((el) => !!el && !this.play?.over.includes(el));
    if (this.on || fresh[0] || fresh.filter(Boolean).length >= MANY) return false;
    this.play = sight;
    this.came = false;
    this.goneAt = this.looksAt = null;
    return this.on = this.walks = true;
  }

  /** The player asks for the menu: it may be drawn into the game's own picture. */
  asked(): void { if (this.walks) this.on = this.walks = false; }

  /** It had the mouse, and has let go of it. `looks`: the page looks like a menu by itself. `used`: it did so because the player used something, a car for instance: that brings no menu, unless one is to be seen. He sits at the wheel at once, so nothing is waited for. */
  menu({ over, texts, button = null }: Sight, looks: boolean, now: number, used = false): boolean {
    if (used && !this.came) this.on = true;
    // Somebody was spoken to, and the talk waits for one button below: without the mouse nobody gets past it.
    if (button && button !== this.play?.button && !this.walks) looks = true;
    const fresh = over.map((el) => !!el && !this.play?.over.includes(el)), n = fresh.filter(Boolean).length;
    if (this.walks && !n && texts <= (this.play?.texts ?? 0) + FEW) looks = false;
    if (used && looks && !this.came && !fresh[0] && n < MANY) {
      this.looksAt ??= now;
      if (now - this.looksAt < SETTLES) return false;
    } else this.looksAt = null;
    if (looks || (this.on ? fresh[0] || n >= MANY : n || texts > (this.play?.texts ?? 0) + FEW)) {
      this.came = true;
      this.on = this.walks = false;
      this.goneAt = null;
      return true;
    }
    if (this.on) return false;
    if (!this.came) return true; // nothing to be seen of it yet, or it is drawn into the game's own picture
    this.goneAt ??= now;
    return !(this.on = now - this.goneAt >= STAYS);
  }

  /** Another session: nothing is known of the page. */
  reset(): void { this.play = this.last = null; this.came = this.on = this.walks = false; this.goneAt = this.looksAt = null; }
}
