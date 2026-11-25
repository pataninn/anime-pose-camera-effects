import { describe, expect, it } from 'vitest';
import { projectAuraLayout, type AuraLayout } from './index';
import { createDisplayTransform } from '@/shared/lib/display-transform';
const layout: AuraLayout = {
  leftFoot: { x: 0.3, y: 0.95 }, rightFoot: { x: 0.7, y: 0.95 }, groundCenter: { x: 0.5, y: 0.95 },
  leftShoulder: { x: 0.4, y: 0.25 }, rightShoulder: { x: 0.6, y: 0.25 }, hipCenter: { x: 0.5, y: 0.55 },
  headCrown: { x: 0.5, y: 0.12 },
};
describe('grounded aura projection', () => {
  it('raises the full floor-to-top volume by 1.5 while retaining width and the floor edge', () => {
    const transform = createDisplayTransform({ sourceWidthPx: 1280, sourceHeightPx: 720, displayWidthPx: 640, displayHeightPx: 360, fit: 'contain', mirrored: false })!;
    const result = projectAuraLayout(layout, transform)!;
    expect(result.auraWidth).toBe(result.radius);
    expect(result.crownTop).toBeCloseTo(0.12 * 360);
    const bottom = result.ground.y + result.radiusY;
    const baselineTop = result.crownTop - result.estimatedHeadHeightPx;
    expect(result.headTop).toBeCloseTo(bottom - (bottom - baselineTop) * 1.5);
    expect(result.estimatedHeadHeightPx).toBeCloseTo((.25 - .12) * 360 * .8);
    expect(result.headTop + result.auraHeight).toBeCloseTo(result.ground.y + result.radiusY);
    const lower = projectAuraLayout({ ...layout, headCrown: { x: 0.5, y: 0.2 } }, transform)!;
    expect(lower.headTop).toBeGreaterThanOrEqual(result.headTop);
    expect(lower.auraHeight).toBeLessThanOrEqual(result.auraHeight);
    expect(lower.radius).toBe(result.radius);
    const clipped = projectAuraLayout({ ...layout, headCrown: { x: .5, y: .01 } }, transform)!;
    expect(clipped.headTop).toBeLessThan(0);
    expect(clipped.estimatedHeadHeightPx).toBeLessThanOrEqual(.2 * 640 * .65);
    for (const y of [NaN, -5, 0.3]) expect(projectAuraLayout({ ...layout, headCrown: { x: .5, y } }, transform)).toBeNull();
  });
  it('applies the multiplier to the entire height rather than only the head clearance', () => {
    const transform = createDisplayTransform({ sourceWidthPx:1280, sourceHeightPx:720, displayWidthPx:640, displayHeightPx:360, fit:'contain', mirrored:false })!;
    const compact = { ...layout, leftShoulder:{x:.47,y:.7}, rightShoulder:{x:.53,y:.7}, hipCenter:{x:.5,y:.8}, headCrown:{x:.5,y:.65}, groundCenter:{x:.5,y:.95} };
    const projected = projectAuraLayout(compact, transform)!;
    const baselineHeight = projected.ground.y + projected.radiusY - (projected.crownTop - projected.estimatedHeadHeightPx);
    expect(projected.headTop).toBeGreaterThan(0);
    expect(projected.auraHeight).toBeCloseTo(baselineHeight * 1.5);
    expect(projected.auraWidth).toBe(projected.radius);
  });
  it('uses seven shoulder widths independently of foot spread, torso height and crop', () => {
    const transform = createDisplayTransform({ sourceWidthPx: 1280, sourceHeightPx: 720, displayWidthPx: 640, displayHeightPx: 360, fit: 'contain', mirrored: true })!;
    const result = projectAuraLayout(layout, transform)!;
    expect(result.radius * 2).toBeCloseTo(7 * 0.2 * 640);
    const changed = projectAuraLayout({ ...layout, leftFoot: { x: 0.1, y: 0.95 }, rightFoot: { x: 0.9, y: 0.95 }, hipCenter: { x: 0.5, y: 0.7 } }, transform)!;
    expect(changed.radius).toBeCloseTo(result.radius);
    const broad = projectAuraLayout({ ...layout, leftShoulder: { x: 0.05, y: 0.25 }, rightShoulder: { x: 0.95, y: 0.25 } }, transform)!;
    expect(broad.radius * 2).toBeCloseTo(7 * 0.9 * 640);
    expect(broad.ground).toEqual(result.ground);
  });
  it('keeps the foot center fixed even when decorative circle edges clip', () => {
    const transform = createDisplayTransform({ sourceWidthPx: 1280, sourceHeightPx: 720, displayWidthPx: 640, displayHeightPx: 360, fit: 'contain', mirrored: false })!;
    const result = projectAuraLayout(layout, transform)!;
    expect(result.ground).toEqual({ x: 320, y: 342 });
    expect(result.ground.y + result.radiusY).toBeGreaterThan(360);
    expect(result.torso.y).toBeLessThan(result.ground.y - 100);
  });
  it('uses shared letterbox/mirror mapping and scales with a viewport resize', () => {
    const base = { sourceWidthPx: 1280, sourceHeightPx: 720, displayWidthPx: 640, displayHeightPx: 640, fit: 'contain' as const, mirrored: true };
    const shifted = { ...layout, groundCenter: { x: 0.3, y: 0.9 } };
    const first = projectAuraLayout(shifted, createDisplayTransform(base)!)!;
    const second = projectAuraLayout(shifted, createDisplayTransform({ ...base, displayWidthPx: 1280, displayHeightPx: 1280 })!)!;
    expect(first.ground.x).toBeCloseTo(448);
    expect(second.ground.x).toBeCloseTo(first.ground.x * 2);
    expect(second.ground.y).toBeCloseTo(first.ground.y * 2);
  });
});
