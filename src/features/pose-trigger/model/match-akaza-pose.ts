import {
  angleDegrees3D,
  distance2D,
  distance3D,
  isVisibleLandmark,
  midpoint2D,
  POSE_LANDMARKS,
  toImagePoint,
  type Landmark,
  type Point2D,
  type Point3D,
  type PoseFrame,
} from '@/entities/pose';
import { DEFAULT_POSE_MATCH_CONFIG, type PoseMatchConfig } from './match-config';

type ArmSide = 'left' | 'right';

export type PoseMatchResult =
  | {
    readonly tracking: 'unusable';
    readonly matches: false;
    readonly score: 0;
    readonly reason: string;
    readonly unmetConditions: readonly string[];
  }
  | {
    readonly tracking: 'usable';
    readonly matches: boolean;
    readonly score: number;
    readonly matchedArm: ArmSide | null;
    readonly unmetConditions: readonly string[];
    readonly anchor: Point2D;
  };

interface ArmResult {
  readonly usable: boolean;
  readonly matches: boolean;
  readonly unmetConditions: readonly string[];
}

const MIN_BODY_LENGTH = 1e-8;

function unusable(reason: string): PoseMatchResult {
  return { tracking: 'unusable', matches: false, score: 0, reason, unmetConditions: [reason] };
}

function usableLandmark(frame: PoseFrame, index: number, config: PoseMatchConfig): Landmark | null {
  const landmark = frame.landmarks[index];
  return isVisibleLandmark(landmark, config.minimumVisibility) ? landmark : null;
}

function finitePoint3D(point: Point3D | undefined): point is Point3D {
  return Boolean(point && [point.x, point.y, point.z].every(Number.isFinite));
}

function hasArmGeometry(shoulder: Point3D, elbow: Point3D, wrist: Point3D): boolean {
  const upperLength = distance3D(shoulder, elbow);
  const lowerLength = distance3D(elbow, wrist);
  return upperLength !== null && lowerLength !== null &&
    upperLength > MIN_BODY_LENGTH && lowerLength > MIN_BODY_LENGTH;
}

function armCoordinates(
  frame: PoseFrame,
  indices: readonly [number, number, number],
  image: readonly [Landmark, Landmark, Landmark],
  config: PoseMatchConfig,
): readonly [Point3D, Point3D, Point3D] | null {
  const shoulder = frame.worldLandmarks?.[indices[0]];
  const elbow = frame.worldLandmarks?.[indices[1]];
  const wrist = frame.worldLandmarks?.[indices[2]];
  if (finitePoint3D(shoulder) && finitePoint3D(elbow) && finitePoint3D(wrist) && hasArmGeometry(shoulder, elbow, wrist)) {
    return [shoulder, elbow, wrist];
  }
  if (!config.allowImageDepthFallback) return null;

  // MediaPipe image z is approximately in image-width units, not image-height units.
  const convert = (point: Landmark): Point3D => ({
    x: point.x * frame.sourceWidthPx,
    y: point.y * frame.sourceHeightPx,
    z: point.z * frame.sourceWidthPx,
  });
  const points = [convert(image[0]), convert(image[1]), convert(image[2])] as const;
  return points.every(finitePoint3D) && hasArmGeometry(...points) ? points : null;
}

function checkArm(frame: PoseFrame, side: ArmSide, shoulderWidth: number, config: PoseMatchConfig): ArmResult {
  const indices = side === 'left'
    ? [POSE_LANDMARKS.leftShoulder, POSE_LANDMARKS.leftElbow, POSE_LANDMARKS.leftWrist] as const
    : [POSE_LANDMARKS.rightShoulder, POSE_LANDMARKS.rightElbow, POSE_LANDMARKS.rightWrist] as const;
  const shoulder = usableLandmark(frame, indices[0], config);
  const elbow = usableLandmark(frame, indices[1], config);
  const wrist = usableLandmark(frame, indices[2], config);
  if (!shoulder || !elbow || !wrist) return { usable: false, matches: false, unmetConditions: [] };

  const points = armCoordinates(frame, indices, [shoulder, elbow, wrist], config);
  if (!points) return { usable: false, matches: false, unmetConditions: [] };
  const [worldShoulder, worldElbow, worldWrist] = points;
  const upperLength = distance3D(worldShoulder, worldElbow);
  const lowerLength = distance3D(worldElbow, worldWrist);
  const elbowAngle = angleDegrees3D(worldShoulder, worldElbow, worldWrist);
  if (upperLength === null || lowerLength === null || elbowAngle === null) {
    return { usable: false, matches: false, unmetConditions: [] };
  }

  const armLength = upperLength + lowerLength;
  const unmetConditions: string[] = [];
  if (Math.abs(wrist.y - shoulder.y) * frame.sourceHeightPx / shoulderWidth > config.maximumWristHeightToShoulderRatio) {
    unmetConditions.push('Keep your reaching arm near shoulder height.');
  }
  if (elbowAngle < config.minimumElbowAngleDegrees) unmetConditions.push('Extend your reaching arm a little more.');
  if (
    (worldShoulder.z - worldWrist.z) / armLength < config.minimumForwardReachRatio ||
    Math.abs(worldWrist.y - worldShoulder.y) / armLength > config.maximumArmVerticalRatio
  ) unmetConditions.push('Reach either arm forward toward the camera.');

  return { usable: true, matches: unmetConditions.length === 0, unmetConditions };
}

