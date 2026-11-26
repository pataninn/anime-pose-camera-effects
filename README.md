# Blue Silver Afterglow

A browser-only React + TypeScript + Vite camera effect. MediaPipe tracks one person's body locally; holding the reference squat-and-forward-arm pose sustains a procedural blue/silver Canvas aura and a glyph beneath the observed feet.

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
| `src/shared/lib/aura-layout/` | Normalized effect layout and shared display projection |
| `public/` | Versioned model and matching WASM runtime assets |

The stage coordinates features through their public exports; sibling features do not import each other. Imports use `@/` for `src/`. Tests are colocated Vitest/React Testing Library tests with synthetic fixtures and mocked browser boundaries. Vite produces the static `dist/` build.

Start camera explicitly grants webcam access. The preview is mirrored and contained without cropping. Stop releases the stream. Use localhost or HTTPS in desktop Chrome; permission denial, no/busy device and disconnected-camera states provide retry guidance.

The app has no backend, database, telemetry, or video-upload service. Development dependencies run locally; the production app is static.

## Pose tracking

`src/entities/pose/` defines image/world-coordinate types and pure geometry. `src/shared/lib/display-transform/` maps normalized coordinates into the contained, mirrored preview. `src/features/pose-tracking/` owns model loading, disposal, and a new-frame scheduler targeting 25 pose checks/second; this is a tuning target, not a measured performance guarantee. Hidden tabs suspend inference. Model failure leaves the preview usable and offers Retry tracking. Show tracking enables the optional body skeleton.

The SDK is pinned to `@mediapipe/tasks-vision@0.10.32`. Its matching SIMD and fallback WASM files are served from `public/mediapipe/0.10.32/wasm/`. The official Lite model is pinned to [float16 version 1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) in `public/models/`. The paired person-mask path uses the built-in mask with the CPU delegate, which produced nontrivial masks in the pinned Chrome smoke; pose-only loading retains GPU-to-CPU fallback. No additional model is downloaded. SDK/runtime/model assets download from this app's own origin; webcam frames and landmarks are not uploaded or stored. Runtime redistribution includes its Apache 2.0 license under `public/mediapipe/LICENSE.txt`.

Model output is estimated geometry, not a calibrated measurement. Desktop Chrome is the prototype target; the layout adapts to narrow screens but mobile-camera compatibility is not promised. Native model execution and UI wiring were checked using controlled browser streams. A physical person performing the pose has not been validated here, so tune matching tolerances on your camera before relying on recognition accuracy.

## Pose recognition and timing

`src/features/pose-trigger/` owns pure pose matching and a separate timed state machine. Lower into a comfortable half-squat with feet apart, keep the torso upright, and bring either arm toward the camera. A relaxed, bent arm counts when its shoulder, elbow and wrist stay close together in the image, with the wrist broadly near its own shoulder height. The opposite arm must charge: elbow below its shoulder with the upper arm roughly vertical in the image, and wrist close to or overlapping its elbow in 2D. This is a wrist-position proxy, not closed-fist recognition. Matching uses aspect-correct 2D source pixels and body-relative distances; it does not require a straight elbow, collinearity, reliable depth, palm orientation or finger shape. The relevant 2D joints must still be visible and finite, with a nonzero shoulder/body scale.

### Tuning the pose

Adjust `DEFAULT_POSE_MATCH_CONFIG` in `src/features/pose-trigger/model/match-config.ts`:

- `maximumArmClusterToShoulderRatio` (1.0): largest pairwise shoulder/elbow/wrist pixel distance divided by shoulder width. Raise it for a looser arm cluster; the default allows up to one shoulder width of separation.
- `maximumWristHeightToShoulderRatio` (0.6): absolute vertical wrist-to-own-shoulder pixel gap divided by shoulder width. This broad near-shoulder band rejects hanging/obvious overhead hands without checking elbow height or arm straightness. Raise it to allow more wrist-height variation.
- `minimumChargingElbowDropToShoulderRatio` (0.2): downward shoulder-to-elbow gap divided by shoulder width for the opposite arm. Lower it to allow a smaller visible drop; a nonzero downward upper arm is still required.
- `maximumChargingUpperArmLean` (0.65): horizontal shoulder-to-elbow gap divided by its downward gap. Raise it for a looser roughly vertical upper arm.
- `maximumChargingWristToElbowRatio` (0.35): 2D wrist-to-elbow distance divided by shoulder width. Raise it for looser charging proximity; exact overlap counts. Both required arms need usable confidence/finite x-y joints.
- `maximumThighSlope` (0.8): absolute vertical hip-to-knee distance divided by 2D thigh length. This is not a knee angle; raise it to allow a shallower squat.
- `maximumKneeDropToTorsoRatio` (0.65): how far each knee may sit below its hip, relative to shoulder-to-hip height. Raise it to relax depth further; this guard keeps wide standing from passing on diagonal thigh slope alone.

These are adjustable half-squat starting values, not calibrated recognition accuracy. Raising squat limits too far can also admit ordinary standing. The matcher has no ankle requirement or additional hand/depth model; the grounded artwork has a separate visible-feet framing gate described below.

Hold the valid pose with both feet visible for 500 ms. A new fresh observation is required to finish the hold; a frozen/cached frame cannot trigger it. The aura stays active while the pose and framing remain valid. Rearming requires a confident pose release and 2000 ms since activation, followed by a new 500 ms hold. A long held aura has already elapsed that cooldown. Missing feet, stale data, effect toggling and hidden tabs do not count as release or allow the same held stance to replay. Session changes reset the controller. React receives throttled progress and meaningful state messages; landmark buffers stay outside React state.

## Effects

