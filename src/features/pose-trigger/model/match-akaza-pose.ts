import {
  distance2D,
  midpoint2D,
  POSE_LANDMARKS,
  toImagePoint,
  type Landmark,
  type Point2D,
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
  // This matcher is deliberately 2D: estimated image/world z does not gate usability.
  if (!landmark || ![landmark.x, landmark.y, landmark.visibility].every(Number.isFinite)
    || landmark.visibility < config.minimumVisibility || landmark.visibility > 1) return null;
  if (landmark.presence !== undefined && (!Number.isFinite(landmark.presence)
    || landmark.presence < config.minimumVisibility || landmark.presence > 1)) return null;
  return landmark;
}

function checkArm(frame: PoseFrame, side: ArmSide, shoulderWidth: number, config: PoseMatchConfig): ArmResult {
  const indices = side === 'left'
    ? [POSE_LANDMARKS.leftShoulder, POSE_LANDMARKS.leftElbow, POSE_LANDMARKS.leftWrist] as const
    : [POSE_LANDMARKS.rightShoulder, POSE_LANDMARKS.rightElbow, POSE_LANDMARKS.rightWrist] as const;
  const shoulder = usableLandmark(frame, indices[0], config);
  const elbow = usableLandmark(frame, indices[1], config);
  const wrist = usableLandmark(frame, indices[2], config);
  if (!shoulder || !elbow || !wrist) return { usable: false, matches: false, unmetConditions: [] };

  const shoulderPx = toImagePoint(shoulder, frame);
  const elbowPx = toImagePoint(elbow, frame);
  const wristPx = toImagePoint(wrist, frame);
  if (!shoulderPx || !elbowPx || !wristPx) return { usable: false, matches: false, unmetConditions: [] };
  const distances = [distance2D(shoulderPx, elbowPx), distance2D(elbowPx, wristPx), distance2D(shoulderPx, wristPx)];
  if (distances.some((distance) => distance === null)) return { usable: false, matches: false, unmetConditions: [] };
  const maximumDistance = Math.max(...distances.filter((distance): distance is number => distance !== null));
  const unmetConditions: string[] = [];
  if (maximumDistance / shoulderWidth > config.maximumArmClusterToShoulderRatio) {
    unmetConditions.push('Bring either arm toward the camera with a relaxed bend.');
  }
  if (Math.abs(wristPx.y - shoulderPx.y) / shoulderWidth > config.maximumWristHeightToShoulderRatio) {
    unmetConditions.push('Keep your hand broadly near shoulder height.');
  }
  return { usable: true, matches: unmetConditions.length === 0, unmetConditions };
}

function validConfig(config: PoseMatchConfig): boolean {
  const values = [
    config.minimumVisibility, config.maximumThighSlope, config.maximumKneeDropToTorsoRatio, config.minimumThighToShoulderRatio,
    config.minimumKneeSpreadToHipRatio, config.maximumTorsoLean, config.minimumTorsoToShoulderRatio,
    config.maximumArmClusterToShoulderRatio,
    config.maximumWristHeightToShoulderRatio,
    config.minimumChargingElbowDropToShoulderRatio, config.maximumChargingUpperArmLean, config.maximumChargingWristToElbowRatio,
  ];
  return values.every((value) => Number.isFinite(value) && value >= 0) &&
    config.minimumVisibility <= 1 && config.maximumThighSlope <= 1 &&
    config.maximumArmClusterToShoulderRatio > 0;
}

function checkChargingArm(frame: PoseFrame, side: ArmSide, shoulderWidth: number, config: PoseMatchConfig): ArmResult {
  const shoulder = usableLandmark(frame, side === 'left' ? POSE_LANDMARKS.leftShoulder : POSE_LANDMARKS.rightShoulder, config);
  const elbow = usableLandmark(frame, side === 'left' ? POSE_LANDMARKS.leftElbow : POSE_LANDMARKS.rightElbow, config);
  const wrist = usableLandmark(frame, side === 'left' ? POSE_LANDMARKS.leftWrist : POSE_LANDMARKS.rightWrist, config);
  if (!shoulder || !elbow || !wrist) return { usable:false, matches:false, unmetConditions:[] };
  const shoulderPx = toImagePoint(shoulder, frame); const elbowPx = toImagePoint(elbow, frame); const wristPx = toImagePoint(wrist, frame);
  if (!shoulderPx || !elbowPx || !wristPx) return { usable:false,matches:false,unmetConditions:[] };
  const drop = elbowPx.y - shoulderPx.y; const wristGap = distance2D(wristPx, elbowPx);
  if (wristGap === null) return { usable:false,matches:false,unmetConditions:[] };
  const unmetConditions:string[] = [];
  if (drop <= 0 || drop / shoulderWidth < config.minimumChargingElbowDropToShoulderRatio
    || Math.abs(elbowPx.x - shoulderPx.x) / drop > config.maximumChargingUpperArmLean) {
    unmetConditions.push('Keep your other elbow below its shoulder, with the upper arm roughly vertical.');
  }
  if (wristGap / shoulderWidth > config.maximumChargingWristToElbowRatio) unmetConditions.push('Bring your other wrist close to its elbow in the camera view.');
  return { usable:true,matches:unmetConditions.length === 0,unmetConditions };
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
  const torsoRise = hipCenter.y - shoulderCenter.y;
  const kneeDrop = Math.max(0, leftKneePx.y - leftHipPx.y, rightKneePx.y - rightHipPx.y);
  if (
    Math.abs(leftKneePx.y - leftHipPx.y) / leftThigh > config.maximumThighSlope ||
    Math.abs(rightKneePx.y - rightHipPx.y) / rightThigh > config.maximumThighSlope ||
    Math.min(leftThigh, rightThigh) / shoulderWidth < config.minimumThighToShoulderRatio ||
    kneeDrop / Math.max(torsoRise, MIN_BODY_LENGTH) > config.maximumKneeDropToTorsoRatio
  ) unmetConditions.push('Lower into a comfortable half-squat.');
  if (kneeWidth / hipWidth < config.minimumKneeSpreadToHipRatio) unmetConditions.push('Keep your feet and knees apart.');
  if (
    torsoRise / shoulderWidth < config.minimumTorsoToShoulderRatio ||
    Math.abs(shoulderCenter.x - hipCenter.x) / Math.max(torsoRise, MIN_BODY_LENGTH) > config.maximumTorsoLean
  ) unmetConditions.push('Keep your torso upright and face the camera.');

  const leftArm = checkArm(frame, 'left', shoulderWidth, config);
  const rightArm = checkArm(frame, 'right', shoulderWidth, config);
  const leftCharge = checkChargingArm(frame, 'left', shoulderWidth, config);
  const rightCharge = checkChargingArm(frame, 'right', shoulderWidth, config);
  const matchedArm = leftArm.matches && rightCharge.matches ? 'left' : rightArm.matches && leftCharge.matches ? 'right' : null;
  // An occluded arm during a valid squat cannot prove the pose was released.
  if (!matchedArm && unmetConditions.length === 0 && (!leftArm.usable || !rightArm.usable || !leftCharge.usable || !rightCharge.usable)) {
    return unusable('Keep both arms clearly in view.');
  }
  if (!matchedArm) {
    const candidate = leftArm.matches ? rightCharge : rightArm.matches ? leftCharge
      : leftArm.usable && (!rightArm.usable || leftArm.unmetConditions.length <= rightArm.unmetConditions.length) ? leftArm : rightArm;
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
