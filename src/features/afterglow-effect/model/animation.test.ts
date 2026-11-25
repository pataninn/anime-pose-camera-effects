import { describe, expect, it } from 'vitest';
import { AFTERGLOW_RELEASE_MS, AFTERGLOW_PARTICLE_COUNT, SPARK_SEEDS, sampleAfterglow, risingParticle } from './animation';
describe('sustained aura sampling', () => {
  it('keeps visible opacity at 2, 5 and 60 seconds without a fixed expiry', () => {
    for (const time of [2000, 5000, 60000]) expect(sampleAfterglow(time, false)?.opacity).toBeGreaterThan(0.85);
  });
  it('ends only the bounded release fade and rejects malformed time', () => {
    expect(sampleAfterglow(5000, false, 110)?.opacity).toBeGreaterThan(0);
    expect(sampleAfterglow(5000, false, AFTERGLOW_RELEASE_MS)).toBeNull();
    for (const time of [-1, NaN, Infinity]) expect(sampleAfterglow(time, false)).toBeNull();
  });
  it('keeps reduced motion steady after the intro', () => {
    expect(sampleAfterglow(1000, true)).toMatchObject({ opacity: 1, radiusFactor: 1 });
    expect(sampleAfterglow(5000, true)).toMatchObject({ opacity: 1, radiusFactor: 1 });
  });
  it('recycles a fixed particle population with rising activity at late times', () => {
    expect(SPARK_SEEDS).toHaveLength(AFTERGLOW_PARTICLE_COUNT);
    expect(AFTERGLOW_PARTICLE_COUNT).toBe(8);
    for (const time of [2000, 5000, 20000]) {
      const particles = SPARK_SEEDS.map((seed) => risingParticle(seed, time));
      expect(particles.filter((particle) => particle.opacity > 0.3).length).toBeGreaterThanOrEqual(5);
      expect(particles.every((particle) => particle.progress >= 0 && particle.progress < 1)).toBe(true);
    }
    expect(risingParticle(SPARK_SEEDS[0], 2000).progress).not.toBe(risingParticle(SPARK_SEEDS[0], 2100).progress);
  });
});
