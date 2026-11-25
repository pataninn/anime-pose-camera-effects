# Blue Silver Afterglow

A browser-only React + TypeScript + Vite camera effect. MediaPipe tracks one person's body locally; holding the reference squat-and-forward-arm pose releases a procedural blue/silver Canvas animation.

## Run

Use Node.js 22.12 or newer and pnpm 11.8.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. On Windows PowerShell with script restrictions, use `pnpm.cmd` in place of `pnpm`.

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

## Codebase

| Location | Responsibility |
| --- | --- |
| `src/app/` | Startup and global CSS tokens/styles |
| `src/pages/camera/` | Camera page and pose instructions |
| `src/widgets/camera-stage/` | Coordinates video, tracking, trigger, overlay and controls |
| `src/features/camera-session/` | Permission, playback readiness, retry and stream cleanup |
| `src/features/pose-tracking/` | SDK loading, inference scheduling and model disposal |
| `src/features/pose-trigger/` | Pure pose matching and hold/cooldown/release state machine |
| `src/features/afterglow-effect/` | Bounded procedural Canvas animation |
| `src/entities/pose/` | Landmark types and body geometry |
| `src/shared/lib/display-transform/` | Source-to-stage crop, mirror and DPR mapping |
| `public/` | Versioned model and matching WASM runtime assets |

The stage coordinates features through their public exports; sibling features do not import each other. Imports use `@/` for `src/`. Tests are colocated Vitest/React Testing Library tests with synthetic fixtures and mocked browser boundaries. Vite produces the static `dist/` build.

Start camera explicitly grants webcam access. The preview is mirrored and contained without cropping. Stop releases the stream. Use localhost or HTTPS in desktop Chrome; permission denial, no/busy device and disconnected-camera states provide retry guidance.

The app has no backend, database, telemetry, or video-upload service. Development dependencies run locally; the production app is static.

## Pose tracking

`src/entities/pose/` defines image/world-coordinate types and pure geometry. `src/shared/lib/display-transform/` maps normalized coordinates into the contained, mirrored preview. `src/features/pose-tracking/` owns model loading, disposal, and a new-frame scheduler targeting 25 pose checks/second; this is a tuning target, not a measured performance guarantee. Hidden tabs suspend inference. Model failure leaves the preview usable and offers Retry tracking. Show tracking enables the optional body skeleton.

The SDK is pinned to `@mediapipe/tasks-vision@0.10.32`. Its matching SIMD and fallback WASM files are served from `public/mediapipe/0.10.32/wasm/`. The official Lite model is pinned to [float16 version 1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) in `public/models/`. GPU initialization falls back to CPU when needed. Segmentation/masking is disabled in this prototype. SDK/runtime/model assets download from this app's own origin; webcam frames and landmarks are not uploaded or stored. Runtime redistribution includes its Apache 2.0 license under `public/mediapipe/LICENSE.txt`.

Model output is estimated geometry, not a calibrated measurement. Desktop Chrome is the prototype target; the layout adapts to narrow screens but mobile-camera compatibility is not promised. Native model execution and UI wiring were checked using controlled browser streams. A physical person performing the pose has not been validated here, so tune matching tolerances on your camera before relying on recognition accuracy.

## Pose recognition and timing

`src/features/pose-trigger/` owns pure pose matching and a separate timed state machine. Lower into a comfortable half-squat with feet apart, keep the torso upright, and bring either arm toward the camera. A relaxed, bent arm counts when its shoulder, elbow and wrist stay close together in the image, with the wrist broadly near its own shoulder height. The other arm is unrestricted. Matching uses aspect-correct 2D source pixels and body-relative distances; it does not require a straight elbow, collinearity, reliable depth, palm orientation or finger shape. The relevant 2D joints must still be visible and finite, with a nonzero shoulder/body scale.

### Tuning the pose

Adjust `DEFAULT_POSE_MATCH_CONFIG` in `src/features/pose-trigger/model/match-config.ts`:

- `maximumArmClusterToShoulderRatio` (1.0): largest pairwise shoulder/elbow/wrist pixel distance divided by shoulder width. Raise it for a looser arm cluster; the default allows up to one shoulder width of separation.
- `maximumWristHeightToShoulderRatio` (0.6): absolute vertical wrist-to-own-shoulder pixel gap divided by shoulder width. This broad near-shoulder band rejects hanging/obvious overhead hands without checking elbow height or arm straightness. Raise it to allow more wrist-height variation.
- `maximumThighSlope` (0.8): absolute vertical hip-to-knee distance divided by 2D thigh length. This is not a knee angle; raise it to allow a shallower squat.
- `maximumKneeDropToTorsoRatio` (0.65): how far each knee may sit below its hip, relative to shoulder-to-hip height. Raise it to relax depth further; this guard keeps wide standing from passing on diagonal thigh slope alone.

These are adjustable half-squat starting values, not calibrated recognition accuracy. Raising squat limits too far can also admit ordinary standing. No sliders, ankle requirement or additional hand/depth model are involved.

Hold the valid pose for 500 ms. A new fresh observation is required to finish the hold; a frozen/cached frame cannot trigger it. After activation, a 2000 ms cooldown and a confident pose release are both required before rearming. Tracking loss, excessive observation gaps and hidden tabs interrupt pending holds. Session changes reset the controller. React receives throttled progress and meaningful state messages; landmark buffers stay outside React state.

## Effects

The 1400 ms front-only animation uses rings, a compass motif and a fixed spark population. It is original procedural artwork; no Akaza footage or character replacement is used. The effect snapshots the detected pose's anchor and uses the same mirrored/contained source transform as tracking. No segmentation/masking is included.

Effects can be disabled without stopping recognition. Preview effect plays only the artwork and never reports pose-detection success. The browser's reduced-motion preference switches to a calm glow/compass fade. Stop, hidden tabs, changed sessions and unmount clear drawing work and release owned resources.

The core data flow is: webcam -> MediaPipe landmarks -> pure matcher -> timed trigger -> Canvas renderer. Webcam frames and landmarks remain transient on-device. There is no recording, backend, database, analytics or paid inference API.
