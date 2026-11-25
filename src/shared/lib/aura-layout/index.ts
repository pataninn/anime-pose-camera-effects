import { mapNormalizedPoint, type DisplayPoint, type DisplayTransform, type NormalizedPoint } from '@/shared/lib/display-transform';

export interface AuraLayout {
  readonly leftFoot: NormalizedPoint;
  readonly rightFoot: NormalizedPoint;
  readonly groundCenter: NormalizedPoint;
  readonly leftShoulder: NormalizedPoint;
  readonly rightShoulder: NormalizedPoint;
  readonly hipCenter: NormalizedPoint;
}

export interface LiveAuraLayout {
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
}

export function projectAuraLayout(layout: AuraLayout, transform: DisplayTransform): ProjectedAura | null {
  const points = [layout.leftFoot, layout.rightFoot, layout.groundCenter, layout.leftShoulder, layout.rightShoulder, layout.hipCenter]
    .map((point) => mapNormalizedPoint(point, transform));
  const [leftFoot, rightFoot, ground, leftShoulder, rightShoulder, hip] = points;
  if (!leftFoot || !rightFoot || !ground || !leftShoulder || !rightShoulder || !hip) return null;
  const shoulderWidth = Math.hypot(rightShoulder.x - leftShoulder.x, rightShoulder.y - leftShoulder.y);
  const shoulder = { x: (leftShoulder.x + rightShoulder.x) / 2, y: (leftShoulder.y + rightShoulder.y) / 2 };
  const torsoHeight = hip.y - shoulder.y;
  if (shoulderWidth <= 1 || torsoHeight <= 1) return null;
  const radius = Math.min(Math.max(Math.abs(rightFoot.x - leftFoot.x) * 0.72, shoulderWidth * 0.65), transform.sourceWidthPx * transform.scale * 0.85);
  const radiusY = radius * 0.26;
  return {
    ground, radius, radiusY,
    torso: { x: (shoulder.x + hip.x) / 2, y: shoulder.y + torsoHeight * 0.43 },
    auraWidth: shoulderWidth * 0.98,
    auraHeight: torsoHeight * 0.85,
  };
}
