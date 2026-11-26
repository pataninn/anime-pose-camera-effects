export interface PoseMatchConfig {
  readonly minimumVisibility: number;
  readonly maximumThighSlope: number;
  readonly maximumKneeDropToTorsoRatio: number;
  readonly minimumThighToShoulderRatio: number;
  readonly minimumKneeSpreadToHipRatio: number;
  readonly maximumTorsoLean: number;
  readonly minimumTorsoToShoulderRatio: number;
  readonly maximumArmClusterToShoulderRatio: number;
  readonly maximumWristHeightToShoulderRatio: number;
  readonly minimumChargingElbowDropToShoulderRatio: number;
  readonly maximumChargingUpperArmLean: number;
  readonly maximumChargingWristToElbowRatio: number;
}

/** Tunable prototype tolerances, not measured recognition accuracy or calibrated angles. */
export const DEFAULT_POSE_MATCH_CONFIG: PoseMatchConfig = {
  minimumVisibility: 0.55,
  // abs(hip-to-knee pixel y delta) / 2D thigh length, not a knee angle.
  // Raise to permit a shallower squat; 0.8 is a loose half-squat starting point.
  maximumThighSlope: 0.8,
  // Maximum downward knee distance from its hip / upright shoulder-to-hip height.
  // Keeps a wide standing stance from passing on thigh slope alone; raise to relax.
  maximumKneeDropToTorsoRatio: 0.65,
  minimumThighToShoulderRatio: 0.3,
  minimumKneeSpreadToHipRatio: 1.25,
  maximumTorsoLean: 0.5,
  minimumTorsoToShoulderRatio: 0.55,
  // Largest pairwise shoulder/elbow/wrist distance in source pixels / shoulder width.
  // Raise for a looser 2D cluster. No straight elbow, collinearity or depth is needed.
  maximumArmClusterToShoulderRatio: 1.0,
  // Absolute wrist-to-own-shoulder vertical pixel gap / shoulder width.
  // A broad near-shoulder band keeps hanging/overhead hands out; raise for more height freedom.
  maximumWristHeightToShoulderRatio: 0.6,
  // Opposite upper arm drops downward: lower this to allow a smaller visible drop.
  minimumChargingElbowDropToShoulderRatio: 0.2,
  // abs(shoulder-to-elbow x gap) / downward y gap; raise for a looser vertical upper arm.
  maximumChargingUpperArmLean: 0.65,
  // 2D wrist-to-elbow distance / shoulder width; raise for a looser charging cluster.
  // Exact projected overlap counts. This is a wrist proxy, not closed-fist recognition.
  maximumChargingWristToElbowRatio: 0.35,
};
