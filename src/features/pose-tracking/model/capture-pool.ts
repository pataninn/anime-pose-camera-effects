export const MAX_CAPTURE_WIDTH = 960;
export const MAX_CAPTURE_HEIGHT = 540;
// Pinned CPU mask readback aborted at width810 in native smoke; width808 works.
export const CAPTURE_WIDTH_ALIGNMENT = 4;
/** Two leases: published immutable image and one work image. Never overwrite a leased surface. */
export function createCapturePool(document: Document) {
  const slots = Array.from({ length: 2 }, () => ({ canvas: document.createElement('canvas'), leased: false, alpha: undefined as Uint8ClampedArray | undefined }));
  let disposed = false;
  return {
    acquire(video: HTMLVideoElement) {
      const slot = slots.find(candidate => !candidate.leased);
      if (disposed || !slot) return null;
      const scale = Math.min(1, MAX_CAPTURE_WIDTH / video.videoWidth, MAX_CAPTURE_HEIGHT / video.videoHeight);
      const width = Math.max(4, Math.floor(video.videoWidth * scale / CAPTURE_WIDTH_ALIGNMENT) * CAPTURE_WIDTH_ALIGNMENT); const height = Math.max(1, Math.round(video.videoHeight * scale));
      if (slot.canvas.width !== width || slot.canvas.height !== height) { slot.canvas.width = width; slot.canvas.height = height; }
      const context = slot.canvas.getContext('2d'); if (!context) return null;
      slot.leased = true; context.drawImage(video, 0, 0, width, height);
      let released = false;
      return { image: slot.canvas, alpha: slot.alpha, retainAlpha(alpha: Uint8ClampedArray) { slot.alpha = alpha; },
        dispose() { if (released) return; released = true; slot.leased = false; slot.alpha?.fill(0); context.clearRect(0, 0, width, height); } };
    },
    dispose() { if (disposed) return; disposed = true; for (const slot of slots) { slot.canvas.width = 0; slot.canvas.height = 0; slot.alpha?.fill(0); slot.alpha = undefined; slot.leased = false; } },
  };
}
