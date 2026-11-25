import { describe, expect, it } from 'vitest';
import { deriveAuraLayout } from './aura-layout';
import { createGroundedPoseFixture, patchGroundedJoint } from './aura-fixtures.test-utils';

describe('observed foot and upper-body geometry', () => {
  it('anchors to observed soles and independently identifies the upper torso', () => {
    const result = deriveAuraLayout(createGroundedPoseFixture());
    expect(result.usable).toBe(true);
    if (!result.usable) return;
    expect(result.packet.layout.groundCenter.y).toBe(0.78);
    expect(result.packet.layout.groundCenter.x).toBeCloseTo(0.53);
    expect(result.packet.layout.leftShoulder.y).toBe(0.22);
    expect(result.packet.layout.hipCenter.y).toBe(0.55);
  });
  it.each(['left', 'right'] as const)('accepts either visible toe or heel supplement on the %s foot', (side) => {
    const toeOnly = patchGroundedJoint(createGroundedPoseFixture(), `${side}Heel`, { visibility: 0 });
    const heelOnly = patchGroundedJoint(createGroundedPoseFixture(), `${side}FootIndex`, { visibility: 0 });
    expect(deriveAuraLayout(toeOnly).usable).toBe(true);
    expect(deriveAuraLayout(heelOnly).usable).toBe(true);
    expect(deriveAuraLayout(patchGroundedJoint(toeOnly, `${side}FootIndex`, { visibility: 0 })).usable).toBe(false);
  });
  it('never substitutes ankles, hips or default generic points for missing feet', () => {
    let frame = createGroundedPoseFixture();
    for (const name of ['leftHeel', 'leftFootIndex', 'rightHeel', 'rightFootIndex'] as const) frame = patchGroundedJoint(frame, name, { x: 0.5, y: 0.5 });
    expect(deriveAuraLayout(frame)).toMatchObject({ usable: false, reason: 'Step back until both feet are fully visible.' });
    expect(deriveAuraLayout(patchGroundedJoint(createGroundedPoseFixture(), 'leftAnkle', { y: 0.5 })).usable).toBe(false);
  });
  it.each([{ x: -0.01 }, { y: 1.01 }, { visibility: 0.1 }, { x: NaN }])('rejects unusable ankles without estimating their floor (%j)', (patch) => {
    expect(deriveAuraLayout(patchGroundedJoint(createGroundedPoseFixture(), 'rightAnkle', patch)).usable).toBe(false);
  });
  it('ignores absent heel confidence when a reliable toe remains, and ignores unused z', () => {
    let frame = patchGroundedJoint(createGroundedPoseFixture(), 'leftHeel', { visibility: 0 });
    frame = { ...frame, landmarks: frame.landmarks.map((point) => ({ ...point, z: NaN })) };
    expect(deriveAuraLayout(frame).usable).toBe(true);
  });
  it('rejects zero source/body scale and anatomically misplaced sole samples', () => {
    expect(deriveAuraLayout({ ...createGroundedPoseFixture(), sourceWidthPx: 0 }).usable).toBe(false);
    let frame = patchGroundedJoint(createGroundedPoseFixture(), 'rightShoulder', { x: 0.4 });
    expect(deriveAuraLayout(frame).usable).toBe(false);
    frame = patchGroundedJoint(createGroundedPoseFixture(), 'leftHeel', { y: 0.4 });
    frame = patchGroundedJoint(frame, 'leftFootIndex', { y: 0.4 });
    expect(deriveAuraLayout(frame).usable).toBe(false);
  });
});
