# Rendering and person masking

[Back to the README](../README.md)

## Artwork

Canvas 2D draws a detailed six-arm snowflake with angular lattice, branches, hollow diamond tips and one central circle. A broad blue glow, rising mist and eight recycled sparks sustain the effect while the pose is held.

The renderer uses cached artwork and glow textures, fixed particle counts and bounded canvas resolution. Reduced motion retains steady floor, glow and outline visuals.

## Size and placement

The layout is derived in `src/entities/pose/lib/aura-layout.ts` and projected in `src/shared/lib/aura-layout/index.ts`.

| Parameter | Current behavior |
| --- | --- |
| Ground center | Midpoint of observed soles |
| Glyph diameter | Seven projected shoulder widths |
| Floor vertical radius | `0.26` times horizontal radius |
| Follow smoothing | Approximately 75 ms |
| `AURA_HEAD_CLEARANCE_MULTIPLIER` | `1`, extending the baseline above the estimated crown by one estimated head-height |
| `AURA_HEIGHT_MULTIPLIER` | `1.5`, scaling the entire floor-to-baseline height with the lower edge fixed |

The crown estimate uses reliable face landmarks, with a bounded shoulder/torso fallback. It is an approximate visual boundary. Logical artwork can extend beyond the image and is clipped at the video edge.

Video, tracked geometry, artwork and mask composition share the same contain/mirror transform. The preview is mirrored once. The floor center stays attached to the observed feet even when the ornament is cropped.

## Layer order

When a fresh matching image/mask pair is available, the compositor draws these layers in order.

1. Complete captured camera image.
2. Rear floor, glow and mist.
3. Blue silhouette halo.
4. Person cutout restored from that same image and mask.
5. Eight foreground sparks.

The complete paired image covers the live video while this mode is active. Camera pixels update at the pair cadence, while the artwork clock advances independently. This pairing prevents an older cutout from being placed over a newer camera frame.

## Mask ownership and bounds

The built-in Pose Landmarker mask is copied into application-owned alpha inside the SDK callback. Native result resources are cleaned up after copying. Each published pair carries session, generation, frame, timestamp and dimension metadata.

| Resource | Bound or policy |
| --- | --- |
| Capture surfaces | Two leased canvases |
| Capture size | Fits within 960 x 540 |
| Capture width alignment | Four pixels, following a reproduced pinned CPU readback issue |
| Mask grid | At most 1024 x 1024 |
| Pair freshness | 200 ms |
| Scratch surfaces | Fixed reusable alpha, cutout and halo buffers |

The whole camera image is resized into the capture surface. Natural-video, capture and mask-grid dimensions remain explicit. Published images stay immutable until their owner releases them. Replacement, Stop, retry and teardown dispose the appropriate resources.

Shared capture and mask limits live in `src/shared/lib/masked-frame/limits.ts`.

## Silhouette halo

The halo uses a mask distance field capped at a 320-pixel side. Its buffers are reused, and the cache rebuilds for each fresh prepared pair. Blue intensity fades with distance outside the silhouette. The restored person covers the halo's interior.

The outline follows the same mapping and effect opacity as the other artwork. A usable paired mask is required for the outline. Overlay mode and artwork Preview use their existing transparent effects.

## Fallback and mode switches

Absent, invalid or stale pairs select live video with transparent overlay effects. Mask-only loss preserves the active pose's animation clock and release lock.

A protective processing budget starts at 100 ms across capture, inference, conversion and publication. Three consecutive overruns suppress depth processing and serialize native mask disable. An explicit retry or new tracking session can request depth again. These are configurable protective limits.

Person masking is always requested for each new tracking session. There is no separate preference control. Effects off clears the artwork without restarting inference. Mask suppression lasts until tracking retry or a new camera session; mask loss alone can recover with a fresh pair. A genuine tracking gap still follows the normal release rules.

## Ending and previewing effects

Release freezes the last layout and fades the artwork within 220 ms. Stop, Effects off, hidden tabs, session changes and unmount clear visuals immediately. Preview is a finite three-second artwork demo. Its complete glyph bloom, aura and possible spark travel fit uniformly inside the actual contained video rectangle with a small margin, recalculated on resize. This uses maximum animation extents, so the fit does not breathe with the intro or moving particles. Live effects retain their full feet-anchored size and natural edge cropping.

## Quality and performance checks

Native tests verify that the pinned CPU path produces usable masks. Controlled tests cover frame pairing, alpha polarity, layer order, mirror/resize, fallback and disposal.

Hair, fingers and fast movement can show approximate edges or delayed paired images. Assess camera responsiveness and outline quality on the target machine. Timing from a native still-image smoke is specific to that setup and does not establish webcam frame rate or end-to-end latency.

## Fullscreen and presentation

The camera card owns native fullscreen, including its video, Canvas, HUD and controls. Fullscreen events update the action label; Escape restores the same page and button focus. Resize observation updates the shared contain/mirror transform without restarting the camera, model or activation clock. Unsupported or rejected requests leave those resources unchanged.

The ten-segment HUD uses actual hold progress. The readiness pips show aggregate matching readiness, not separate measured pose criteria.
