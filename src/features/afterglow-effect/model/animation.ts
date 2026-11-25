export const AFTERGLOW_DURATION_MS = 1400;
export const MAX_EFFECT_FRAME_GAP_MS = 400;
export const AFTERGLOW_PARTICLE_COUNT = 64;

export interface AfterglowFrame {
  readonly elapsedMs: number;
  readonly progress: number;
  readonly opacity: number;
  readonly radiusFactor: number;
  readonly reducedMotion: boolean;
}

/** The burst has a time-based lifetime, independent of display frame rate. */
export function sampleAfterglow(elapsedMs: number, reducedMotion: boolean): AfterglowFrame | null {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs >= AFTERGLOW_DURATION_MS) return null;
  const progress = elapsedMs / AFTERGLOW_DURATION_MS;
  const fadeIn = Math.min(1, elapsedMs / 140);
  const opacity = fadeIn * Math.pow(1 - progress, reducedMotion ? 1 : 1.35);
  const radiusFactor = reducedMotion ? 0.62 : 0.24 + 0.76 * (1 - Math.pow(1 - progress, 3));
  return { elapsedMs, progress, opacity, radiusFactor, reducedMotion };
}

export interface SparkSeed {
  readonly angle: number;
  readonly delayMs: number;
  readonly lifeMs: number;
  readonly travel: number;
  readonly silver: boolean;
}

// Fixed seeds keep memory and replay behavior bounded without per-frame randomness.
export const SPARK_SEEDS: readonly SparkSeed[] = Array.from({ length: AFTERGLOW_PARTICLE_COUNT }, (_, index) => ({
  angle: index * 2.399963229728653,
  delayMs: (index % 6) * 24,
  lifeMs: 540 + ((index * 37) % 380),
  travel: 0.55 + ((index * 17) % 29) / 38,
  silver: index % 3 === 0,
}));
