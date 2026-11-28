# Architecture and development

[Back to the README](../README.md)

## Stack

| Responsibility | Technology |
| --- | --- |
| Interface | React, strict TypeScript and plain CSS |
| Build | Vite and pnpm |
| Camera | Browser MediaStream API and HTML video |
| Tracking | MediaPipe Pose Landmarker Lite |
| Recognition | Pure TypeScript geometry and a timed state machine |
| Effects | Canvas 2D |
| Tests | Vitest and React Testing Library |

The production output is a static site in `dist/`. Camera capture, inference, recognition and drawing run in the browser. Camera frames and pose data remain transient on the device.

## Data flow

```text
Camera -> Pose Landmarker -> 2D landmarks -> matcher -> timed trigger
                       \-> owned image + alpha pair -> compositor
Timed trigger + tracked layout -> Canvas effect -> compositor
```

The camera-stage widget coordinates features through their public exports. Frame data and browser resources live in refs or imperative controllers. React state holds controls and low-frequency feedback.

## Project structure

| Path | Responsibility |
| --- | --- |
| `src/app/` | Startup and global styles |
| `src/pages/camera/` | Camera page and pose guide |
| `src/widgets/camera-stage/` | Connects camera, tracking, trigger and renderer |
| `src/features/camera-session/` | Permissions, readiness, retries and stream cleanup |
| `src/features/pose-tracking/` | Model loading, scheduling, capture ownership and disposal |
| `src/features/pose-trigger/` | Pose matching and activation state machine |
| `src/features/afterglow-effect/` | Procedural artwork and animation lifecycle |
| `src/entities/pose/` | Pose types and pure body geometry |
| `src/shared/lib/` | Display mapping, aura projection and mask composition |
| `public/` | Pinned model, runtime and license assets |

Imports flow from app to pages, widgets, features, entities and shared code. Sibling features communicate through the widget. The `@/` alias resolves to `src/`.

## Model and runtime assets

The installed SDK is pinned to `@mediapipe/tasks-vision@0.10.32`.

| Asset | Local path |
| --- | --- |
| Matching SIMD and fallback WASM | `public/mediapipe/0.10.32/wasm/` |
| Lite model, float16 version 1 | `public/models/pose_landmarker_lite-float16-v1.task` |
| Runtime license | `public/mediapipe/LICENSE.txt` |

Asset URLs respect Vite's `BASE_URL`. The model comes from the official MediaPipe distribution. [Model source](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task)

The masked path uses the CPU delegate, verified with the pinned runtime on the available Chrome test setup. Pose-only initialization supports GPU with CPU fallback.

## Scheduling and cleanup

Tracking processes new decoded frames with monotonic timestamps and targets 25 checks per second. Actual cadence depends on inference and rendering cost. SDK output is copied into image x/y and confidence values.

Hidden tabs suspend inference. Stop, session replacement and unmount release streams, callbacks, model instances and owned image/mask buffers. Late asynchronous completions are rejected or disposed. Tracking errors leave the camera preview available for recovery.

## Development commands

Run commands from `main/`.

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the local development server |
| `pnpm typecheck` | Check strict TypeScript types |
| `pnpm test` | Run the test suite |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm build` | Type-check and build `dist/` |
| `pnpm preview` | Serve the production build locally |

## Verification scope

Tests are colocated with their modules. Deterministic pose fixtures cover geometry and timing, while mocked browser boundaries cover resource ownership and controls. Controlled Chrome flows and native model tests provide runtime evidence.

Fixture success does not establish recognition accuracy on a person. Physical-camera trials should record framing, lighting, missed activations, false triggers and perceived masking quality on the target machine.

## UI font assets

The command-deck interface self-hosts Big Shoulders Display (700/900) and Chakra Petch (400/500/600/700) in `public/fonts/`. Both are distributed under SIL Open Font License 1.1; their unchanged license notices are alongside the TTFs. No font service is contacted at runtime.

Sources: [Google Fonts family CSS](https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;900&family=Chakra+Petch:wght@400;500;600;700&display=swap), [Big Shoulders license](https://github.com/xotypeco/big_shoulders/blob/master/OFL.txt), [Chakra Petch license](https://github.com/google/fonts/blob/main/ofl/chakrapetch/OFL.txt). Retrieved 2026-11-27. Fonts are not modified.
