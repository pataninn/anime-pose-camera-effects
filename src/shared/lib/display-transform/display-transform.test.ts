import { describe, expect, it } from 'vitest';
import { createDisplayTransform, getCanvasBackingSize, mapNormalizedPoint, type DisplayPoint, type DisplayTransformOptions } from '.';

function expectPoint(actual: DisplayPoint | null, expected: DisplayPoint): void {
  expect(actual).not.toBeNull();
  expect(actual?.x).toBeCloseTo(expected.x);
  expect(actual?.y).toBeCloseTo(expected.y);
}

const landscape: DisplayTransformOptions = {
  sourceWidthPx: 1920,
  sourceHeightPx: 1080,
  displayWidthPx: 1000,
  displayHeightPx: 1000,
  fit: 'contain',
  mirrored: false,
};

describe('source-to-stage mapping', () => {
  it('centers a contained landscape frame with vertical letterboxing', () => {
    const transform = createDisplayTransform(landscape);
    if (!transform) throw new Error('Expected a transform');
    expectPoint(mapNormalizedPoint({ x: 0.25, y: 0 }, transform), { x: 250, y: 218.75 });
    expectPoint(mapNormalizedPoint({ x: 0.5, y: 0.5 }, transform), { x: 500, y: 500 });
  });

  it('centers a contained portrait frame with horizontal letterboxing', () => {
    const transform = createDisplayTransform({ ...landscape, sourceWidthPx: 1080, sourceHeightPx: 1920 });
    if (!transform) throw new Error('Expected a transform');
    expectPoint(mapNormalizedPoint({ x: 0, y: 0.25 }, transform), { x: 218.75, y: 250 });
  });

  it('keeps cover-cropped points outside the stage instead of clamping them', () => {
    const transform = createDisplayTransform({ ...landscape, fit: 'cover' });
    if (!transform) throw new Error('Expected a transform');
    const left = mapNormalizedPoint({ x: 0, y: 0 }, transform);
    expect(left?.x).toBeCloseTo(-388.8888889);
    expect(left?.y).toBe(0);
    expect(mapNormalizedPoint({ x: 0.5, y: 0.5 }, transform)?.x).toBeCloseTo(500);
  });

  it('mirrors x exactly once while preserving y and the original point', () => {
    const point = { x: 0.25, y: 0 };
    const transform = createDisplayTransform({ ...landscape, mirrored: true });
    if (!transform) throw new Error('Expected a transform');
    expectPoint(mapNormalizedPoint(point, transform), { x: 750, y: 218.75 });
    expect(point).toEqual({ x: 0.25, y: 0 });
  });

  it('recomputes mapping after stage size or source aspect changes', () => {
    const wideStage = createDisplayTransform({ ...landscape, displayWidthPx: 2000, displayHeightPx: 1000 });
    const squareSource = createDisplayTransform({ ...landscape, sourceWidthPx: 1000, sourceHeightPx: 1000 });
    if (!wideStage || !squareSource) throw new Error('Expected transforms');
    expectPoint(mapNormalizedPoint({ x: 0.5, y: 0.5 }, wideStage), { x: 1000, y: 500 });
    expect(mapNormalizedPoint({ x: 0, y: 0 }, squareSource)).toEqual({ x: 0, y: 0 });
    expect(wideStage.offsetY).toBe(0);
    expect(wideStage.offsetX).toBeGreaterThan(0);
  });

  it('rejects unusable dimensions and non-finite points', () => {
    expect(createDisplayTransform({ ...landscape, sourceWidthPx: 0 })).toBeNull();
    expect(createDisplayTransform({ ...landscape, displayHeightPx: NaN })).toBeNull();
    expect(createDisplayTransform({ ...landscape, displayWidthPx: -1 })).toBeNull();
    const transform = createDisplayTransform(landscape);
    if (!transform) throw new Error('Expected a transform');
    expect(mapNormalizedPoint({ x: NaN, y: 0 }, transform)).toBeNull();
  });
});

describe('Canvas backing size', () => {
  it('caps DPR without changing CSS-space mapping', () => {
    expect(getCanvasBackingSize(640, 360, 3)).toEqual({ width: 1280, height: 720, dpr: 2 });
    expect(getCanvasBackingSize(640, 360, 1.25)).toEqual({ width: 800, height: 450, dpr: 1.25 });
    expect(getCanvasBackingSize(640, 360, 3, 1)).toEqual({ width: 640, height: 360, dpr: 1 });
  });

  it('rounds fractional backing dimensions and rejects zero/invalid buffers', () => {
    expect(getCanvasBackingSize(100.25, 50.25, 1.5)).toEqual({ width: 150, height: 75, dpr: 1.5 });
    expect(getCanvasBackingSize(0, 100, 2)).toBeNull();
    expect(getCanvasBackingSize(100, 100, Infinity)).toBeNull();
    expect(getCanvasBackingSize(100, 100, 2, 0)).toBeNull();
  });
});
