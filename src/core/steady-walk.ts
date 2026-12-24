// Games shake the camera up and down in step with the walk. On a flat screen that is life, in a headset it makes people sick.
// Only what repeats is taken away: the last two seconds of the height are a line (stairs, a slope) plus a wave with its overtone, and the wave goes.
// A jump, a fall or a bump of the road happens once, fits no wave and stays as it is.

const SPAN = 2200; // ms looked at
const RECENT = 700; // ms: what is older weighs less and less
const FIRST = 1, LAST = 5, STEP = 1.09; // waves a second
const WALK = [0.4, 12] as const; // meters a second: slower is standing, faster is driving or flying
const SMALL = 0.002, LARGE = 0.2; // meters from the middle to the top
const SURE = [0.85, 0.95] as const; // how much of the movement the wave has to explain
const TRUST = 1.5; // of the whole a second: a road is like a wave for a moment, a walk goes on
const FADE = 4; // the same, for letting go
const SETTLE = 300; // ms at one pace
const TWICE = 2.2; // waves to see of a new step
const AGAIN = 1.6; // waves to see of a step that is known already
const PAUSE = 250; // ms without a picture: another moment, everything starts again
const SLOWEST = 60; // ms: a page that draws less often than the headset shows the same for so long
const STOOD = 300; // ms
const CUT = 1; // meters between two pictures: another place

const PACE = 5; // meters a second: a way is as long as the time it takes at this speed
const BETTER = 0.02; // of the movement: so much more the other clock has to explain to be taken

interface Sample { t: number; y: number; far: number }
interface Wave { part: number; now: number; size: number }
/** What the step goes by: some games count the time, others the way, and there it is slower in a turn or along a wall. */
type Clock = (s: Sample) => number;

const TERMS = 6;

/** Least squares of a line and a wave through the heights. `part`: how much of the movement round the line it explains, 0..1. */
export function waveOf(samples: readonly Sample[], hz: number, clock: Clock = (s) => s.t): Wave | null {
  const last = samples[samples.length - 1]!, m = new Float64Array(TERMS * (TERMS + 1)), row = new Float64Array(TERMS + 1), w = hz * 2 * Math.PI / 1000, end = clock(last);
  const fill = (s: Sample) => {
    const u = clock(s) - end, a = u * w, c = Math.cos(a), n = Math.sin(a);
    row[0] = 1; row[1] = u / 1000; row[2] = c; row[3] = n; row[4] = c * c - n * n; row[5] = 2 * c * n; row[6] = s.y - last.y;
  };
  const weight = (s: Sample) => Math.exp((s.t - last.t) / RECENT);
  for (const s of samples) {
    fill(s);
    const k = weight(s);
    for (let i = 0; i < TERMS; i++) { const r = k * row[i]!; for (let j = i; j <= TERMS; j++) m[i * 7 + j]! += r * row[j]!; }
  }
  for (let i = 0; i < TERMS; i++) for (let j = 0; j < i; j++) m[i * 7 + j] = m[j * 7 + i]!;
  const line = solve(m.slice(), 2), all = solve(m, TERMS);
  if (!line || !all) return null;
  let rough = 0, left = 0, low = Infinity, high = -Infinity;
  for (const s of samples) {
    fill(s);
    const k = weight(s), wave = all[2]! * row[2]! + all[3]! * row[3]! + all[4]! * row[4]! + all[5]! * row[5]!;
    rough += k * (row[6]! - line[0]! - line[1]! * row[1]!) ** 2;
    left += k * (row[6]! - all[0]! - all[1]! * row[1]! - wave) ** 2;
    low = Math.min(low, wave); high = Math.max(high, wave);
  }
  return { part: rough > 0 ? 1 - left / rough : 0, now: all[2]! + all[4]!, size: (high - low) / 2 };
}

/** The first `n` unknowns of the 6×7 table, without the others. */
function solve(m: Float64Array, n: number): Float64Array | null {
  for (let i = 0; i < n; i++) {
    const p = m[i * 7 + i]!;
    if (!(p > 1e-9)) return null; // symmetric and positive: no need to look for a better row
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const k = m[r * 7 + i]! / p;
      if (k) { for (let c = i; c < n; c++) m[r * 7 + c]! -= k * m[i * 7 + c]!; m[r * 7 + 6]! -= k * m[i * 7 + 6]!; }
    }
  }
  return Float64Array.from({ length: n }, (_, i) => m[i * 7 + 6]! / m[i * 7 + i]!);
}

/** The step by one clock: how often it comes, and since when. */
class Step {
  /** Waves a second of its clock. */
  hz = 0;
  /** The step that was taken away last: the player stops and goes on at the same pace. */
  known = 0;
  private turn = 0;
  private since = 0;

  constructor(private readonly clock: Clock) {}

  /** How fast its clock goes now, against the time. */
  pace(samples: readonly Sample[]): number {
    const a = samples[0]!, b = samples[samples.length - 1]!;
    return b.t > a.t ? (this.clock(b) - this.clock(a)) / (b.t - a.t) : 0;
  }

