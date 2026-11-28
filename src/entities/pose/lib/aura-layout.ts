import type { AuraLayout, LiveAuraLayout } from '@/shared/lib/aura-layout';
import { POSE_LANDMARKS, type Landmark, type PoseFrame } from '../model/types';
import { distance2D, midpoint2D, toImagePoint } from './geometry';

export type AuraLayoutResult = { readonly usable: true; readonly packet: LiveAuraLayout }
  | { readonly usable: false; readonly reason: string };
const STEP_BACK = 'Step back until both feet are fully visible.';

/** Visual framing only: do not modify the independently tuned squat/arm matcher. */
export function deriveAuraLayout(frame: PoseFrame, minimumVisibility = 0.55): AuraLayoutResult {
  // validate source and individual landmarks
  const invalid = (): AuraLayoutResult => ({ usable: false, reason: STEP_BACK });
  if (![frame.sourceWidthPx, frame.sourceHeightPx].every((value) => Number.isFinite(value) && value > 0)) return invalid();
  const point = (index: number): Landmark | null => {
    const value = frame.landmarks[index];
    if (!value || ![value.x, value.y, value.visibility].every(Number.isFinite)
      || value.x < 0 || value.x > 1 || value.y < 0 || value.y > 1
      || value.visibility < minimumVisibility || value.visibility > 1
      || (value.presence !== undefined && (!Number.isFinite(value.presence) || value.presence < minimumVisibility || value.presence > 1))) return null;
    return value;
  };
  const leftShoulder = point(POSE_LANDMARKS.leftShoulder);
  const rightShoulder = point(POSE_LANDMARKS.rightShoulder);
  const leftHip = point(POSE_LANDMARKS.leftHip);
  const rightHip = point(POSE_LANDMARKS.rightHip);
  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) return invalid();
  const shoulderPx = toImagePoint(leftShoulder, frame);
  const otherShoulderPx = toImagePoint(rightShoulder, frame);
  const hipCenter = midpoint2D(leftHip, rightHip);
  const shoulderCenter = midpoint2D(leftShoulder, rightShoulder);
  if (!shoulderPx || !otherShoulderPx || !hipCenter || !shoulderCenter) return invalid();
  const shoulderWidth = distance2D(shoulderPx, otherShoulderPx);
  const torsoHeight = hipCenter.y - shoulderCenter.y;
  if (!shoulderWidth || shoulderWidth < 1 || torsoHeight <= 0.01) return invalid();

  function foot(side: 'left' | 'right') {
    const ankle = point(side === 'left' ? POSE_LANDMARKS.leftAnkle : POSE_LANDMARKS.rightAnkle);
    const knee = point(side === 'left' ? POSE_LANDMARKS.leftKnee : POSE_LANDMARKS.rightKnee);
    const hip = side === 'left' ? leftHip : rightHip;
    if (!ankle || !knee || !hip || ankle.y <= knee.y + torsoHeight * 0.1 || ankle.y <= hip.y) return null;
    const anklePx = toImagePoint(ankle, frame);
    if (!anklePx) return null;
    const samples = [
      point(side === 'left' ? POSE_LANDMARKS.leftHeel : POSE_LANDMARKS.rightHeel),
      point(side === 'left' ? POSE_LANDMARKS.leftFootIndex : POSE_LANDMARKS.rightFootIndex),
    ].filter((sample): sample is Landmark => {
      if (!sample || !shoulderWidth || sample.y < ankle.y - torsoHeight * 0.12 || sample.y <= knee.y + torsoHeight * 0.1) return false;
      const samplePx = toImagePoint(sample, frame);
      const length = samplePx ? distance2D(anklePx, samplePx) : null;
      return length !== null && length <= shoulderWidth * 0.7;
    });
    if (!samples.length) return null;
    return { x: samples.reduce((sum, sample) => sum + sample.x, 0) / samples.length, y: Math.max(...samples.map((sample) => sample.y)) };
  }
  const leftFoot = foot('left');
  const rightFoot = foot('right');
  if (!leftFoot || !rightFoot || Math.abs(rightFoot.x - leftFoot.x) * frame.sourceWidthPx < shoulderWidth * 0.1) return invalid();
  const groundCenter = midpoint2D(leftFoot, rightFoot);
  if (!groundCenter) return invalid();
  // Pose has no crown landmark. Estimate above reliable face samples, or use a bounded
  // shoulder/torso estimate if face tracking is absent; this is visual layout, never a matcher gate.
  const face = [POSE_LANDMARKS.nose, POSE_LANDMARKS.leftEye, POSE_LANDMARKS.rightEye, POSE_LANDMARKS.leftEar, POSE_LANDMARKS.rightEar].map(point).filter((sample): sample is Landmark => sample !== null
    && sample.y < shoulderCenter.y && sample.y >= shoulderCenter.y - torsoHeight * 0.8
    && Math.abs(sample.x - shoulderCenter.x) * frame.sourceWidthPx <= shoulderWidth * 0.8);
  const fallbackTop = shoulderCenter.y - Math.min(torsoHeight * 0.35, shoulderWidth / frame.sourceHeightPx * 0.5);
  const faceTop = face.length >= 2 ? Math.min(...face.map((sample) => sample.y))
    - Math.min(shoulderWidth / frame.sourceHeightPx * 0.12, torsoHeight * 0.25) : fallbackTop;
  const headCrown = { x: shoulderCenter.x, y: Math.max(0, Math.min(shoulderCenter.y - torsoHeight * 0.05, Math.max(shoulderCenter.y - torsoHeight * 0.8, faceTop))) };
  const layout: AuraLayout = { leftFoot, rightFoot, groundCenter, leftShoulder, rightShoulder, hipCenter, headCrown };
  return { usable: true, packet: { generation: frame.generation, sessionId: frame.sessionId, frameId: frame.frameId, timestampMs: frame.timestampMs, sourceWidthPx: frame.sourceWidthPx, sourceHeightPx: frame.sourceHeightPx, layout } };
}
