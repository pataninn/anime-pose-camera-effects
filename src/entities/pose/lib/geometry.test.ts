import { describe, expect, it } from 'vitest';
import {
  angleDegrees2D,
  angleDegrees3D,
  distance2D,
  distance3D,
  isVisibleLandmark,
  midpoint2D,
  POSE_LANDMARKS,
  toImagePoint,
  type Landmark,
} from '..';

describe('body geometry', () => {
  it('corrects non-square normalized image units before measuring an angle', () => {
    const source = { sourceWidthPx: 200, sourceHeightPx: 100 };
    const first = toImagePoint({ x: 0.5, y: 0 }, source);
    const vertex = toImagePoint({ x: 0, y: 0 }, source);
    const last = toImagePoint({ x: 0.5, y: 1 }, source);
    expect(first).toEqual({ x: 100, y: 0 });
    expect(vertex).not.toBeNull();
    expect(last).not.toBeNull();
    if (!first || !vertex || !last) throw new Error('Expected valid source points');
    expect(angleDegrees2D(first, vertex, last)).toBeCloseTo(45);
  });

  it('keeps the angle stable under translation and uniform scale', () => {
    expect(angleDegrees2D({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
    expect(angleDegrees2D({ x: 12, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 12 })).toBeCloseTo(90);
  });

  it('supports body-relative distance ratios at different source resolutions', () => {
    const first = { x: 0.2, y: 0.3 };
    const second = { x: 0.6, y: 0.3 };
    const ratioAt = (width: number, height: number): number => {
      const source = { sourceWidthPx: width, sourceHeightPx: height };
      const a = toImagePoint(first, source);
      const b = toImagePoint(second, source);
      if (!a || !b) throw new Error('Expected valid source points');
      const distance = distance2D(a, b);
      if (distance === null) throw new Error('Expected valid distance');
      return distance / width;
    };
    expect(ratioAt(640, 480)).toBeCloseTo(ratioAt(1280, 960));
  });

  it('uses depth for world-space distance and joint angle calculations', () => {
    const center = { x: 0, y: 0, z: 0 };
    expect(distance3D(center, { x: 0, y: 0, z: -2 })).toBe(2);
    expect(angleDegrees3D({ x: 0, y: 0, z: -1 }, center, { x: 0, y: 1, z: 0 })).toBeCloseTo(90);
  });

  it('returns defined straight and folded angles without acos rounding errors', () => {
    expect(angleDegrees2D({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(180);
    expect(angleDegrees2D({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 2, y: 2 })).toBeCloseTo(0);
  });

  it('rejects zero-length vectors instead of manufacturing an angle', () => {
    expect(angleDegrees2D({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
    expect(angleDegrees3D({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 1 })).toBeNull();
  });

  it('rejects non-finite geometry and invalid source sizes', () => {
    expect(distance2D({ x: NaN, y: 0 }, { x: 1, y: 1 })).toBeNull();
    expect(distance3D({ x: 0, y: 0, z: Infinity }, { x: 1, y: 1, z: 1 })).toBeNull();
    expect(angleDegrees2D({ x: Infinity, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
    expect(toImagePoint({ x: 0, y: 0 }, { sourceWidthPx: 0, sourceHeightPx: 100 })).toBeNull();
    expect(toImagePoint({ x: NaN, y: 0 }, { sourceWidthPx: 100, sourceHeightPx: 100 })).toBeNull();
  });

  it('computes an anchor midpoint without mutating its source points', () => {
    const left = { x: 0.2, y: 0.4 };
    const right = { x: 0.6, y: 0.4 };
    expect(midpoint2D(left, right)).toEqual({ x: 0.4, y: 0.4 });
    expect(left).toEqual({ x: 0.2, y: 0.4 });
    expect(midpoint2D(left, { x: Infinity, y: 0 })).toBeNull();
  });
});

describe('landmark usability', () => {
  const visible: Landmark = { x: 0.4, y: 0.3, z: -0.1, visibility: 0.9 };

  it('accepts finite visible landmarks with optional presence', () => {
    expect(isVisibleLandmark(visible)).toBe(true);
    expect(isVisibleLandmark({ ...visible, presence: 0.8 }, 0.75)).toBe(true);
    expect(isVisibleLandmark({ ...visible, visibility: 0.5 }, 0.5)).toBe(true);
  });

  it('rejects missing, hidden, non-finite, or invalid-confidence landmarks', () => {
    expect(isVisibleLandmark(undefined)).toBe(false);
    expect(isVisibleLandmark({ ...visible, visibility: 0.2 })).toBe(false);
    expect(isVisibleLandmark({ ...visible, presence: 0.1 })).toBe(false);
    expect(isVisibleLandmark({ ...visible, z: NaN })).toBe(false);
    expect(isVisibleLandmark({ ...visible, visibility: 2 })).toBe(false);
    expect(isVisibleLandmark({ ...visible, presence: Infinity })).toBe(false);
    expect(isVisibleLandmark(visible, NaN)).toBe(false);
  });

  it('preserves native anatomical joint indices independently of display mirroring', () => {
    expect(POSE_LANDMARKS.leftShoulder).toBe(11);
    expect(POSE_LANDMARKS.rightShoulder).toBe(12);
    expect(POSE_LANDMARKS.leftWrist).toBe(15);
    expect(POSE_LANDMARKS.rightWrist).toBe(16);
    expect(POSE_LANDMARKS.leftHip).toBe(23);
    expect(POSE_LANDMARKS.rightKnee).toBe(26);
  });
});
