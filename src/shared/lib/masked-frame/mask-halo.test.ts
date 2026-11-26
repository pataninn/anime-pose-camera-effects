import { describe, expect, it } from 'vitest';
import { createMaskHalo, MAX_HALO_SIDE_PX } from './mask-halo';
describe('observed silhouette outline and outward fade', () => {
  it('colors only outside the actual mask and fades toward zero away from its edge', () => {
    const alpha=new Uint8ClampedArray(320*180);for(let y=30;y<150;y++)for(let x=130;x<190;x++)alpha[y*320+x]=255;
    const halo=createMaskHalo();const output=halo.generate(alpha,320,180)!;const opacity=(x:number,y:number)=>output.rgba[(y*320+x)*4+3];
    expect(opacity(150,90)).toBe(0);expect(opacity(129,90)).toBeGreaterThan(opacity(127,90));expect(opacity(127,90)).toBeGreaterThan(opacity(124,90));expect(opacity(110,90)).toBe(0);
    expect(output.rgba.slice((90*320+129)*4,(90*320+129)*4+3)).toEqual(new Uint8ClampedArray([63,184,255]));
    const reused=halo.generate(alpha,320,180)!;expect(reused.rgba).toBe(output.rgba);halo.clear();expect(halo.generate(alpha,320,180)!.rgba).not.toBe(output.rgba);
  });
  it('bounds work surfaces and does not invent an outline when no foreground is observed', () => {
    const halo=createMaskHalo();const empty=halo.generate(new Uint8ClampedArray(1024*1024),1024,1024)!;
    expect(empty.width).toBe(MAX_HALO_SIDE_PX);expect(empty.height).toBe(MAX_HALO_SIDE_PX);expect(empty.rgba.every((v,i)=>i%4!==3||v===0)).toBe(true);
    expect(halo.generate(new Uint8ClampedArray(1),2,2)).toBeNull();
  });
});
