// How long the graphics card works on a frame of a WebGPU page: the time between two passes without any work, one before the frame and one after it.
// three.js asks for a device that can tell the time whenever the card has a clock. Without one there is just no number.
const EVERY = 8, OFTEN = 3; // frames: a sample now and then is enough

export class GpuClock {
  private readonly times: GPUQuerySet | null = null;
  private readonly found: GPUBuffer | null = null;
  private readonly read: GPUBuffer | null = null;
  private frame = 0;
  /** on: between the two passes, waiting: the card has not told yet */
  private state: 'idle' | 'on' | 'waiting' | 'over' = 'idle';
  private menu = false;

  /** `note`: gets the ms of a frame, and whether it showed a menu. */
  constructor(private readonly device: GPUDevice, private readonly note: (ms: number, menu: boolean) => void) {
    if (!device.features?.has('timestamp-query')) return;
    this.times = device.createQuerySet({ type: 'timestamp', count: 2 });
    this.found = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    this.read = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  }

  /** `eager`: somebody is waiting for the number. */
  begin(menu: boolean, eager = false): void {
    if (!this.times || this.state !== 'idle' || ++this.frame % (eager ? OFTEN : EVERY)) return;
    this.menu = menu;
    this.state = 'on';
    this.device.queue.submit([this.look(0).finish()]);
  }

  end(): void {
    const { times, found, read } = this;
    if (this.state !== 'on' || !times || !found || !read) return;
    this.state = 'waiting';
    const encoder = this.look(1);
    encoder.resolveQuerySet(times, 0, 2, found, 0);
    encoder.copyBufferToBuffer(found, 0, read, 0, 16);
    this.device.queue.submit([encoder.finish()]);
    read.mapAsync(GPUMapMode.READ).then(() => {
      if (this.state === 'over') return;
      const [from, to] = new BigUint64Array(read.getMappedRange()), ms = Number(to! - from!) / 1e6;
      read.unmap();
      this.state = 'idle';
      if (ms > 0 && ms < 1000) this.note(ms, this.menu); // the card may have changed its pace meanwhile, and then the number means nothing
    }, () => { if (this.state === 'waiting') this.state = 'over'; }); // the device is lost
  }

  private look(i: 0 | 1): GPUCommandEncoder {
    const encoder = this.device.createCommandEncoder(), at = i ? { endOfPassWriteIndex: 1 } : { beginningOfPassWriteIndex: 0 };
    encoder.beginComputePass({ timestampWrites: { querySet: this.times!, ...at } }).end();
    return encoder;
  }

  dispose(): void {
    this.state = 'over';
    this.times?.destroy();
    this.found?.destroy();
    this.read?.destroy();
  }
}
