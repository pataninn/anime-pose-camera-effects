export type CameraState =
  | { readonly status: 'idle' | 'requesting' | 'stopped' }
  | { readonly status: 'ready'; readonly sessionId: number }
  | { readonly status: 'error'; readonly message: string };

export interface CameraSession {
  start(): Promise<void>;
  stop(): void;
  dispose(): void;
}

interface CameraSessionOptions {
  readonly video: HTMLVideoElement;
  readonly onChange: (state: CameraState) => void;
  readonly requestMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
}

export function getCameraSupport(): boolean {
  return globalThis.isSecureContext !== false && typeof navigator.mediaDevices?.getUserMedia === 'function';
}

export function getCameraErrorMessage(error: unknown): string {
  const name = typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string' ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return "Camera access is blocked. Allow it in Chrome's site settings, then try again.";
    case 'NotFoundError':
      return 'No camera was found. Connect one and try again.';
    case 'NotReadableError':
    case 'AbortError':
      return 'Chrome could not open your camera. Close other camera apps and try again.';
    case 'OverconstrainedError':
      return 'Your camera could not use these settings. Try reconnecting it.';
    default:
      return 'Your camera could not start. Check its connection and try again.';
  }
}

export function createCameraSession({ video, onChange, requestMedia }: CameraSessionOptions): CameraSession {
  let generation = 0;
  let disposed = false;
  let starting = false;
  let stream: MediaStream | null = null;
  let cancelReadiness: (() => void) | null = null;
  let trackListeners: (() => void)[] = [];

  function publish(state: CameraState): void {
    if (!disposed) onChange(state);
  }

  function release(): void {
    cancelReadiness?.();
    cancelReadiness = null;
    trackListeners.forEach((remove) => remove());
    trackListeners = [];
    const owned = stream;
    stream = null;
    if (owned && video.srcObject === owned) {
      video.pause();
      video.srcObject = null;
    }
    owned?.getTracks().forEach((track) => track.stop());
  }

  function stop(): void {
    generation += 1;
    starting = false;
    release();
    publish({ status: 'stopped' });
  }

  function waitForVideo(): Promise<boolean> {
    const ready = () => video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;
    if (ready()) return Promise.resolve(true);
    return new Promise((resolve) => {
      const events = ['loadeddata', 'resize', 'playing'];
      const finish = (value: boolean) => {
        events.forEach((name) => video.removeEventListener(name, check));
        if (cancelReadiness === cancel) cancelReadiness = null;
        resolve(value);
      };
      const check = () => { if (ready()) finish(true); };
      const cancel = () => finish(false);
      cancelReadiness = cancel;
      events.forEach((name) => video.addEventListener(name, check));
      check();
    });
  }

  async function start(): Promise<void> {
    if (disposed || starting || stream) return;
    const sessionId = ++generation;
    starting = true;
    publish({ status: 'requesting' });
    try {
      const acquired = await requestMedia({
        audio: false,
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' },
      });
      if (disposed || sessionId !== generation) {
        acquired.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = acquired;
      acquired.getTracks().forEach((track) => {
        const ended = () => {
          if (sessionId !== generation || disposed) return;
          stop();
          publish({ status: 'error', message: 'Your camera disconnected. Reconnect it and try again.' });
        };
        track.addEventListener('ended', ended);
        trackListeners.push(() => track.removeEventListener('ended', ended));
      });
      video.srcObject = acquired;
      await video.play();
      if (disposed || sessionId !== generation) return;
      const ready = await waitForVideo();
      if (ready && !disposed && sessionId === generation) publish({ status: 'ready', sessionId });
    } catch (error: unknown) {
      if (disposed || sessionId !== generation) return;
      release();
      publish({ status: 'error', message: getCameraErrorMessage(error) });
    } finally {
      if (sessionId === generation) starting = false;
    }
  }

  return {
    start,
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
