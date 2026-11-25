import type { Landmark, WorldLandmark } from '@/entities/pose';

export type TrackingState =
  | { readonly phase: 'idle' | 'loading' }
  | { readonly phase: 'ready'; readonly delegate: 'GPU' | 'CPU' }
  | { readonly phase: 'error'; readonly message: string };

export interface PoseObservation {
  readonly landmarks: readonly Landmark[];
  readonly worldLandmarks?: readonly WorldLandmark[];
}

export interface PoseModel {
  readonly delegate: 'GPU' | 'CPU';
  detect(video: HTMLVideoElement, timestampMs: number): PoseObservation;
  close(): void;
}
