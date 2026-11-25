import type { Landmark, WorldLandmark } from '@/entities/pose';
import type { PoseFrame } from '@/entities/pose';
import type { OwnedMaskedFrame } from '@/shared/lib/masked-frame';
export interface TrackedMaskedFrame { readonly frame: PoseFrame; readonly image: OwnedMaskedFrame }
export type MaskState = 'waiting' | 'ready' | 'unavailable' | 'slow';
export interface OwnedAlpha { readonly width: number; readonly height: number; readonly alpha: Uint8ClampedArray }

export type TrackingState =
  | { readonly phase: 'idle' | 'loading' }
  | { readonly phase: 'ready'; readonly delegate: 'GPU' | 'CPU' }
  | { readonly phase: 'error'; readonly message: string };

export interface PoseObservation {
  readonly landmarks: readonly Landmark[];
  readonly worldLandmarks?: readonly WorldLandmark[];
  readonly mask?: OwnedAlpha;
}

export interface PoseModel {
  readonly delegate: 'GPU' | 'CPU';
  readonly maskingEnabled?: boolean;
  detect(image: HTMLVideoElement | HTMLCanvasElement, timestampMs: number, copyMask?: boolean, reuseAlpha?: Uint8ClampedArray): PoseObservation;
  setMasking?(enabled: boolean): Promise<void>;
  close(): void;
}
