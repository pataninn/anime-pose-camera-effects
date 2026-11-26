import { POSE_LANDMARKS, type Landmark, type PoseFrame } from '../model/types';

/** Synthetic full-body geometry, including actual lower-leg/sole locations, for controlled checks. */
export function createGroundedPoseFixture(time = 0): PoseFrame {
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
  const set = (name: keyof typeof POSE_LANDMARKS, x: number, y: number) => { landmarks[POSE_LANDMARKS[name]] = { x, y, z: 0, visibility: 0.95 }; };
  set('leftShoulder', 0.4, 0.22); set('rightShoulder', 0.6, 0.22);
  set('nose', 0.5, 0.17); set('leftEye', 0.47, 0.15); set('rightEye', 0.53, 0.15);
  set('leftEar', 0.45, 0.17); set('rightEar', 0.55, 0.17);
  set('leftElbow', 0.43, 0.27); set('leftWrist', 0.47, 0.24);
  set('rightElbow', 0.63, 0.36); set('rightWrist', 0.64, 0.375);
  set('leftHip', 0.44, 0.55); set('rightHip', 0.64, 0.55);
  set('leftKnee', 0.28, 0.62); set('rightKnee', 0.78, 0.62);
  set('leftAnkle', 0.28, 0.74); set('rightAnkle', 0.78, 0.74);
  set('leftHeel', 0.27, 0.765); set('rightHeel', 0.79, 0.765);
  set('leftFootIndex', 0.31, 0.78); set('rightFootIndex', 0.75, 0.78);
  return { sessionId: 1, frameId: time + 1, timestampMs: time, sourceWidthPx: 1280, sourceHeightPx: 720, landmarks };
}
export function patchGroundedJoint(frame: PoseFrame, name: keyof typeof POSE_LANDMARKS, patch: Partial<Landmark>): PoseFrame {
  return { ...frame, landmarks: frame.landmarks.map((point, index) => index === POSE_LANDMARKS[name] ? { ...point, ...patch } : point) };
}
