import { POSE_LANDMARKS, type Landmark, type PoseFrame, type WorldLandmark } from '@/entities/pose';

/** Synthetic geometry for deterministic tests; not a recording or model-accuracy dataset. */
export function createPoseFixture(forwardArm: 'left' | 'right' | 'none' = 'left'): PoseFrame {
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
  const worldLandmarks: WorldLandmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (name: keyof typeof POSE_LANDMARKS, image: Landmark, world: WorldLandmark): void => {
    landmarks[POSE_LANDMARKS[name]] = image;
    worldLandmarks[POSE_LANDMARKS[name]] = world;
  };
  for (const side of ['left', 'right'] as const) {
    const left = side === 'left';
    const reaches = forwardArm === side;
    const shoulderX = left ? 0.4 : 0.6;
    const worldX = left ? -0.2 : 0.2;
    const outward = left ? -1 : 1;
    set(`${side}Shoulder`, { x: shoulderX, y: 0.25, z: 0, visibility: 0.95 }, { x: worldX, y: -0.4, z: 0 });
    set(`${side}Elbow`, {
      x: reaches ? shoulderX + 0.01 : shoulderX + outward * 0.03,
      y: reaches ? 0.26 : 0.4,
      z: reaches ? -0.15 : 0,
      visibility: 0.95,
    }, { x: reaches ? worldX : worldX + outward * 0.1, y: reaches ? -0.39 : -0.1, z: reaches ? -0.3 : 0 });
    set(`${side}Wrist`, {
      x: reaches ? shoulderX + 0.02 : shoulderX + outward * 0.04,
      y: reaches ? 0.25 : forwardArm === 'none' ? 0.55 : 0.415,
      z: reaches ? -0.3 : 0,
      visibility: 0.95,
    }, { x: reaches ? worldX : worldX + outward * 0.15, y: reaches ? -0.4 : 0.1, z: reaches ? -0.6 : 0 });
    set(`${side}Hip`, { x: left ? 0.45 : 0.65, y: 0.6, z: 0, visibility: 0.95 }, { x: left ? -0.15 : 0.15, y: 0, z: 0 });
    set(`${side}Knee`, { x: left ? 0.2 : 0.8, y: 0.64, z: 0, visibility: 0.95 }, { x: left ? -0.45 : 0.45, y: 0.03, z: 0.05 });
  }
  return {
    sessionId: 1,
    frameId: 1,
    timestampMs: 100,
    sourceWidthPx: 1280,
    sourceHeightPx: 720,
    landmarks,
    worldLandmarks,
  };
}

export function withImageJoint(frame: PoseFrame, index: number, patch: Partial<Landmark>): PoseFrame {
  return { ...frame, landmarks: frame.landmarks.map((joint, jointIndex) => jointIndex === index ? { ...joint, ...patch } : joint) };
}

export function withWorldJoint(frame: PoseFrame, index: number, patch: Partial<WorldLandmark>): PoseFrame {
  return { ...frame, worldLandmarks: frame.worldLandmarks?.map((joint, jointIndex) => jointIndex === index ? { ...joint, ...patch } : joint) };
}
