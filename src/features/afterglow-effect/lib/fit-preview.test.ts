import { describe, expect, it } from 'vitest';
import { projectAuraLayout } from '@/shared/lib/aura-layout';
import { createDisplayTransform } from '@/shared/lib/display-transform';
import { deriveAuraLayout } from '@/entities/pose';
import { createGroundedPoseFixture } from '@/entities/pose/lib/aura-fixtures.test-utils';
import { fitPreviewProjection } from './fit-preview';

describe('preview artwork fitting', () => {
  it.each([
    [1280, 720, 900, 560], [640, 480, 900, 560],
    [1280, 720, 360, 500], [640, 480, 1440, 760],
  ])('fits complete artwork into contained %sx%s video at %sx%s', (sourceWidthPx, sourceHeightPx, displayWidthPx, displayHeightPx) => {
    const transform = createDisplayTransform({ sourceWidthPx, sourceHeightPx, displayWidthPx, displayHeightPx, fit: 'contain', mirrored: true })!;
    const body = deriveAuraLayout(createGroundedPoseFixture());
    if (!body.usable) throw new Error('Invalid fixture');
    const projection = projectAuraLayout(body.packet.layout, transform)!;
    const original = structuredClone(projection);
    const fitted = fitPreviewProjection(projection, transform);
    const right = transform.offsetX + sourceWidthPx * transform.scale;
    const bottom = transform.offsetY + sourceHeightPx * transform.scale;
    // Furthest possible spark drift is wider than the full glyph bloom.
    expect(fitted.ground.x - fitted.auraWidth * 1.29).toBeGreaterThanOrEqual(transform.offsetX + 15);
    expect(fitted.ground.x + fitted.auraWidth * 1.29).toBeLessThanOrEqual(right - 15);
    expect(fitted.headTop).toBeGreaterThanOrEqual(transform.offsetY + 15);
    expect(fitted.ground.y + fitted.radius * 192 / 460).toBeLessThanOrEqual(bottom - 15);
    expect(fitted.headTop + fitted.auraHeight * 1.16).toBeLessThanOrEqual(bottom - 15);
    expect(fitted.headTop + fitted.auraHeight + 9).toBeLessThan(bottom);
    // Uniform scaling keeps the perspective and artwork proportions intact.
    expect(fitted.radiusY / fitted.radius).toBeCloseTo(projection.radiusY / projection.radius);
    expect(fitted.auraHeight / fitted.radius).toBeCloseTo(projection.auraHeight / projection.radius);
    expect(projection).toEqual(original);
  });
});
