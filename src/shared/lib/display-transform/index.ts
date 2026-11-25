export interface NormalizedPoint {
  readonly x: number;
  readonly y: number;
}

export interface DisplayPoint {
  readonly x: number;
  readonly y: number;
}

export interface DisplayTransformOptions {
  readonly sourceWidthPx: number;
  readonly sourceHeightPx: number;
  readonly displayWidthPx: number;
  readonly displayHeightPx: number;
  readonly fit: 'contain' | 'cover';
  readonly mirrored: boolean;
}

export interface DisplayTransform extends DisplayTransformOptions {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

export interface CanvasBackingSize {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
}

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** Describes CSS object-fit with centered object-position, in CSS pixels. */
export function createDisplayTransform(options: DisplayTransformOptions): DisplayTransform | null {
  const { sourceWidthPx, sourceHeightPx, displayWidthPx, displayHeightPx, fit } = options;
  if (![sourceWidthPx, sourceHeightPx, displayWidthPx, displayHeightPx].every(isPositiveFinite)) return null;

  const widthScale = displayWidthPx / sourceWidthPx;
  const heightScale = displayHeightPx / sourceHeightPx;
  const scale = fit === 'contain' ? Math.min(widthScale, heightScale) : Math.max(widthScale, heightScale);
  const offsetX = (displayWidthPx - sourceWidthPx * scale) / 2;
  const offsetY = (displayHeightPx - sourceHeightPx * scale) / 2;
  if (![scale, offsetX, offsetY].every(Number.isFinite) || scale <= 0) return null;

  return { ...options, scale, offsetX, offsetY };
}

/** Maps a normalized source point once; it does not mutate anatomical labels. */
export function mapNormalizedPoint(point: NormalizedPoint, transform: DisplayTransform): DisplayPoint | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const sourceX = transform.offsetX + point.x * transform.sourceWidthPx * transform.scale;
  const x = transform.mirrored ? transform.displayWidthPx - sourceX : sourceX;
  const y = transform.offsetY + point.y * transform.sourceHeightPx * transform.scale;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/** A bounded backing buffer; rendering coordinates can remain in CSS pixels. */
export function getCanvasBackingSize(width: number, height: number, dpr: number, maxDpr = 2): CanvasBackingSize | null {
  if (![width, height, dpr, maxDpr].every(isPositiveFinite)) return null;
  const boundedDpr = Math.min(dpr, maxDpr);
  const backingWidth = Math.round(width * boundedDpr);
  const backingHeight = Math.round(height * boundedDpr);
  if (![backingWidth, backingHeight].every(isPositiveFinite)) return null;
  return { width: backingWidth, height: backingHeight, dpr: boundedDpr };
}
