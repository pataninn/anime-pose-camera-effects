export const MAX_HALO_SIDE_PX = 320;
export const HALO_RADIUS_TO_WIDTH = 0.025;

/** Bounded chamfer distance field: only outside the observed silhouette gets blue ink. */
export function createMaskHalo() {
  let distance = new Float32Array(0);
  let rgba = new Uint8ClampedArray(0);
  return {
    generate(alpha: Uint8ClampedArray, sourceWidth: number, sourceHeight: number) {
      if (![sourceWidth, sourceHeight].every(value => Number.isInteger(value) && value > 0 && value <= MAX_MASK_SIDE)
        || alpha.length !== sourceWidth * sourceHeight) return null;
      const scale = Math.min(1, MAX_HALO_SIDE_PX / Math.max(sourceWidth, sourceHeight));
      const width = Math.max(1, Math.round(sourceWidth * scale)); const height = Math.max(1, Math.round(sourceHeight * scale));
      const count = width * height;
      if (distance.length !== count) { distance = new Float32Array(count); rgba = new Uint8ClampedArray(count * 4); }
      for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
        const sourceX = Math.min(sourceWidth - 1, Math.floor((x + .5) * sourceWidth / width));
        const sourceY = Math.min(sourceHeight - 1, Math.floor((y + .5) * sourceHeight / height));
        distance[y * width + x] = alpha[sourceY * sourceWidth + sourceX] >= 128 ? 0 : 10000;
      }
      const diagonal = Math.SQRT2;
      for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        if (x > 0) distance[i] = Math.min(distance[i], distance[i - 1] + 1);
        if (y > 0) {
          distance[i] = Math.min(distance[i], distance[i - width] + 1);
          if (x > 0) distance[i] = Math.min(distance[i], distance[i - width - 1] + diagonal);
          if (x + 1 < width) distance[i] = Math.min(distance[i], distance[i - width + 1] + diagonal);
        }
      }
      for (let y = height - 1; y >= 0; y -= 1) for (let x = width - 1; x >= 0; x -= 1) {
        const i = y * width + x;
        if (x + 1 < width) distance[i] = Math.min(distance[i], distance[i + 1] + 1);
        if (y + 1 < height) {
          distance[i] = Math.min(distance[i], distance[i + width] + 1);
          if (x > 0) distance[i] = Math.min(distance[i], distance[i + width - 1] + diagonal);
          if (x + 1 < width) distance[i] = Math.min(distance[i], distance[i + width + 1] + diagonal);
        }
      }
      const radius = Math.max(1.5, Math.min(10, width * HALO_RADIUS_TO_WIDTH));
      for (let i = 0; i < count; i += 1) {
        const d = distance[i]; const fade = Math.max(0, 1 - d / radius);
        rgba[i * 4] = 63; rgba[i * 4 + 1] = 184; rgba[i * 4 + 2] = 255;
        rgba[i * 4 + 3] = d > 0 && d < radius ? Math.max(d <= 1.1 ? 210 : 0, fade * fade * 145) : 0;
      }
      return { width, height, rgba };
    },
    clear() { distance = new Float32Array(0); rgba = new Uint8ClampedArray(0); },
  };
}
import { MAX_MASK_SIDE } from './limits';
