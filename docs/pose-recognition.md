# Pose recognition and tuning

[Back to the README](../README.md)

## Recognition rules

The matcher recognizes a comfortable half-squat with an upright torso. Either arm can be the forward arm, provided the opposite arm takes the charging position.

| Arm | Image-space rule |
| --- | --- |
| Forward | Shoulder, elbow and wrist form a loose cluster, with the wrist broadly near shoulder height |
| Charging | Elbow is below the shoulder, upper arm is roughly vertical, and wrist is close to the elbow |

Exact wrist/elbow overlap is accepted. Recognition uses body-relative distances in aspect-correct 2D source pixels. Closed fingers, palm orientation and depth are outside the current matcher.

Required joints must have finite coordinates and sufficient confidence. An occluded required arm is treated as unusable tracking, which avoids counting disappearance as a deliberate pose release.

## Framing for the effect

The stage applies a separate visible-feet gate. Each foot requires an in-bounds ankle and a usable same-side toe or heel. Knees, shoulders and hips also provide body-scale and anatomical checks.

Missing feet produce the step-back guidance. Decorative glyph edges can extend beyond the image without blocking activation.

## Adjusting tolerances

Edit `DEFAULT_POSE_MATCH_CONFIG` in `src/features/pose-trigger/model/match-config.ts`. Change one value at a time and check both intended poses and near misses.

### Forward arm

| Setting | Default | Interpretation and adjustment |
| --- | --- | --- |
| `maximumArmClusterToShoulderRatio` | `1.0` | Largest shoulder/elbow/wrist distance divided by shoulder width. Increase for a looser cluster. |
| `maximumWristHeightToShoulderRatio` | `0.6` | Absolute vertical wrist/shoulder gap divided by shoulder width. Increase for more height freedom. |

### Charging arm

| Setting | Default | Interpretation and adjustment |
| --- | --- | --- |
| `minimumChargingElbowDropToShoulderRatio` | `0.2` | Downward shoulder/elbow gap divided by shoulder width. Decrease to accept a smaller drop. |
| `maximumChargingUpperArmLean` | `0.65` | Horizontal shoulder/elbow gap divided by its downward gap. Increase to accept more lean. |
| `maximumChargingWristToElbowRatio` | `0.35` | Wrist/elbow distance divided by shoulder width. Increase for looser proximity. |

### Squat and torso

| Setting | Default | Interpretation and adjustment |
| --- | --- | --- |
| `maximumThighSlope` | `0.8` | Absolute hip/knee vertical gap divided by thigh length. Increase for a shallower squat. |
| `maximumKneeDropToTorsoRatio` | `0.65` | Downward knee/hip gap relative to torso height. Increase to relax squat depth. |
| `minimumThighToShoulderRatio` | `0.3` | Minimum visible thigh length relative to shoulder width. |
| `minimumKneeSpreadToHipRatio` | `1.25` | Minimum knee spread relative to hip width. |
| `maximumTorsoLean` | `0.5` | Maximum horizontal shoulder/hip-center offset relative to torso rise. |
| `minimumTorsoToShoulderRatio` | `0.55` | Minimum upright torso rise relative to shoulder width. |

`minimumVisibility` starts at `0.55`. These values are adjustable prototype tolerances. Relaxing squat limits too far can admit ordinary standing.

## Activation lifecycle

Defaults are in `src/features/pose-trigger/model/timed-trigger.ts`.

| Event or limit | Behavior |
| --- | --- |
| Initial hold | 500 ms of eligible matching observations |
| Sustained pose | Effect continues while pose, framing and observations stay valid |
| Pose release or tracking loss | Artwork fades over 220 ms |
| Rearming | Confident release and at least 2000 ms since activation, followed by a new hold |
| Frame age | Maximum 200 ms |
| Observation gap | Maximum 250 ms |

Cached frames cannot finish a hold. Missing feet, stale data, hidden tabs and effect toggles do not count as confident release. Session replacement resets the controller. Stop and Effects off clear visual output immediately.

## Checking a tuning change

Try both forward-arm choices, neutral standing and near-miss poses. Include partially hidden joints and different camera distances. Keep deterministic fixture results separate from observed camera results when reporting accuracy.
