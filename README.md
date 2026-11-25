# Blue Silver Afterglow

A browser-only React and TypeScript camera prototype, built with Vite. Pose tracking and the Canvas effect are added in subsequent task commits.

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
