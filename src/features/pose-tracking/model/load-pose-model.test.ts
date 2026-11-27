import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPoseModel } from './load-pose-model';

const sdk = vi.hoisted(() => ({ resolve: vi.fn(), create: vi.fn() }));
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: sdk.resolve },
  PoseLandmarker: { createFromOptions: sdk.create },
}));

beforeEach(() => { sdk.resolve.mockResolvedValue({}); });

describe('pinned pose loader', () => {
  it('closes once after a pending mask configuration settles without reviving the owner', async () => {
    let finish!:()=>void;const native={close:vi.fn(),setOptions:vi.fn(()=>new Promise<void>(resolve=>{finish=resolve;}))};sdk.create.mockResolvedValue(native);
    const model=await loadPoseModel(new AbortController().signal);const operation=model.setMasking!(true);model.close();model.close();expect(native.close).not.toHaveBeenCalled();finish();await operation;expect(native.close).toHaveBeenCalledOnce();expect(model.maskingEnabled).toBe(false);
    await expect(model.setMasking!(true)).rejects.toMatchObject({name:'AbortError'});
  });
  it('copies masks before callback storage is reclaimed, cleans once, and preserves pose on conversion failure', async () => {
    const values = new Float32Array([0, .5, 1, 1]); const close = vi.fn(() => values.fill(0));
    const mask = { width: 2, height: 2, getAsFloat32Array: vi.fn(() => values) };
    const native = { close: vi.fn(), setOptions: vi.fn(), detectForVideo: vi.fn((_image, _time, callback) => callback({ landmarks: [[{ x:.5,y:.5,z:0,visibility:1 }]], worldLandmarks: [], segmentationMasks: [mask], close })) };
    sdk.create.mockResolvedValue(native);
    const model = await loadPoseModel(new AbortController().signal, true);
    expect(sdk.create).toHaveBeenLastCalledWith({}, expect.objectContaining({ outputSegmentationMasks:true, baseOptions:expect.objectContaining({delegate:'CPU'}) }));
    const result = model.detect(document.createElement('canvas'), 100, true);
    expect([...result.mask!.alpha]).toEqual([0,128,255,255]); expect(values[2]).toBe(0); expect(close).toHaveBeenCalledOnce();
    mask.getAsFloat32Array.mockImplementation(() => { throw Error('Readback failed'); });
    const failed = model.detect(document.createElement('canvas'), 200, true);
    expect(failed.landmarks).toHaveLength(1); expect(failed.mask).toBeUndefined(); expect(close).toHaveBeenCalledTimes(2);
    model.close();
  });
  it('rejects absent foreground and malformed mask grids without failing usable pose output', async () => {
    const mask = { width:2,height:2,getAsFloat32Array:vi.fn(() => new Float32Array([0,0,0,0])) };
    const close = vi.fn();
    sdk.create.mockResolvedValue({close:vi.fn(),detectForVideo:(_image: unknown,_time: number,callback: (result: unknown)=>void)=>callback({landmarks:[],worldLandmarks:[],segmentationMasks:[mask],close})});
    const model = await loadPoseModel(new AbortController().signal,true);
    expect(model.detect(document.createElement('canvas'),0,true).mask).toBeUndefined();
    mask.getAsFloat32Array.mockReturnValue(new Float32Array([NaN,1,1,1])); expect(model.detect(document.createElement('canvas'),1,true).mask).toBeUndefined();
    mask.width=2048; expect(model.detect(document.createElement('canvas'),2,true).mask).toBeUndefined();
    expect(close).toHaveBeenCalledTimes(3); model.close();
  });
  it('falls back from GPU to CPU with segmentation disabled and copies callback data', async () => {
    const points = [{ x: 0.2, y: 0.4, get z() { throw new Error('Unused depth was accessed'); }, visibility: 0.9 }];
    const native = { close: vi.fn(), detectForVideo: vi.fn((_video, _time, callback) => callback({ landmarks: [points], get worldLandmarks() { throw new Error('Unused world geometry was accessed'); } })) };
    sdk.create.mockRejectedValueOnce(new Error('No GPU')).mockResolvedValueOnce(native);
    const model = await loadPoseModel(new AbortController().signal);
    expect(model.delegate).toBe('CPU');
    expect(sdk.resolve).toHaveBeenCalledWith('/mediapipe/0.10.32/wasm');
    expect(sdk.create).toHaveBeenLastCalledWith({}, expect.objectContaining({ runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: false, baseOptions: { modelAssetPath: '/models/pose_landmarker_lite-float16-v1.task', delegate: 'CPU' } }));
    const result = model.detect(document.createElement('video'), 100);
    points[0].x = 0.9;
    expect(result.landmarks[0].x).toBe(0.2);
    model.close(); model.close();
    expect(native.close).toHaveBeenCalledOnce();
  });

  it('closes a native model resolving after an aborted initialization', async () => {
    const abort = new AbortController();
    const native = { close: vi.fn() };
    sdk.create.mockImplementation(async () => { abort.abort(); return native; });
    await expect(loadPoseModel(abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(native.close).toHaveBeenCalledOnce();
  });
});
