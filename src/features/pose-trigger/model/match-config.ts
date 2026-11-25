export interface PoseMatchConfig {
  readonly minimumVisibility: number;
  readonly maximumThighSlope: number;
  readonly minimumThighToShoulderRatio: number;
  readonly minimumKneeSpreadToHipRatio: number;
  readonly maximumTorsoLean: number;
  readonly minimumTorsoToShoulderRatio: number;
  readonly maximumWristHeightToShoulderRatio: number;
  readonly minimumElbowAngleDegrees: number;
  readonly minimumForwardReachRatio: number;
  readonly maximumArmVerticalRatio: number;
  readonly allowImageDepthFallback: boolean;
}

/** Tunable prototype tolerances, not measured recognition accuracy or calibrated angles. */
export const DEFAULT_POSE_MATCH_CONFIG: PoseMatchConfig = {
  minimumVisibility: 0.55,
  maximumThighSlope: 0.55,
  minimumThighToShoulderRatio: 0.3,
  minimumKneeSpreadToHipRatio: 1.25,
  maximumTorsoLean: 0.5,
  minimumTorsoToShoulderRatio: 0.55,
  maximumWristHeightToShoulderRatio: 0.55,
  minimumElbowAngleDegrees: 125,
  minimumForwardReachRatio: 0.45,
  maximumArmVerticalRatio: 0.5,
  allowImageDepthFallback: true,
};
