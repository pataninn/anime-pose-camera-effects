import { describe, expect, it } from 'vitest';
import {
  AFTERGLOW_DURATION_MS,
  AFTERGLOW_PARTICLE_COUNT,
  SPARK_SEEDS,
  sampleAfterglow,
} from './animation';

describe('afterglow lifetime', () => {
  it('expires at elapsed duration rather than after a fixed number of rendered frames', () => {
    for (const elapsed of [0, 16, 180, 370, 699, 1100, 1399]) {
      expect(sampleAfterglow(elapsed, false)).not.toBeNull();
    }
    expect(sampleAfterglow(AFTERGLOW_DURATION_MS, false)).toBeNull();
    expect(sampleAfterglow(4000, false)).toBeNull();
  });

  it('rejects invalid and negative elapsed times', () => {
    for (const elapsed of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(sampleAfterglow(elapsed, false)).toBeNull();
    }
  });

  it('uses a quiet fade at fixed radius under reduced motion', () => {
    const early = sampleAfterglow(200, true);
    const late = sampleAfterglow(1000, true);
    expect(early?.radiusFactor).toBe(late?.radiusFactor);
    expect(early!.opacity).toBeGreaterThan(late!.opacity);
    expect(sampleAfterglow(200, false)!.radiusFactor).toBeLessThan(sampleAfterglow(1000, false)!.radiusFactor);
  });

  it('bounds its fixed particle population and every spark ends inside the burst lifetime', () => {
    expect(SPARK_SEEDS).toHaveLength(AFTERGLOW_PARTICLE_COUNT);
    expect(AFTERGLOW_PARTICLE_COUNT).toBeLessThanOrEqual(80);
    for (const spark of SPARK_SEEDS) {
      expect(spark.delayMs).toBeGreaterThanOrEqual(0);
      expect(spark.delayMs + spark.lifeMs).toBeLessThan(AFTERGLOW_DURATION_MS);
      expect(spark.travel).toBeGreaterThan(0);
      expect(spark.travel).toBeLessThanOrEqual(1.3);
    }
  });
});
