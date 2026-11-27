import type { DisplayTransform } from '@/shared/lib/display-transform';
import { createMaskHalo } from './mask-halo';
import { CAPTURE_WIDTH_ALIGNMENT, MAX_CAPTURE_HEIGHT, MAX_CAPTURE_WIDTH, MAX_MASK_SIDE } from './limits';
export { CAPTURE_WIDTH_ALIGNMENT, MAX_CAPTURE_HEIGHT, MAX_CAPTURE_WIDTH, MAX_MASK_SIDE } from './limits';

export interface OwnedMaskedFrame {
  readonly sessionId: number; readonly generation: number; readonly frameId: number;
  readonly timestampMs: number; readonly mediaTimeMs: number;
  readonly sourceWidthPx: number; readonly sourceHeightPx: number;
  readonly captureWidthPx: number; readonly captureHeightPx: number;
  readonly maskWidthPx: number; readonly maskHeightPx: number;
  readonly alpha: Uint8ClampedArray; readonly image: CanvasImageSource;
  readonly disposed: boolean;
  dispose(): void;
}
export function validMaskedFrame(packet: OwnedMaskedFrame, transform: DisplayTransform, nowMs: number): boolean {
  return !packet.disposed && [packet.sessionId, packet.generation, packet.frameId].every(value => Number.isInteger(value) && value > 0)
    && Number.isFinite(packet.timestampMs) && packet.timestampMs <= nowMs && nowMs - packet.timestampMs <= 200
    && packet.sourceWidthPx === transform.sourceWidthPx && packet.sourceHeightPx === transform.sourceHeightPx
    && [packet.captureWidthPx, packet.captureHeightPx, packet.maskWidthPx, packet.maskHeightPx].every(value => Number.isInteger(value) && value > 0)
    && packet.captureWidthPx <= MAX_CAPTURE_WIDTH && packet.captureHeightPx <= MAX_CAPTURE_HEIGHT
    && Math.abs(packet.captureWidthPx * packet.sourceHeightPx - packet.captureHeightPx * packet.sourceWidthPx) <= packet.sourceWidthPx + CAPTURE_WIDTH_ALIGNMENT * packet.sourceHeightPx
    && packet.maskWidthPx <= MAX_MASK_SIDE && packet.maskHeightPx <= MAX_MASK_SIDE && packet.alpha.length === packet.maskWidthPx * packet.maskHeightPx;
}
/** Fixed alpha/cutout scratch surfaces; packet images are borrowed and never disposed here. */
export function createPersonCompositor(document: Document) {
  const mask = document.createElement('canvas'); const person = document.createElement('canvas');
  const halo = document.createElement('canvas'); const haloContext = halo.getContext('2d'); const haloGenerator = createMaskHalo();
  const maskContext = mask.getContext('2d'); const personContext = person.getContext('2d');
  let previous: OwnedMaskedFrame | null = null;
  let rgba: ImageData | null = null;
  let haloPixels: ImageData | null = null;
  function clear() { previous = null; rgba = null; haloPixels = null; haloGenerator.clear(); halo.width = 0; halo.height = 0; mask.width = 0; mask.height = 0; person.width = 0; person.height = 0; }
  function mapped(context: CanvasRenderingContext2D, image: CanvasImageSource, transform: DisplayTransform) {
    context.save();
    if (transform.mirrored) { context.translate(transform.displayWidthPx, 0); context.scale(-1, 1); }
    context.drawImage(image, transform.offsetX, transform.offsetY, transform.sourceWidthPx * transform.scale, transform.sourceHeightPx * transform.scale);
    context.restore();
  }
  function prepare(packet: OwnedMaskedFrame): boolean {
    if (!maskContext || !personContext || packet.disposed) return false;
    if (packet === previous) return true;
    try {
    if (mask.width !== packet.maskWidthPx || mask.height !== packet.maskHeightPx || !rgba) {
      mask.width = packet.maskWidthPx; mask.height = packet.maskHeightPx;
      rgba = maskContext.createImageData(mask.width, mask.height);
    }
    for (let index = 0; index < packet.alpha.length; index += 1) rgba.data[index * 4 + 3] = packet.alpha[index];
    maskContext.putImageData(rgba, 0, 0);
    if (person.width !== packet.captureWidthPx || person.height !== packet.captureHeightPx) { person.width = packet.captureWidthPx; person.height = packet.captureHeightPx; }
    personContext.clearRect(0, 0, person.width, person.height);
    personContext.globalCompositeOperation = 'source-over'; personContext.drawImage(packet.image, 0, 0, person.width, person.height);
    personContext.globalCompositeOperation = 'destination-in'; personContext.drawImage(mask, 0, 0, person.width, person.height);
    personContext.globalCompositeOperation = 'source-over';
    const glow = haloGenerator.generate(packet.alpha, packet.maskWidthPx, packet.maskHeightPx);
    if (glow && haloContext) {
      if (!haloPixels || halo.width !== glow.width || halo.height !== glow.height) {
        halo.width = glow.width; halo.height = glow.height; haloPixels = haloContext.createImageData(glow.width, glow.height);
      }
      haloPixels.data.set(glow.rgba); haloContext.putImageData(haloPixels, 0, 0);
    } else { halo.width = 0; halo.height = 0; haloPixels = null; }
    previous = packet; return true;
    } catch { personContext.globalCompositeOperation = 'source-over'; clear(); return false; }
  }
  return { prepare, base: (context: CanvasRenderingContext2D, packet: OwnedMaskedFrame, transform: DisplayTransform) => mapped(context, packet.image, transform),
    outline(context: CanvasRenderingContext2D, transform: DisplayTransform, opacity: number) {
      if (!halo.width || !halo.height) return;
      context.save(); context.globalAlpha = opacity; mapped(context, halo, transform); context.restore();
    },
    person: (context: CanvasRenderingContext2D, transform: DisplayTransform) => mapped(context, person, transform), clear, dispose: clear };
}