  find(samples: readonly Sample[], sure: boolean): Wave | null {
    const last = samples[samples.length - 1]!, span = (this.clock(last) - this.clock(samples[0]!)) / 1000;
    if (!(span > 0)) return null;
    const slowest = Math.max(FIRST, TWICE / span); // a wave has to come twice
    if (this.known && span * this.known > AGAIN) this.hz ||= this.known;
    else if (slowest > LAST) return null;
    let best: Wave | null = null, hz = 0;
    const take = (f: number, by = 0) => { const w = waveOf(samples, f, this.clock); if (w && w.part > (best?.part ?? 0) + by) { best = w; hz = f; } };
    if (this.hz) for (const k of [0.985, 1, 1.015]) take(Math.max(FIRST, Math.min(LAST, this.hz * k)));
    if (!best || (best as Wave).part < SURE[0]) {
      if (slowest > LAST || this.turn++ % 4) return best; // looking through all of them is not for every picture
      best = null;
      for (let f = LAST; f >= slowest; f /= STEP) take(f, 0.02); // twice as slow a wave fits too, by its overtone: the quicker one is the step
    }
    if (Math.abs(hz - this.hz) > 0.06 * hz) this.since = last.t;
    this.hz = hz;
    // At the slow end anything smooth fits, and a wave that is another one every moment is the ground.
    if (hz < FIRST * 1.01 || last.t - this.since < SETTLE) return null;
    if (sure && best && (best as Wave).part > SURE[1]) this.known = hz;
    return best;
  }
}

export class SteadyWalk {
  private samples: Sample[] = [];
  private at: readonly [number, number, number] | null = null;
  private meter = 1;
  private readonly steps = [new Step((s) => s.t), new Step((s) => s.far / this.meter / PACE * 1000)] as const;
  private step: Step = this.steps[0];
  private other = 0;
  private strength = 0;
  private out = 0;
  private raw = 0;
  private gap = 0;
  private asked = 0;
  private moved = 0;

  /** How much too high the page's camera is now because of the step, in units of the scene. The same picture asked again gets the same answer. */
  poll(x: number, y: number, z: number, now: number, meter = 1): number {
    const { at, samples } = this, last = samples[samples.length - 1], idle = now - this.asked;
    if (last && at && idle <= PAUSE) {
      if (now <= last.t || (x === at[0] && y === at[1] && z === at[2] && now - last.t < SLOWEST)) { this.asked = Math.max(this.asked, now); return this.out; }
    }
    this.asked = now;
    this.meter = meter;
    const way = at ? Math.hypot(x - at[0], z - at[2]) : 0;
    if (last && at && (idle > PAUSE || Math.hypot(way, y - at[1]) > CUT * meter)) this.reset();
    if (way > 0) this.moved = now;
    else if (now - this.moved > STOOD) samples.length = 0; // it stands: the next walk begins on its own
    const still = !!at && !way && y === at[1];
    this.at = [x, y, z];
    samples.push({ t: now, y, far: (samples.length ? last!.far : 0) + way });
    while (now - samples[0]!.t > SPAN) samples.shift();
    const wave = this.find(meter), dt = last ? Math.min(0.05, (now - last.t) / 1000) : 0;
    const want = wave ? Math.max(0, Math.min(1, (wave.part - SURE[0]) / (SURE[1] - SURE[0]))) : 0;
    this.strength += Math.max(-FADE * dt, Math.min(TRUST * dt, want - this.strength));
    const raw = wave ? wave.now * this.strength : 0, most = wave && !still ? 4 * Math.PI * this.step.hz * this.step.pace(samples) * wave.size * dt : 0;
    if (Math.abs(raw - this.raw) > most) this.gap += this.raw - raw; // found, lost or another one: the view glides over, it does not hop
    this.raw = raw;
    this.out = raw + this.gap;
    this.gap *= 1 - FADE * dt;
    return this.out;
  }

  reset(): void { this.samples.length = 0; this.at = null; for (const s of this.steps) s.hz = 0; this.strength = this.out = this.raw = this.gap = 0; }

  private find(meter: number): Wave | null {
    const { samples, steps } = this, first = samples[0]!, last = samples[samples.length - 1]!, span = (last.t - first.t) / 1000;
    const speed = span > 0 ? (last.far - first.far) / span / meter : 0;
    if (samples.length < 20 || speed > WALK[1] || (speed < WALK[0] && !this.step.known)) { for (const s of steps) s.hz = 0; return null; }
    let wave = this.step.find(samples, this.strength > 0.9);
    if (this.other++ % 2) { // the other clock is only looked at now and then
      const step = steps[0] === this.step ? steps[1] : steps[0], found = step.find(samples, false);
      if ((found?.part ?? 0) > (wave?.part ?? 0) + BETTER) { this.step = step; wave = found; }
    }
    return wave && wave.size > SMALL * meter && wave.size < LARGE * meter ? wave : null;
  }
}
