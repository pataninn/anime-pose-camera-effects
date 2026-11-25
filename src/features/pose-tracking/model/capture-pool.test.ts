import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCapturePool } from './capture-pool';
afterEach(() => vi.restoreAllMocks());
describe('bounded immutable capture leases', () => {
  it('never overwrites the published surface and reuses only released leases', () => {
    const draw = vi.fn(); vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage:draw,clearRect:vi.fn()} as unknown as CanvasRenderingContext2D);
    const video=document.createElement('video');Object.defineProperties(video,{videoWidth:{value:1000},videoHeight:{value:667}});
    const pool=createCapturePool(document);const first=pool.acquire(video)!;const second=pool.acquire(video)!;
    expect(first.image).not.toBe(second.image);expect([first.image.width,first.image.height]).toEqual([808,540]);expect(pool.acquire(video)).toBeNull();expect(draw).toHaveBeenCalledTimes(2);
    first.dispose();first.dispose();const third=pool.acquire(video)!;expect(third.image).toBe(first.image);
    const alpha=new Uint8ClampedArray([255]);third.retainAlpha(alpha);third.dispose();expect(alpha[0]).toBe(0);
    second.dispose();pool.dispose();pool.dispose();expect(first.image.width).toBe(0);expect(pool.acquire(video)).toBeNull();
  });
});
