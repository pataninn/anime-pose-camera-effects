export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface Point3D extends Point2D {
  readonly z: number;
}

/** Image-space x/y are normalized; z is estimated depth, not a measured distance. */
export interface Landmark extends Point3D {
  readonly visibility: number;
  readonly presence?: number;
}

/** Estimated world-space coordinates must not be mixed with normalized image units. */
export interface WorldLandmark extends Point3D {
  readonly visibility?: number;
}

export interface SourceSize {
  readonly sourceWidthPx: number;
  readonly sourceHeightPx: number;
}

export interface PoseFrame extends SourceSize {
  readonly generation?: number;
  readonly sessionId: number;
  readonly frameId: number;
  readonly timestampMs: number;
  readonly landmarks: readonly Landmark[];
  readonly worldLandmarks?: readonly WorldLandmark[];
}

/** Anatomical left/right labels never change when a preview is mirrored. */
export const POSE_LANDMARKS = {
  nose: 0,
  leftEyeInner: 1,
  leftEye: 2,
  leftEyeOuter: 3,
  rightEyeInner: 4,
  rightEye: 5,
  rightEyeOuter: 6,
  leftEar: 7,
  rightEar: 8,
  mouthLeft: 9,
  mouthRight: 10,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftPinky: 17,
  rightPinky: 18,
  leftIndex: 19,
  rightIndex: 20,
  leftThumb: 21,
  rightThumb: 22,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFootIndex: 31,
  rightFootIndex: 32,
} as const;
