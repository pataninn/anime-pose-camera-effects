import { mapNormalizedPoint, type DisplayPoint, type DisplayTransform, type NormalizedPoint } from '@/shared/lib/display-transform';

export interface AuraLayout {
  readonly leftFoot: NormalizedPoint;
  readonly rightFoot: NormalizedPoint;
  readonly groundCenter: NormalizedPoint;
  readonly leftShoulder: NormalizedPoint;
  readonly rightShoulder: NormalizedPoint;
  readonly hipCenter: NormalizedPoint;
  readonly headCrown: NormalizedPoint;
}

export interface LiveAuraLayout {
  readonly generation?: number;
  readonly sessionId: number;
  readonly frameId: number;
  readonly timestampMs: number;
  readonly sourceWidthPx: number;
  readonly sourceHeightPx: number;
  readonly layout: AuraLayout;
}

export interface ProjectedAura {
  readonly ground: DisplayPoint;
  readonly radius: number;
  readonly radiusY: number;
  readonly torso: DisplayPoint;
  readonly auraWidth: number;
  readonly auraHeight: number;
  readonly headTop: number;
  readonly crownTop: number;
  readonly estimatedHeadHeightPx: number;
}

/** Visual clearance above the estimated crown, in estimated head heights. */
export const AURA_HEAD_CLEARANCE_MULTIPLIER = 1;
/** Multiplies the complete floor-to-top volume, with its lower floor edge fixed. */
export const AURA_HEIGHT_MULTIPLIER = 1.5;

export function projectAuraLayout(layout: AuraLayout, transform: DisplayTransform): ProjectedAura | null {
  const points = [layout.leftFoot, layout.rightFoot, layout.groundCenter, layout.leftShoulder, layout.rightShoulder, layout.hipCenter]
    .map((point) => mapNormalizedPoint(point, transform));
  const [leftFoot, rightFoot, ground, leftShoulder, rightShoulder, hip] = points;
  if (!leftFoot || !rightFoot || !ground || !leftShoulder || !rightShoulder || !hip) return null;
  const shoulderWidth = Math.hypot(rightShoulder.x - leftShoulder.x, rightShoulder.y - leftShoulder.y);
  const shoulder = { x: (leftShoulder.x + rightShoulder.x) / 2, y: (leftShoulder.y + rightShoulder.y) / 2 };
  const torsoHeight = hip.y - shoulder.y;
  if (shoulderWidth <= 1 || torsoHeight <= 1) return null;
  const crown = mapNormalizedPoint(layout.headCrown, transform);
  if (!crown || layout.headCrown.y < 0 || layout.headCrown.y > 1 || crown.y >= shoulder.y || crown.y >= ground.y) return null;
  // Full floor width is seven observed shoulder widths, before natural viewport clipping.
  const radius = shoulderWidth * 3.5;
  const radiusY = radius * 0.26;
  // Crown-to-shoulder space approximates a head; shoulder-relative limits keep
  // imperfect face estimates from creating an unbounded aura. This is not body height.
  const estimatedHeadHeightPx = Math.min(shoulderWidth * 0.65, Math.max(shoulderWidth * 0.2, (shoulder.y - crown.y) * 0.8));
  const baselineTop = crown.y - estimatedHeadHeightPx * AURA_HEAD_CLEARANCE_MULTIPLIER;
  const bottom = ground.y + radiusY;
  // Keep logical height even when its top leaves the image; the renderer's video clip crops it.
  const headTop = bottom - (bottom - baselineTop) * AURA_HEIGHT_MULTIPLIER;
  return {
    ground, radius, radiusY,
    torso: { x: (shoulder.x + hip.x) / 2, y: shoulder.y + torsoHeight * 0.43 },
    auraWidth: radius,
    auraHeight: ground.y + radiusY - headTop,
    headTop, crownTop: crown.y, estimatedHeadHeightPx,
  };
}
