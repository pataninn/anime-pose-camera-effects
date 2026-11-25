import { describe, expect, it } from 'vitest';
import { projectAuraLayout, type AuraLayout } from './index';
import { createDisplayTransform } from '@/shared/lib/display-transform';
const layout: AuraLayout = {
  leftFoot: { x: 0.3, y: 0.95 }, rightFoot: { x: 0.7, y: 0.95 }, groundCenter: { x: 0.5, y: 0.95 },
  leftShoulder: { x: 0.4, y: 0.25 }, rightShoulder: { x: 0.6, y: 0.25 }, hipCenter: { x: 0.5, y: 0.55 },
};
describe('grounded aura projection', () => {
  it('uses four shoulder widths independently of foot spread, torso height and crop', () => {
    const transform = createDisplayTransform({ sourceWidthPx: 1280, sourceHeightPx: 720, displayWidthPx: 640, displayHeightPx: 360, fit: 'contain', mirrored: true })!;
    const result = projectAuraLayout(layout, transform)!;
    expect(result.radius * 2).toBeCloseTo(4 * 0.2 * 640);
    const changed = projectAuraLayout({ ...layout, leftFoot: { x: 0.1, y: 0.95 }, rightFoot: { x: 0.9, y: 0.95 }, hipCenter: { x: 0.5, y: 0.7 } }, transform)!;
    expect(changed.radius).toBeCloseTo(result.radius);
    const broad = projectAuraLayout({ ...layout, leftShoulder: { x: 0.05, y: 0.25 }, rightShoulder: { x: 0.95, y: 0.25 } }, transform)!;
    expect(broad.radius * 2).toBeCloseTo(4 * 0.9 * 640);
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
