export const AFTERGLOW_PREVIEW_DURATION_MS = 3000;
export const AFTERGLOW_RELEASE_MS = 220;
export const MAX_EFFECT_FRAME_GAP_MS = 400;
export const AFTERGLOW_PARTICLE_COUNT = 64;
export interface AfterglowFrame {
  readonly elapsedMs: number;
  readonly opacity: number;
  readonly radiusFactor: number;
  readonly reducedMotion: boolean;
}
export function sampleAfterglow(elapsedMs: number, reducedMotion: boolean, releasedForMs: number | null = null): AfterglowFrame | null {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  if (releasedForMs !== null && (!Number.isFinite(releasedForMs) || releasedForMs < 0 || releasedForMs >= AFTERGLOW_RELEASE_MS)) return null;
  const intro = Math.min(1, elapsedMs / 200);
  const fade = releasedForMs === null ? 1 : 1 - releasedForMs / AFTERGLOW_RELEASE_MS;
  const radiance = reducedMotion ? 1 : 0.95 + Math.sin(elapsedMs / 900) * 0.05;
  return { elapsedMs, opacity: intro * fade * radiance, radiusFactor: 0.94 + intro * 0.06, reducedMotion };
}
export interface SparkSeed {
  readonly phase: number;
  readonly lifeMs: number;
  readonly column: number;
  readonly drift: number;
  readonly silver: boolean;
}
export const SPARK_SEEDS: readonly SparkSeed[] = Array.from({ length: AFTERGLOW_PARTICLE_COUNT }, (_, index) => ({
  phase: ((index * 37) % 101) / 101,
  lifeMs: 1300 + ((index * 113) % 1100),
  column: ((index * 31) % 97) / 48 - 1,
  drift: ((index * 13) % 19) / 19 - 0.5,
  silver: index % 4 === 0,
}));
export function risingParticle(seed: SparkSeed, elapsedMs: number) {
  const progress = ((elapsedMs / seed.lifeMs + seed.phase) % 1 + 1) % 1;
  return { progress, opacity: Math.sin(progress * Math.PI), horizontal: seed.column + seed.drift * progress };
}
