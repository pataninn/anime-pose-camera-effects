import {describe,expect,it,vi} from 'vitest';
import {createDisplayTransform} from '@/shared/lib/display-transform';
import {validMaskedFrame,type OwnedMaskedFrame} from './index';
describe('owned pair validation',()=>{
 it('rejects stale/disposed/source/capture/mask inconsistencies',()=>{
  const transform=createDisplayTransform({sourceWidthPx:1280,sourceHeightPx:720,displayWidthPx:640,displayHeightPx:640,fit:'contain',mirrored:true})!;
  const packet:OwnedMaskedFrame={sessionId:1,generation:1,frameId:1,timestampMs:100,mediaTimeMs:100,sourceWidthPx:1280,sourceHeightPx:720,captureWidthPx:960,captureHeightPx:540,maskWidthPx:2,maskHeightPx:2,alpha:new Uint8ClampedArray([0,255,255,0]),image:document.createElement('canvas'),disposed:false,dispose:vi.fn()};
  expect(validMaskedFrame(packet,transform,200)).toBe(true);
  for(const patch of [{disposed:true},{generation:0},{sourceWidthPx:640},{captureHeightPx:200},{maskWidthPx:2048},{alpha:new Uint8ClampedArray(3)},{timestampMs:201}])expect(validMaskedFrame({...packet,...patch},transform,200)).toBe(false);
  expect(validMaskedFrame(packet,transform,301)).toBe(false);
 });
});
