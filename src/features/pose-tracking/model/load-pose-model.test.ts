import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPoseModel } from './load-pose-model';

const sdk = vi.hoisted(() => ({ resolve: vi.fn(), create: vi.fn() }));
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: sdk.resolve },
  PoseLandmarker: { createFromOptions: sdk.create },
}));

beforeEach(() => { sdk.resolve.mockResolvedValue({}); });

describe('pinned pose loader', () => {
  it('falls back from GPU to CPU with segmentation disabled and copies callback data', async () => {
    const points = [{ x: 0.2, y: 0.4, z: -0.3, visibility: 0.9 }];
    const native = { close: vi.fn(), detectForVideo: vi.fn((_video, _time, callback) => callback({ landmarks: [points], worldLandmarks: [points] })) };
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
