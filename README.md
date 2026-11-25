# Blue Silver Afterglow

A browser-only React and TypeScript camera prototype, built with Vite. MediaPipe tracks one person's body locally; a squat-and-forward-arm matcher produces a timed activation. The Canvas effect is added in the next task commit.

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

`src/app/` owns startup and shared styles. `src/pages/camera/` composes the experience and pose instructions; `src/widgets/camera-stage/` owns the stage and controls. `src/features/camera-session/` owns video-only permission, playback readiness, errors and cleanup; it releases streams even when a request finishes after Stop. Source imports use the `@/` alias. Tests run in Vitest with React Testing Library and jsdom. The production build is generated in `dist/`.

Start camera explicitly grants webcam access. The preview is mirrored and contained without cropping. Stop releases the stream. Use localhost or HTTPS in desktop Chrome; permission denial, no/busy device and disconnected-camera states provide retry guidance.

The app has no backend, database, telemetry, or video-upload service. Development dependencies run locally; the production app is static.

## Pose tracking

`src/entities/pose/` defines image/world-coordinate types and pure geometry. `src/shared/lib/display-transform/` maps normalized coordinates into the contained, mirrored preview. `src/features/pose-tracking/` owns model loading, disposal, and a new-frame scheduler targeting 25 pose checks/second; this is a tuning target, not a measured performance guarantee. Hidden tabs suspend inference. Model failure leaves the preview usable and offers Retry tracking. Show tracking enables the optional body skeleton.

The SDK is pinned to `@mediapipe/tasks-vision@0.10.32`. Its matching SIMD and fallback WASM files are served from `public/mediapipe/0.10.32/wasm/`. The official Lite model is pinned to [float16 version 1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) in `public/models/`. GPU initialization falls back to CPU when needed. Segmentation/masking is disabled in this prototype. SDK/runtime/model assets download from this app's own origin; webcam frames and landmarks are not uploaded or stored. Runtime redistribution includes its Apache 2.0 license under `public/mediapipe/LICENSE.txt`.

Model output is estimated geometry, not a calibrated measurement. Passing synthetic/browser tests does not establish recognition accuracy on a real person's webcam.

## Pose recognition and timing

`src/features/pose-trigger/` owns pure reference-based matching and a separate timed state machine. Lower into a wide squat with thighs roughly horizontal, keep the torso upright, and extend either arm toward the camera near shoulder height. The other arm is unrestricted. This checks estimated arm position, not palm orientation or finger shape. Estimated world/depth geometry helps distinguish a forward reach from a sideways arm; tolerances are tunable heuristics.

Hold the valid pose for 500 ms. A new fresh observation is required to finish the hold; a frozen/cached frame cannot trigger it. After activation, a 2000 ms cooldown and a confident pose release are both required before rearming. Tracking loss, excessive observation gaps and hidden tabs interrupt pending holds. Session changes reset the controller. React receives throttled progress and meaningful state messages; landmark buffers stay outside React state.
