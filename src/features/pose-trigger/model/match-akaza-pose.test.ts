import { describe, expect, it } from 'vitest';
import { POSE_LANDMARKS, type PoseFrame } from '@/entities/pose';
import { DEFAULT_POSE_MATCH_CONFIG } from './match-config';
import { matchAkazaPose } from './match-akaza-pose';
import { createPoseFixture, withImageJoint, withWorldJoint } from './pose-fixtures.test-utils';

describe('reference stance matcher', () => {
  it.each(['left', 'right'] as const)('accepts the squat with a forward %s arm', (side) => {
    expect(matchAkazaPose(createPoseFixture(side))).toMatchObject({
      tracking: 'usable', matches: true, score: 1, matchedArm: side, unmetConditions: [],
    });
  });

  it('does not constrain the other arm or require tracked fingers', () => {
    let frame = createPoseFixture('left');
    frame = withImageJoint(frame, POSE_LANDMARKS.rightElbow, { visibility: 0 });
    frame = withImageJoint(frame, POSE_LANDMARKS.rightWrist, { visibility: 0 });
    frame = withImageJoint(frame, POSE_LANDMARKS.leftIndex, { visibility: 0, x: NaN });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: true, matchedArm: 'left' });
  });

  it('rejects standing even with a forward arm', () => {
    let frame = createPoseFixture();
    frame = withImageJoint(frame, POSE_LANDMARKS.leftKnee, { x: 0.45, y: 0.85 });
    frame = withImageJoint(frame, POSE_LANDMARKS.rightKnee, { x: 0.65, y: 0.85 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: false });
    expect(matchAkazaPose(frame).unmetConditions).toContain('Lower into a squat until your thighs are roughly level.');
  });

  it('rejects a squat without a forward reach', () => {
    expect(matchAkazaPose(createPoseFixture('none'))).toMatchObject({ tracking: 'usable', matches: false });
  });

  it('rejects a shoulder-height sideways arm despite its straight elbow', () => {
    let frame = createPoseFixture('none');
    frame = withImageJoint(frame, POSE_LANDMARKS.leftElbow, { x: 0.25, y: 0.25 });
    frame = withImageJoint(frame, POSE_LANDMARKS.leftWrist, { x: 0.1, y: 0.25 });
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftElbow, { x: -0.5, y: -0.4, z: 0 });
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftWrist, { x: -0.8, y: -0.4, z: 0 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: false });
  });

  it('rejects an overhead hand-up gesture', () => {
    let frame = createPoseFixture('none');
    frame = withImageJoint(frame, POSE_LANDMARKS.leftElbow, { x: 0.4, y: 0.1 });
    frame = withImageJoint(frame, POSE_LANDMARKS.leftWrist, { x: 0.4, y: 0 });
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftElbow, { x: -0.2, y: -0.7, z: 0 });
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftWrist, { x: -0.2, y: -1, z: 0 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: false });
  });

  it('does not override valid nonmatching world geometry with optimistic image depth', () => {
    let frame = createPoseFixture();
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftElbow, { x: -0.5, y: -0.4, z: 0 });
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftWrist, { x: -0.8, y: -0.4, z: 0 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: false });
  });

  it('rejects a folded reaching arm rather than requiring only wrist depth', () => {
    let frame = createPoseFixture();
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftElbow, { x: -0.2, y: -0.4, z: -0.5 });
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftWrist, { x: -0.2, y: -0.4, z: -0.2 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: false });
  });

  it('requires an upright torso and a wide stance', () => {
    let frame = createPoseFixture();
    frame = withImageJoint(frame, POSE_LANDMARKS.leftShoulder, { x: 0.15 });
    frame = withImageJoint(frame, POSE_LANDMARKS.rightShoulder, { x: 0.35 });
    const leaning = matchAkazaPose(frame);
    expect(leaning.matches).toBe(false);
    expect(leaning.unmetConditions).toContain('Keep your torso upright and face the camera.');

    frame = withImageJoint(createPoseFixture(), POSE_LANDMARKS.leftKnee, { x: 0.45 });
    frame = withImageJoint(frame, POSE_LANDMARKS.rightKnee, { x: 0.65 });
    expect(matchAkazaPose(frame).matches).toBe(false);
  });

  it('keeps positive matching stable under translation and uniform scale', () => {
    const original = createPoseFixture();
    const scaled: PoseFrame = {
      ...original,
      landmarks: original.landmarks.map((point) => ({ ...point, x: point.x * 0.8 + 0.1, y: point.y * 0.8 + 0.08, z: point.z * 0.8 })),
      worldLandmarks: original.worldLandmarks?.map((point) => ({ ...point, x: point.x * 2 + 1, y: point.y * 2 - 2, z: point.z * 2 + 0.3 })),
    };
    expect(matchAkazaPose(scaled)).toMatchObject({ tracking: 'usable', matches: true });
  });

  it('uses source dimensions consistently when the same body pixels use a different frame aspect', () => {
    const original = createPoseFixture();
    const resized: PoseFrame = {
      ...original,
      sourceWidthPx: 1600,
      sourceHeightPx: 1200,
      landmarks: original.landmarks.map((point) => ({ ...point, x: point.x * 1280 / 1600, y: point.y * 720 / 1200, z: point.z * 1280 / 1600 })),
    };
    expect(matchAkazaPose(resized)).toMatchObject({ tracking: 'usable', matches: true });
  });

  it.each([POSE_LANDMARKS.leftShoulder, POSE_LANDMARKS.rightHip, POSE_LANDMARKS.leftKnee])('rejects hidden required joint %i', (index) => {
    expect(matchAkazaPose(withImageJoint(createPoseFixture(), index, { visibility: 0.1 }))).toMatchObject({ tracking: 'unusable', matches: false, score: 0 });
  });

  it('rejects missing or degenerate body landmarks without producing NaN', () => {
    expect(matchAkazaPose({ ...createPoseFixture(), landmarks: [] })).toMatchObject({ tracking: 'unusable', score: 0 });
    let frame = createPoseFixture();
    const leftShoulder = frame.landmarks[POSE_LANDMARKS.leftShoulder];
    frame = withImageJoint(frame, POSE_LANDMARKS.rightShoulder, leftShoulder);
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'unusable', score: 0 });
    expect(matchAkazaPose(withImageJoint(createPoseFixture(), POSE_LANDMARKS.leftHip, { x: NaN }))).toMatchObject({ tracking: 'unusable', score: 0 });
  });

  it('cannot turn an occluded possible reaching arm into a confident release during a squat', () => {
    const frame = withImageJoint(createPoseFixture(), POSE_LANDMARKS.leftWrist, { visibility: 0 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'unusable', matches: false });
  });

  it('can confidently reject a visibly broken stance even if an arm is occluded', () => {
    let frame = withImageJoint(createPoseFixture(), POSE_LANDMARKS.leftWrist, { visibility: 0 });
    frame = withImageJoint(frame, POSE_LANDMARKS.leftKnee, { x: 0.45, y: 0.85 });
    frame = withImageJoint(frame, POSE_LANDMARKS.rightKnee, { x: 0.65, y: 0.85 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: false });
  });

  it('uses a documented image-depth fallback for missing or invalid world points', () => {
    const original = createPoseFixture();
    expect(matchAkazaPose({ ...original, worldLandmarks: undefined }).matches).toBe(true);
    const invalidWorld = withWorldJoint(original, POSE_LANDMARKS.leftWrist, { z: NaN });
    expect(matchAkazaPose(invalidWorld).matches).toBe(true);
    expect(matchAkazaPose({ ...original, worldLandmarks: undefined }, { ...DEFAULT_POSE_MATCH_CONFIG, allowImageDepthFallback: false }))
      .toMatchObject({ tracking: 'unusable', matches: false });
  });

  it('does not interpret a short projected arm with no forward depth as a reach', () => {
    const original = createPoseFixture();
    const frame: PoseFrame = {
      ...original,
      worldLandmarks: undefined,
      landmarks: original.landmarks.map((joint) => ({ ...joint, z: 0 })),
    };
    expect(matchAkazaPose(frame).matches).toBe(false);
  });

  it('rejects invalid source dimensions and invalid configuration', () => {
    expect(matchAkazaPose({ ...createPoseFixture(), sourceWidthPx: 0 })).toMatchObject({ tracking: 'unusable', score: 0 });
    expect(matchAkazaPose(createPoseFixture(), { ...DEFAULT_POSE_MATCH_CONFIG, minimumVisibility: NaN }))
      .toMatchObject({ tracking: 'unusable', score: 0 });
  });

  it('keeps every failed hard condition below a valid trigger score', () => {
    const result = matchAkazaPose(createPoseFixture('none'));
    expect(result.matches).toBe(false);
    expect(result.score).toBeLessThan(0.6);
  });
});
