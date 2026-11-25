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

`src/app/` owns startup and shared styles. `src/pages/camera/` composes the experience and pose instructions; `src/widgets/camera-stage/` owns the stage and controls. Source imports use the `@/` alias. Tests run in Vitest with React Testing Library and jsdom. The production build is generated in `dist/`.

The app has no backend, database, telemetry, or video-upload service. Development dependencies run locally; the production app is static.
