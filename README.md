# Blue Silver Afterglow

An anime-inspired camera effect for your browser. Hold the Akaza-inspired pose to summon a glowing snowflake floor, rising blue aura and a soft outline around your silhouette.

[Try the live app](https://anime-pose-camera-effects-two.vercel.app/)

## Quick start

Install **Node.js 22.x (22.12 or newer)** and **pnpm 11.8.0**, then run these commands from `main/`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite in **desktop Chrome**. On Windows PowerShell with script restrictions, use `pnpm.cmd` instead of `pnpm`.

## Try the effect

1. Select **Start camera** and allow camera access.
2. Step back until your shoulders, hips, knees and both feet are visible.
3. Stand with your feet apart and lower into a comfortable half-squat.
4. Bring either arm toward the camera, with your wrist roughly near shoulder height.
5. Put the other arm in the charging position. Keep its elbow below the shoulder, upper arm roughly vertical, and wrist close to the elbow in the camera view.
6. Hold for half a second. The effect stays active while you hold the pose.

Release the pose to let the effect fade. Release clearly before trying again, and allow at least two seconds from the previous activation. The app uses wrist position to recognize the charging arm, so closing your fist is optional.

## Controls

| Control | What it does |
| --- | --- |
| Start / Stop camera | Starts the preview or releases the camera |
| Effects | Turns the visuals on or off while pose feedback continues |
| Show tracking | Displays the tracked body skeleton |
| Preview effect / Stop preview | Plays or stops a three-second artwork demo |
| Fullscreen / Exit fullscreen | Expands the complete camera stage, effects and controls; Escape also exits |

Person masking is requested automatically. If the outline becomes unavailable or slow, the app automatically shows overlay effects. Your system's reduced-motion setting uses a steady glow.

## Camera privacy and support

Camera frames and pose data are processed locally in your browser and stay in temporary memory. The app requests video access only. Model assets are served with the app.

The prototype supports **one person at a time** and targets desktop Chrome. Use `localhost` during development or HTTPS when hosted. The preview is mirrored, and the layout also adapts to smaller windows.

## Troubleshooting

| Problem | Try this |
| --- | --- |
| Camera will not open | Check Chrome's camera permission and close other apps using the camera, then retry |
| Tracking fails to load | Select **Retry tracking** and check that the app's model assets are available |
| The pose does not activate | Keep both feet and both arms visible, face the camera, and check the on-screen guidance |
| Masking looks delayed or its edges are uneven | The app falls back to overlay effects when its processing budget is exceeded; Stop and Start camera retries the outline |

## Developer documentation

- [Architecture and development](docs/architecture.md) covers the stack, project structure, runtime assets and check commands.
- [Pose recognition and tuning](docs/pose-recognition.md) explains the arm rules, thresholds and activation timing.
- [Rendering and person masking](docs/rendering.md) explains effect sizing, frame pairing, resource limits and fallback behavior.
- [Vercel deployment](docs/deployment.md) covers project settings and checks after publishing.
