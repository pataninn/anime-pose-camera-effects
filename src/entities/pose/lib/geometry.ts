import type { Point2D, SourceSize } from '../model/types';

function isFinitePoint2D(point: Point2D): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

/** Convert normalized image coordinates before measuring image-plane geometry. */
export function toImagePoint(point: Point2D, source: SourceSize): Point2D | null {
  if (!isFinitePoint2D(point)
    || !Number.isFinite(source.sourceWidthPx) || source.sourceWidthPx <= 0
    || !Number.isFinite(source.sourceHeightPx) || source.sourceHeightPx <= 0) return null;
  const result = { x: point.x * source.sourceWidthPx, y: point.y * source.sourceHeightPx };
  return isFinitePoint2D(result) ? result : null;
}

export function distance2D(first: Point2D, second: Point2D): number | null {
  if (!isFinitePoint2D(first) || !isFinitePoint2D(second)) return null;
  const distance = Math.hypot(second.x - first.x, second.y - first.y);
  return Number.isFinite(distance) ? distance : null;
}

export function midpoint2D(first: Point2D, second: Point2D): Point2D | null {
  if (!isFinitePoint2D(first) || !isFinitePoint2D(second)) return null;
  return { x: first.x / 2 + second.x / 2, y: first.y / 2 + second.y / 2 };
}
