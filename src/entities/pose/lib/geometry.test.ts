import { describe, expect, it } from 'vitest';
import { distance2D, midpoint2D, POSE_LANDMARKS, toImagePoint } from '..';

describe('body geometry', () => {
  it('corrects non-square image units before measuring source-pixel distances', () => {
    const source = { sourceWidthPx: 200, sourceHeightPx: 100 };
    const first = toImagePoint({ x: 0, y: 0 }, source)!;
    const last = toImagePoint({ x: 0.5, y: 1 }, source)!;
    expect(last).toEqual({ x: 100, y: 100 });
    expect(distance2D(first, last)).toBeCloseTo(Math.sqrt(20000));
  });
  it('preserves body-relative distance ratios across source resolutions', () => {
    const ratioAt = (width: number, height: number) => {
      const source = { sourceWidthPx: width, sourceHeightPx: height };
      return distance2D(toImagePoint({ x: .2, y: .3 }, source)!, toImagePoint({ x: .6, y: .3 }, source)!)! / width;
    };
    expect(ratioAt(640, 480)).toBeCloseTo(ratioAt(1280, 960));
  });
  it('rejects non-finite points, overflow and invalid source sizes', () => {
    expect(distance2D({ x: NaN, y: 0 }, { x: 1, y: 1 })).toBeNull();
    expect(distance2D({ x: -Number.MAX_VALUE, y: 0 }, { x: Number.MAX_VALUE, y: 0 })).toBeNull();
    expect(toImagePoint({ x: 0, y: 0 }, { sourceWidthPx: 0, sourceHeightPx: 100 })).toBeNull();
    expect(toImagePoint({ x: NaN, y: 0 }, { sourceWidthPx: 100, sourceHeightPx: 100 })).toBeNull();
  });
  it('computes a midpoint without mutating inputs or overflowing large finite values', () => {
    const left = { x: .2, y: .4 }; const right = { x: .6, y: .4 };
    expect(midpoint2D(left, right)).toEqual({ x: .4, y: .4 });
    expect(left).toEqual({ x: .2, y: .4 });
    expect(midpoint2D(left, { x: Infinity, y: 0 })).toBeNull();
    expect(midpoint2D({ x: Number.MAX_VALUE, y: 0 }, { x: Number.MAX_VALUE, y: 0 })?.x).toBe(Number.MAX_VALUE);
  });
  it('preserves native anatomical indices independently of display mirroring', () => {
    expect(POSE_LANDMARKS.leftShoulder).toBe(11); expect(POSE_LANDMARKS.rightShoulder).toBe(12);
    expect(POSE_LANDMARKS.leftWrist).toBe(15); expect(POSE_LANDMARKS.rightWrist).toBe(16);
    expect(POSE_LANDMARKS.leftHip).toBe(23); expect(POSE_LANDMARKS.rightKnee).toBe(26);
  });
});
