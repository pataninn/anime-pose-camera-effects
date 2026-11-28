import type { ProjectedAura } from '@/shared/lib/aura-layout';
import type { DisplayTransform } from '@/shared/lib/display-transform';
import { SPARK_SEEDS } from '../model/animation';

// Full cached texture extent includes its bloom outside the visible glyph tips.
const GLYPH_HALF_WIDTH = 512 / 460;
const GLYPH_HALF_HEIGHT = 192 / 460;
const SPARK_HORIZONTAL_EXTENT = Math.max(...SPARK_SEEDS.flatMap(seed => [
  Math.abs(seed.column), Math.abs(seed.column + seed.drift),
])) * 0.86;
// Newly born mist centers at .94 of aura height and has a .22-height radius.
const MIST_LOWER_EXTENT = 0.94 + 0.22;
const PREVIEW_PADDING_PX = 16;

/** Fit maximum intro/particle extents once per layout/viewport, never per animation sample. */
export function fitPreviewProjection(layout: ProjectedAura, transform: DisplayTransform): ProjectedAura {
  const videoWidth = transform.sourceWidthPx * transform.scale;
  const videoHeight = transform.sourceHeightPx * transform.scale;
  // Leave room for the fixed-size spark cores/tails as well as a visual margin.
  const padding = Math.min(PREVIEW_PADDING_PX, videoWidth * 0.1, videoHeight * 0.1);
  const halfWidth = Math.max(layout.radius * GLYPH_HALF_WIDTH, layout.auraWidth * SPARK_HORIZONTAL_EXTENT);
  const bottom = Math.max(layout.ground.y + layout.radius * GLYPH_HALF_HEIGHT, layout.headTop + layout.auraHeight * MIST_LOWER_EXTENT);
  const height = bottom - layout.headTop;
  const scale = Math.min(1, (videoWidth - padding * 2) / (halfWidth * 2), (videoHeight - padding * 2) / height);
  const centerX = transform.offsetX + videoWidth / 2;
  const top = transform.offsetY + (videoHeight - height * scale) / 2;
  return {
    ground: { x: centerX, y: top + (layout.ground.y - layout.headTop) * scale },
    radius: layout.radius * scale,
    radiusY: layout.radiusY * scale,
    auraWidth: layout.auraWidth * scale,
    auraHeight: layout.auraHeight * scale,
    headTop: top,
  };
}
