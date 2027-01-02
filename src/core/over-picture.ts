// Pages on WebGPU may lay their instruments over the finished picture themselves, without three.js: after it has drawn, they ask the page's canvas for its
// texture and draw on that. In VR the picture goes into the headset and that canvas is not seen by anybody. So they get the texture of another
// canvas, empty and see-through, that lies over it: that goes to the screen in VR like any other canvas with a HUD.
import type { WebGLRenderer } from './three';

const GONE = 6; // pictures in a row with nothing laid over them
const PLACED = 60; // textures until we look again where the page's canvas is

export class OverPicture {
  private glass: { canvas: HTMLCanvasElement; context: GPUCanvasContext } | null = null;
  private uses = 0;
  private bare = 0;
  private readonly undo: () => void;

  /** `over`: three.js has drawn this frame's picture, and does not draw now. */
  constructor(private readonly win: Window & typeof globalThis, private readonly renderer: WebGLRenderer, private readonly device: () => GPUDevice | undefined, over: () => boolean) {
    const context = renderer.domElement.getContext('webgpu') as GPUCanvasContext | null;
    if (!context) { this.undo = () => {}; return; }
    const before = context.getCurrentTexture, own = Object.hasOwn(context, 'getCurrentTexture'), self = this;
    const mine = context.getCurrentTexture = function () { return (over() && self.texture()) || before.call(context); };
    this.undo = () => {
      if (context.getCurrentTexture !== mine) return; // somebody has put another one over it
      if (own) context.getCurrentTexture = before; else delete (context as Partial<GPUCanvasContext>).getCurrentTexture;
    };
  }

  private texture(): GPUTexture | null {
    const page = this.renderer.domElement, device = this.device(), { win } = this;
    if (!device || !page.isConnected || !page.width || !page.height) return null;
    if (!this.glass) {
      const canvas = win.document.createElement('canvas'), context = canvas.getContext('webgpu') as GPUCanvasContext | null;
      if (!context) return null;
      canvas.style.cssText = 'position:fixed;margin:0;border:0;padding:0;pointer-events:none;background:none;';
      canvas.setAttribute('aria-hidden', 'true');
      const format = (page.getContext('webgpu') as GPUCanvasContext).getConfiguration?.()?.format ?? win.navigator.gpu.getPreferredCanvasFormat();
      context.configure({ device, format, alphaMode: 'premultiplied' }); // the page's own steps are made for that format
      page.after(canvas);
      this.glass = { canvas, context };
    }
    const { canvas, context } = this.glass;
    if (this.bare >= GONE) canvas.style.display = '';
    this.bare = 0;
    if (canvas.width !== page.width || canvas.height !== page.height) { canvas.width = page.width; canvas.height = page.height; this.uses = 0; }
    if (this.uses++ % PLACED === 0) {
      const { left, top, width, height } = page.getBoundingClientRect(), z = win.getComputedStyle(page).zIndex;
      Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, zIndex: z });
    }
    return context.getCurrentTexture();
  }

  /**
   * After a frame in which the page has drawn its picture. On its own canvas that wipes what lay over the one before, and a page with nothing to lay over
   * the new one just leaves it out, as behind a list of results. Ours would keep the last of it.
   */
  drewPicture(): void {
    if (this.glass && ++this.bare === GONE) this.glass.canvas.style.display = 'none';
  }

  dispose(): void { this.undo(); this.glass?.context.unconfigure(); this.glass?.canvas.remove(); this.glass = null; }
}
