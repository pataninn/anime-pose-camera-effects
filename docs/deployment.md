# Deploying to Vercel

The app builds into static files. Camera capture, pose inference and effects run in the visitor's browser. No backend, database or API secret is required.

## Project settings

Import this Git repository into Vercel and use these settings:

| Setting | Value |
| --- | --- |
| Root Directory | `.` (repository root) |
| Production Branch | `main` |
| Framework Preset | Vite |
| Node.js Version | `22.x` |
| Install Command | `pnpm install --frozen-lockfile` |
| Build Command | `pnpm build` |
| Output Directory | `dist` |

The local checkout is named `main/`, but that folder is itself the Git repository. Do not enter `main` as the Vercel Root Directory.

Before the first build, add **`ENABLE_EXPERIMENTAL_COREPACK=1`** under the project's Environment Variables for Production and Preview. This is a build setting, not a secret. It lets Vercel use the exact `pnpm@11.8.0` version declared in `package.json`; a custom pnpm install command alone does not select that version. Redeploy after changing this setting.

`vercel.json` records the framework and build commands. `package.json` pins the Node major to 22; local development requires at least 22.12 and has been checked with 22.20.0. No client environment variables are required. Anything named `VITE_*` would be public in the built app.

There are no client routes beyond the root screen, so no catch-all rewrite is needed. Model, WASM and font assets are copied from `public/` into `dist/` and served from the same origin.

## Check before publishing

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm preview
```

Open the preview URL in desktop Chrome. `vite preview` checks the built files locally; Vercel serves the static output after deployment. On Windows PowerShell, use `pnpm.cmd` if script execution restrictions block `pnpm`.

## Check the published HTTPS URL

1. Open the shared URL in a fresh Chrome session and confirm it is accessible to the intended reviewers. Account-level deployment protection may require adjustment in Vercel.
2. Start the camera, allow permission, and confirm the preview appears. Stop it and confirm Chrome releases the camera. Retry after a denied permission if needed.
3. In DevTools Network, confirm the `.task` model and versioned MediaPipe WASM load successfully as binary assets, rather than HTML error pages. Check for console errors and confirm fonts load locally. Normal app traffic should contain asset downloads, with no camera-frame uploads.
4. Keep both feet visible, perform the documented pose and hold for half a second. Confirm the floor, aura and silhouette effect sustain while held, fade on release, and can rearm after a clear release. Overlay fallback is expected when a usable person outline is unavailable or its processing budget is exceeded.
5. Try Preview, Effects, Show tracking and whole-stage Fullscreen. Check Escape/Exit fullscreen, resizing, reduced motion and a narrower window. Stop the camera when finished.

The user accepted the prototype's real-camera behavior qualitatively on the target desktop. That acceptance supplies no FPS or latency statistics and does not replace checking the actual hosted HTTPS URL. Local build checks do not establish that a Vercel deployment has succeeded.

## Official references

- [Vercel static configuration](https://vercel.com/docs/project-configuration/vercel-json)
- [Corepack build setting](https://vercel.com/docs/builds/configure-a-build#corepack)
- [Package manager selection](https://vercel.com/docs/package-managers)
- [Supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
