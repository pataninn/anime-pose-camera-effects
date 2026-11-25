import { describe, expect, it } from 'vitest';
import { POSE_LANDMARKS, type PoseFrame } from '@/entities/pose';
import { DEFAULT_POSE_MATCH_CONFIG } from './match-config';
import { matchAkazaPose } from './match-akaza-pose';
import { createPoseFixture, withImageJoint, withWorldJoint } from './pose-fixtures.test-utils';

function compactArmFixture(side: 'left' | 'right' = 'left'): PoseFrame {
  let frame = createPoseFixture('none');
  const shoulderX = side === 'left' ? 0.4 : 0.6;
  const direction = side === 'left' ? 1 : -1;
  const elbow = side === 'left' ? POSE_LANDMARKS.leftElbow : POSE_LANDMARKS.rightElbow;
  const wrist = side === 'left' ? POSE_LANDMARKS.leftWrist : POSE_LANDMARKS.rightWrist;
  frame = withImageJoint(frame, elbow, { x: shoulderX + direction * 0.045, y: 0.33 });
  return withImageJoint(frame, wrist, { x: shoulderX - direction * 0.03, y: 0.30 });
}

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
    expect(matchAkazaPose(frame).unmetConditions).toContain('Lower into a comfortable half-squat.');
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

  it('ignores contradictory world geometry when the image-space cluster matches', () => {
    let frame = compactArmFixture();
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftElbow, { x: -0.5, y: -0.4, z: 0 });
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftWrist, { x: -0.8, y: -0.4, z: 0 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: true });
  });

  it('accepts a folded, non-collinear compact arm without an extension-angle gate', () => {
    let frame = compactArmFixture();
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftElbow, { x: -0.2, y: -0.4, z: -0.5 });
    frame = withWorldJoint(frame, POSE_LANDMARKS.leftWrist, { x: -0.2, y: -0.4, z: -0.2 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: true });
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
    const original = compactArmFixture();
    const scaled: PoseFrame = {
      ...original,
      landmarks: original.landmarks.map((point) => ({ ...point, x: point.x * 0.8 + 0.1, y: point.y * 0.8 + 0.08, z: point.z * 0.8 })),
      worldLandmarks: original.worldLandmarks?.map((point) => ({ ...point, x: point.x * 2 + 1, y: point.y * 2 - 2, z: point.z * 2 + 0.3 })),
    };
    expect(matchAkazaPose(scaled)).toMatchObject({ tracking: 'usable', matches: true });
  });

  it('uses source dimensions consistently when the same body pixels use a different frame aspect', () => {
    const original = compactArmFixture();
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

  it('requires no world/depth data for the 2D cluster rule', () => {
    const original = compactArmFixture();
    expect(matchAkazaPose({ ...original, worldLandmarks: undefined }).matches).toBe(true);
    const invalidWorld = withWorldJoint(original, POSE_LANDMARKS.leftWrist, { z: NaN });
    expect(matchAkazaPose(invalidWorld).matches).toBe(true);
    const invalidUnusedDepth: PoseFrame = { ...original, landmarks: original.landmarks.map((joint) => ({ ...joint, z: NaN })), worldLandmarks: undefined };
    expect(matchAkazaPose(invalidUnusedDepth)).toMatchObject({ tracking: 'usable', matches: true });
  });

  it('accepts compact projected points without estimating forward depth', () => {
    const original = createPoseFixture();
    const frame: PoseFrame = {
      ...original,
      worldLandmarks: undefined,
      landmarks: original.landmarks.map((joint) => ({ ...joint, z: 0 })),
    };
    expect(matchAkazaPose(frame).matches).toBe(true);
  });

  it('accepts overlapping projected arm joints when body scale and 2D confidence remain usable', () => {
    let frame = createPoseFixture('none');
    frame = withImageJoint(frame, POSE_LANDMARKS.leftElbow, { x: 0.4, y: 0.25, z: NaN });
    frame = withImageJoint(frame, POSE_LANDMARKS.leftWrist, { x: 0.4, y: 0.25, z: NaN });
    frame = { ...frame, worldLandmarks: undefined };
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: true, matchedArm: 'left' });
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

  it.each(['left', 'right'] as const)('accepts a loose non-collinear %s arm cluster', (side) => {
    expect(matchAkazaPose(compactArmFixture(side))).toMatchObject({ tracking: 'usable', matches: true, matchedArm: side });
  });

  it.each(['left', 'right'] as const)('allows a broader bent %s arm near shoulder height beyond the old 0.7 cluster', (side) => {
    let frame = createPoseFixture('none');
    const shoulderX = side === 'left' ? 0.4 : 0.6;
    const direction = side === 'left' ? 1 : -1;
    const elbow = side === 'left' ? POSE_LANDMARKS.leftElbow : POSE_LANDMARKS.rightElbow;
    const wrist = side === 'left' ? POSE_LANDMARKS.leftWrist : POSE_LANDMARKS.rightWrist;
    frame = withImageJoint(frame, elbow, { x: shoulderX + direction * 0.12, y: 0.33 });
    frame = withImageJoint(frame, wrist, { x: shoulderX + direction * 0.17, y: 0.23 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: true, matchedArm: side });
    expect(matchAkazaPose(frame, { ...DEFAULT_POSE_MATCH_CONFIG, maximumArmClusterToShoulderRatio: 0.7 }).matches).toBe(false);
  });

  it('keeps the height band configurable without adding an elbow-height gate', () => {
    let frame = compactArmFixture();
    frame = withImageJoint(frame, POSE_LANDMARKS.leftElbow, { y: 0.03 });
    expect(matchAkazaPose(frame).matches).toBe(true);
    expect(matchAkazaPose(frame, { ...DEFAULT_POSE_MATCH_CONFIG, maximumWristHeightToShoulderRatio: 0.01 }).matches).toBe(false);
    expect(matchAkazaPose(frame, { ...DEFAULT_POSE_MATCH_CONFIG, maximumWristHeightToShoulderRatio: NaN }).tracking).toBe('unusable');
  });

  it('rejects hanging and overhead wrists through the broad height band, even inside the larger cluster', () => {
    const hanging = createPoseFixture('none');
    expect(matchAkazaPose(hanging).matches).toBe(false);
    expect(matchAkazaPose(hanging, { ...DEFAULT_POSE_MATCH_CONFIG, maximumWristHeightToShoulderRatio: 1 }).matches).toBe(true);
    let overhead = withImageJoint(hanging, POSE_LANDMARKS.leftElbow, { x: 0.4, y: 0.1 });
    overhead = withImageJoint(overhead, POSE_LANDMARKS.leftWrist, { x: 0.4, y: 0 });
    const result = matchAkazaPose(overhead);
    expect(result.matches).toBe(false);
    expect(result.unmetConditions).toContain('Keep your hand broadly near shoulder height.');
  });

  it('lets the named cluster-distance setting tighten or loosen pairwise proximity', () => {
    const frame = compactArmFixture();
    expect(matchAkazaPose(frame, { ...DEFAULT_POSE_MATCH_CONFIG, maximumArmClusterToShoulderRatio: 0.1 }).matches).toBe(false);
    expect(matchAkazaPose(frame, { ...DEFAULT_POSE_MATCH_CONFIG, maximumArmClusterToShoulderRatio: 0.7 }).matches).toBe(true);
    expect(matchAkazaPose(frame, { ...DEFAULT_POSE_MATCH_CONFIG, maximumArmClusterToShoulderRatio: NaN }).tracking).toBe('unusable');
  });

  it('rejects non-finite or hidden 2D arm observations while ignoring unused z', () => {
    const frame = compactArmFixture();
    expect(matchAkazaPose(withImageJoint(frame, POSE_LANDMARKS.leftElbow, { x: NaN })).tracking).toBe('unusable');
    expect(matchAkazaPose(withImageJoint(frame, POSE_LANDMARKS.leftWrist, { visibility: 0 })).tracking).toBe('unusable');
  });

  it('accepts a comfortable half-squat with thighs sloping down rather than level', () => {
    let frame = compactArmFixture();
    frame = withImageJoint(frame, POSE_LANDMARKS.leftKnee, { x: 0.34, y: 0.78 });
    frame = withImageJoint(frame, POSE_LANDMARKS.rightKnee, { x: 0.76, y: 0.78 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: true });
    expect(matchAkazaPose(frame, { ...DEFAULT_POSE_MATCH_CONFIG, maximumThighSlope: 0.55 }).matches).toBe(false);
  });

  it('does not treat a slight knee bend as the requested half-squat', () => {
    let frame = compactArmFixture();
    frame = withImageJoint(frame, POSE_LANDMARKS.leftKnee, { x: 0.4, y: 0.84 });
    frame = withImageJoint(frame, POSE_LANDMARKS.rightKnee, { x: 0.7, y: 0.84 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: false });
  });

  it('rejects wide standing even when diagonal thighs satisfy the looser slope limit', () => {
    let frame = compactArmFixture();
    frame = withImageJoint(frame, POSE_LANDMARKS.leftKnee, { x: 0.25, y: 0.95 });
    frame = withImageJoint(frame, POSE_LANDMARKS.rightKnee, { x: 0.85, y: 0.95 });
    expect(matchAkazaPose(frame)).toMatchObject({ tracking: 'usable', matches: false });
    expect(matchAkazaPose(frame, { ...DEFAULT_POSE_MATCH_CONFIG, maximumKneeDropToTorsoRatio: 1.1 }).matches).toBe(true);
  });
});