function validConfig(config: PoseMatchConfig): boolean {
  const values = [
    config.minimumVisibility, config.maximumThighSlope, config.minimumThighToShoulderRatio,
    config.minimumKneeSpreadToHipRatio, config.maximumTorsoLean, config.minimumTorsoToShoulderRatio,
    config.maximumWristHeightToShoulderRatio, config.minimumElbowAngleDegrees,
    config.minimumForwardReachRatio, config.maximumArmVerticalRatio,
  ];
  return values.every((value) => Number.isFinite(value) && value >= 0) &&
    config.minimumVisibility <= 1 && config.maximumThighSlope <= 1 &&
    config.minimumElbowAngleDegrees <= 180 && config.minimumForwardReachRatio <= 1 &&
    config.maximumArmVerticalRatio <= 1;
}

/** Reference-based body-position heuristic; does not recognize palms or finger shapes. */
export function matchAkazaPose(frame: PoseFrame, config = DEFAULT_POSE_MATCH_CONFIG): PoseMatchResult {
  if (!validConfig(config)) return unusable('Pose settings are not valid.');
  if (
    !Number.isFinite(frame.sourceWidthPx) || frame.sourceWidthPx <= 0 ||
    !Number.isFinite(frame.sourceHeightPx) || frame.sourceHeightPx <= 0
  ) return unusable('Waiting for camera dimensions.');

  const leftShoulder = usableLandmark(frame, POSE_LANDMARKS.leftShoulder, config);
  const rightShoulder = usableLandmark(frame, POSE_LANDMARKS.rightShoulder, config);
  const leftHip = usableLandmark(frame, POSE_LANDMARKS.leftHip, config);
  const rightHip = usableLandmark(frame, POSE_LANDMARKS.rightHip, config);
  const leftKnee = usableLandmark(frame, POSE_LANDMARKS.leftKnee, config);
  const rightKnee = usableLandmark(frame, POSE_LANDMARKS.rightKnee, config);
  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip || !leftKnee || !rightKnee) {
    return unusable('Keep your shoulders, hips, and knees clearly in view.');
  }

  const shoulders = [toImagePoint(leftShoulder, frame), toImagePoint(rightShoulder, frame)] as const;
  const hips = [toImagePoint(leftHip, frame), toImagePoint(rightHip, frame)] as const;
  const knees = [toImagePoint(leftKnee, frame), toImagePoint(rightKnee, frame)] as const;
  const [leftShoulderPx, rightShoulderPx] = shoulders;
  const [leftHipPx, rightHipPx] = hips;
  const [leftKneePx, rightKneePx] = knees;
  if (!leftShoulderPx || !rightShoulderPx || !leftHipPx || !rightHipPx || !leftKneePx || !rightKneePx) {
    return unusable('Body tracking is not usable yet.');
  }

  const shoulderWidth = distance2D(leftShoulderPx, rightShoulderPx);
  const hipWidth = distance2D(leftHipPx, rightHipPx);
  const kneeWidth = distance2D(leftKneePx, rightKneePx);
  const leftThigh = distance2D(leftHipPx, leftKneePx);
  const rightThigh = distance2D(rightHipPx, rightKneePx);
  const shoulderCenter = midpoint2D(leftShoulderPx, rightShoulderPx);
  const hipCenter = midpoint2D(leftHipPx, rightHipPx);
  const anchor = midpoint2D(leftShoulder, rightShoulder);
  if (
    shoulderWidth === null || hipWidth === null || kneeWidth === null || leftThigh === null || rightThigh === null ||
    shoulderWidth < MIN_BODY_LENGTH || hipWidth < MIN_BODY_LENGTH ||
    leftThigh < MIN_BODY_LENGTH || rightThigh < MIN_BODY_LENGTH || !shoulderCenter || !hipCenter || !anchor
  ) return unusable('Face the camera and keep your body clearly in view.');

  const unmetConditions: string[] = [];
  if (
    Math.abs(leftKneePx.y - leftHipPx.y) / leftThigh > config.maximumThighSlope ||
    Math.abs(rightKneePx.y - rightHipPx.y) / rightThigh > config.maximumThighSlope ||
    Math.min(leftThigh, rightThigh) / shoulderWidth < config.minimumThighToShoulderRatio
  ) unmetConditions.push('Lower into a squat until your thighs are roughly level.');
  if (kneeWidth / hipWidth < config.minimumKneeSpreadToHipRatio) unmetConditions.push('Keep your feet and knees apart.');
  const torsoRise = hipCenter.y - shoulderCenter.y;
  if (
    torsoRise / shoulderWidth < config.minimumTorsoToShoulderRatio ||
    Math.abs(shoulderCenter.x - hipCenter.x) / Math.max(torsoRise, MIN_BODY_LENGTH) > config.maximumTorsoLean
  ) unmetConditions.push('Keep your torso upright and face the camera.');

  const leftArm = checkArm(frame, 'left', shoulderWidth, config);
  const rightArm = checkArm(frame, 'right', shoulderWidth, config);
  const matchedArm = leftArm.matches ? 'left' : rightArm.matches ? 'right' : null;
  // An occluded arm during a valid squat cannot prove the pose was released.
  if (!matchedArm && unmetConditions.length === 0 && (!leftArm.usable || !rightArm.usable)) {
    return unusable('Keep your reaching arm clearly in view.');
  }
  if (!matchedArm) {
    const candidate = leftArm.usable && (!rightArm.usable || leftArm.unmetConditions.length <= rightArm.unmetConditions.length)
      ? leftArm : rightArm;
    unmetConditions.push(...(candidate.usable ? candidate.unmetConditions : ['Keep your reaching arm clearly in view.']));
  }
  const matches = unmetConditions.length === 0 && matchedArm !== null;
  return {
    tracking: 'usable',
    matches,
    score: matches ? 1 : Math.max(0, 0.6 - unmetConditions.length * 0.1),
    matchedArm: matches ? matchedArm : null,
    unmetConditions,
    anchor,
  };
}
