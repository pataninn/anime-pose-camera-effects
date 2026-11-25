import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CameraStage } from './CameraStage';

const trackingDouble = vi.hoisted(() => ({ state: { phase: 'idle' }, hasBody: false, frameRef: { current: null }, retry: vi.fn() }));
vi.mock('@/features/pose-tracking', () => ({ usePoseTracking: () => trackingDouble }));
vi.mock('@/features/afterglow-effect', () => ({
  AFTERGLOW_RELEASE_MS: 220,
  createAfterglowRenderer: () => ({ startLive: vi.fn(), updateLayout: vi.fn(), release: vi.fn(), preview: vi.fn(), clear: vi.fn(), resize: vi.fn(), dispose: vi.fn() }),
}));

const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

afterEach(() => {
  if (originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
  else Reflect.deleteProperty(navigator, 'mediaDevices');
  vi.unstubAllGlobals();
});

describe('camera controls', () => {
  it('starts only on action and releases its stream on stop under StrictMode', async () => {
    const track = Object.assign(new EventTarget(), { stop: vi.fn() });
    const stream = { getTracks: () => [track] } as unknown as MediaStream;
    const request = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: request } });
    vi.stubGlobal('isSecureContext', true);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4);
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1280);
    vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(720);
    const view = render(<StrictMode><CameraStage /></StrictMode>);
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    await waitFor(() => expect(screen.getByText('Camera live')).toBeVisible());
    expect(request).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Stop camera' }));
    expect(screen.getByRole('status')).toHaveTextContent('Camera stopped.');
    expect(track.stop).toHaveBeenCalledOnce();
    view.unmount();
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
