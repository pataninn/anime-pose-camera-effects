import { POSE_LANDMARKS, type Landmark, type PoseFrame } from '@/entities/pose';

/** Synthetic image geometry; not a recording or model-accuracy dataset. */
export function createPoseFixture(forwardArm: 'left' | 'right' | 'none' = 'left'): PoseFrame {
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: .95 }));
  const set = (name: keyof typeof POSE_LANDMARKS, x: number, y: number) => {
    landmarks[POSE_LANDMARKS[name]] = { x, y, visibility: .95 };
  };
  for (const side of ['left', 'right'] as const) {
    const left = side === 'left'; const reaches = forwardArm === side;
    const shoulderX = left ? .4 : .6; const outward = left ? -1 : 1;
    set(`${side}Shoulder`, shoulderX, .25);
    set(`${side}Elbow`, reaches ? shoulderX + .01 : shoulderX + outward * .03, reaches ? .26 : .4);
    set(`${side}Wrist`, reaches ? shoulderX + .02 : shoulderX + outward * .04, reaches ? .25 : forwardArm === 'none' ? .55 : .415);
    set(`${side}Hip`, left ? .45 : .65, .6);
    set(`${side}Knee`, left ? .2 : .8, .64);
  }
  return { sessionId: 1, frameId: 1, timestampMs: 100, sourceWidthPx: 1280, sourceHeightPx: 720, landmarks };
}

export function withImageJoint(frame: PoseFrame, index: number, patch: Partial<Landmark>): PoseFrame {
  return { ...frame, landmarks: frame.landmarks.map((joint, jointIndex) => jointIndex === index ? { ...joint, ...patch } : joint) };
}
