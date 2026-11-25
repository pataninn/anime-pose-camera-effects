import type { Landmark, Point2D, Point3D, SourceSize } from '../model/types';

const MIN_VECTOR_LENGTH = 1e-8;

function isFinitePoint2D(point: Point2D): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function isFinitePoint3D(point: Point3D): boolean {
  return isFinitePoint2D(point) && Number.isFinite(point.z);
}

/** Convert normalized image coordinates before measuring image-plane geometry. */
export function toImagePoint(point: Point2D, source: SourceSize): Point2D | null {
  if (
    !isFinitePoint2D(point) ||
    !Number.isFinite(source.sourceWidthPx) || source.sourceWidthPx <= 0 ||
    !Number.isFinite(source.sourceHeightPx) || source.sourceHeightPx <= 0
  ) return null;

  const result = {
    x: point.x * source.sourceWidthPx,
    y: point.y * source.sourceHeightPx,
  };
  return isFinitePoint2D(result) ? result : null;
}

export function distance2D(first: Point2D, second: Point2D): number | null {
  if (!isFinitePoint2D(first) || !isFinitePoint2D(second)) return null;
  const distance = Math.hypot(second.x - first.x, second.y - first.y);
  return Number.isFinite(distance) ? distance : null;
}

export function distance3D(first: Point3D, second: Point3D): number | null {
  if (!isFinitePoint3D(first) || !isFinitePoint3D(second)) return null;
  const distance = Math.hypot(second.x - first.x, second.y - first.y, second.z - first.z);
  return Number.isFinite(distance) ? distance : null;
}

function angleFromVectors(first: readonly number[], second: readonly number[]): number | null {
  const firstLength = Math.hypot(...first);
  const secondLength = Math.hypot(...second);
  if (
    !Number.isFinite(firstLength) || !Number.isFinite(secondLength) ||
    firstLength < MIN_VECTOR_LENGTH || secondLength < MIN_VECTOR_LENGTH
  ) return null;

  const cosine = first.reduce(
    (sum, coordinate, index) => sum + (coordinate / firstLength) * (second[index] / secondLength),
    0,
  );
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI;
}

/** The middle point is the vertex; return null when the angle is undefined. */
export function angleDegrees2D(first: Point2D, vertex: Point2D, last: Point2D): number | null {
  if (![first, vertex, last].every(isFinitePoint2D)) return null;
  return angleFromVectors(
    [first.x - vertex.x, first.y - vertex.y],
    [last.x - vertex.x, last.y - vertex.y],
  );
}

export function angleDegrees3D(first: Point3D, vertex: Point3D, last: Point3D): number | null {
  if (![first, vertex, last].every(isFinitePoint3D)) return null;
  return angleFromVectors(
    [first.x - vertex.x, first.y - vertex.y, first.z - vertex.z],
    [last.x - vertex.x, last.y - vertex.y, last.z - vertex.z],
  );
}

export function midpoint2D(first: Point2D, second: Point2D): Point2D | null {
  if (!isFinitePoint2D(first) || !isFinitePoint2D(second)) return null;
  return { x: first.x / 2 + second.x / 2, y: first.y / 2 + second.y / 2 };
}

export function isVisibleLandmark(landmark: Landmark | undefined, minVisibility = 0.5): landmark is Landmark {
  if (
    !landmark || !isFinitePoint3D(landmark) ||
    !Number.isFinite(minVisibility) || minVisibility < 0 || minVisibility > 1 ||
    !Number.isFinite(landmark.visibility) || landmark.visibility < minVisibility || landmark.visibility > 1
  ) return false;

  return landmark.presence === undefined ||
    (Number.isFinite(landmark.presence) && landmark.presence >= minVisibility && landmark.presence <= 1);
}
