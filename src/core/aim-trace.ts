// For the diagnostics: how the player holds the right controller and where the page aims at that moment. Angles in degrees, nothing else.
import { anglesOfRay, wrap } from './mouse-look';

export interface AimFacts {
  /** The controller's ray, in the headset's space. */
  hand: { origin: readonly [number, number, number]; dir: readonly [number, number, number] } | null;
  /** What is straight ahead, radians in the headset's space. */
  ahead: number;
  head: { y: number; dir: readonly [number, number, number] } | null;
  /** The page's camera, and where the player's body faces in the scene, radians. */
  view: readonly [number, number, number];
  body: number;
  sight: string | null;
}

const EVERY = 5000, SAMPLES = 16, SHOTS = 16;
const deg = (a: number): number => Math.round((wrap(a) * 180) / Math.PI);

export class AimTrace {
  private readonly samples: string[] = [];
  private readonly shots: string[] = [];
  private fired = false;
  private count = 0;
  private at = -Infinity;

  private shot = false;

  /** Once per headset frame, while the page has the mouse. Only then is it worth looking where everything is. */
  due(fires: boolean, now: number): boolean {
    this.shot = fires && !this.fired;
    this.fired = fires;
    return this.shot || now - this.at >= EVERY;
  }

  add(f: AimFacts, now: number): void {
    const line = AimTrace.line(f, now);
    if (this.shot) { this.count++; keep(this.shots, line, SHOTS); }
    if (now - this.at >= EVERY) { this.at = now; keep(this.samples, line, SAMPLES); }
  }

  get report(): object | null { return this.samples.length ? { how: 'yaw/pitch: hand, head, aim of the page', shots: this.count, last: [...this.shots], every5s: [...this.samples] } : null; }

  private static line({ hand, ahead, head, view, body, sight }: AimFacts, now: number): string {
    const h = hand && anglesOfRay(hand.dir), e = head && anglesOfRay(head.dir), v = anglesOfRay(view);
    const low = hand && head ? ` ${Math.round((hand.origin[1] - head.y) * 100)}cm` : ''; // under the eyes
    return `${(now / 1000).toFixed(1)}s hand ${h ? deg(h.yaw - ahead) + '/' + deg(h.pitch) + low : '-'}, head ${e ? deg(e.yaw - ahead) + '/' + deg(e.pitch) : '-'}, aim ${deg(v.yaw - body)}/${deg(v.pitch)}, sight ${sight ?? 'none'}`;
  }
}

function keep(list: string[], line: string, most: number): void { list.push(line); if (list.length > most) list.shift(); }