The transparent front overlay adapts the supplied glyph-and-rising-mist visual reference into procedural Canvas: a detailed six-arm snowflake with thick pale line cores, angular connecting lattice, twig nodes, hollow diamond tips and one small central circle beneath the feet. Its full width is seven observed shoulder widths before natural clipping (0.7 of the enlarged floor size). Soft blue glow and staggered rising mist cover the full enlarged floor footprint, with its floor-to-top height multiplied by 1.5 above a baseline of one estimated head-height over the crown, with eight recycled sparks; perimeter rings and curved side contours are omitted. No Akaza footage, character replacement, exported reference runtime or opaque background is included. During live activation, a fresh built-in person mask places the glyph/glow/mist behind the person while the same eight sparks remain in front. Missing, invalid or stale pairs fall back to the transparent overlay without creating another activation. Preview remains front-only.

`src/entities/pose/lib/aura-layout.ts` derives each sole from a reliable in-bounds ankle plus a same-side heel or foot-index point, using visibility/presence 0.55 as an initial tolerance. Both feet, knees, shoulders and hips must provide finite, anatomically plausible 2D geometry; missing feet show a step-back hint. There is no guessed floor or shoulder-offset fallback. The crown is a visual estimate above at least two reliable nose/eye/ear points; absent, low-confidence or implausible face data uses a bounded shoulder/torso estimate without changing pose eligibility. The aura and sparks fade toward an expanded upper cap and are clipped above it, including during head movement. The baseline cap is one estimated head-height above the crown; `AURA_HEIGHT_MULTIPLIER` (1.5) multiplies the entire floor-to-baseline height while keeping the lower floor edge fixed. Logical height remains expanded even above the image, where the existing video clip crops it. Head height uses crown-to-shoulder spacing bounded by shoulder-relative limits; tune `AURA_HEAD_CLEARANCE_MULTIPLIER` in `src/shared/lib/aura-layout/index.ts` (currently 1). The cap clips naturally at the video edge; there is no direct crown landmark or calibrated head-height claim. The circle center follows the observed soles through the same mirrored/contained transform as tracking, with bounded 75 ms smoothing. Decorative edges may clip naturally without moving the center or preventing activation. This is a stylized 2D projection, not a calibrated floor measurement.

Live layouts expire after 200 ms without fresh data; observation gaps above 250 ms end sustain. Pose release or tracking loss freezes the last valid layout and fades it within 220 ms without replenishing particles. Stop, hidden tabs, Effects off, changed sessions and unmount clear immediately. Effects can be disabled without stopping recognition. Preview effect is a separate three-second artwork demo and never reports pose-detection success. Reduced motion uses a steady ring and upper glow without moving particles or wisps; changing that preference clears the previous activation and preserves its release lock.

The core data flow is: webcam -> MediaPipe landmarks plus optional owned image/alpha pair -> pure matcher -> timed trigger -> Canvas renderer. Webcam frames and landmarks remain transient on-device. There is no recording, backend, database, analytics or paid inference API.


## Paired person composition

The tracker captures the entire frame into one of two leased canvases, fitted within 960 x 540. Capture width aligns down to four pixels after a pinned CPU readback failure at an unaligned width in native testing; the full image is resized, never cropped. Natural-video, captured-image and mask-grid dimensions remain explicit. Alpha is copied inside the SDK callback into a leased app-owned array before result cleanup. Published images stay immutable until disposed on replacement, loss, retry or teardown. Captures and masks stay in bounded transient memory.

The compositor paints captured camera image, rear artwork, a person cutout from that exact same image/alpha, then front sparks. It shares contain/mirror mapping and uses the packet's matching pose layout. It never places an old cutout over newer live-video pixels. This paired path can update more slowly than ordinary camera preview; the aura clock still advances independently. Hair, fingers and fast motion can expose approximate mask edges.

An initial protective budget of 100 ms for combined capture/inference/conversion/publication falls back after three consecutive overruns, disables native mask output at a serialized boundary, and keeps pose tracking running. Retry/new tracking session can request depth again. These are tuning bounds, not performance guarantees. Absent/invalid/stale masks use live video plus overlay; mask loss does not count as pose release. Native CPU capability and ownership were checked with an official test image, not the user's physical-camera pose. Person masking is checked by default. Uncheck it for simpler overlay effects; its preference stays independent of Effects and camera controls. Quiet text distinguishes preparing, behind-person, automatic fallback and deliberately simpler modes; primary camera/model/feet guidance takes priority. Switching this preference keeps the current aura clock and release lock. Preview is always a finite artwork demo without a detected person outline. Final physical-user acceptance remains separate.

Normal mask-off switches skip capture and alpha readback immediately. Native mask output may remain enabled on the existing model to avoid a configuration gap; its inference/output cost is therefore still present. On the measured Windows/Ryzen/Chrome test-image path, skipped-copy inference remained roughly 37�46 ms in one run; this is not a webcam FPS guarantee. A first enable from pose-only or an explicit retry after budget fallback serializes mask/CPU configuration on the same task, invalidates old-generation packets and waits for a fresh pair. If reconfiguration genuinely interrupts observations, the existing tracking-loss release policy still applies. Stopping during pending configuration defers native task disposal until the SDK operation settles, then closes it once.

The active masked effect also outlines the observed person in blue, with a soft outward fade. A bounded 320-pixel-side mask distance field is cached for each fresh image/alpha pair; its buffers are reused and no full-frame blur runs each animation frame. It shares the same source/mirror/resize mapping and fades/clears with the aura. Reduced motion keeps the outline steady. Missing masks and deliberate overlay mode draw no invented outline; camera-less Preview remains artwork only.
