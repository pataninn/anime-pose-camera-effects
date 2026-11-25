import { useEffect, useRef, useState, type RefObject } from 'react';
import { createCameraSession, getCameraSupport, type CameraSession, type CameraState } from './camera-session';

export function useCameraSession(videoRef: RefObject<HTMLVideoElement | null>) {
  const [state, setState] = useState<CameraState>({ status: 'idle' });
  const [supported] = useState(getCameraSupport);
  const controller = useRef<CameraSession | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const session = createCameraSession({
      video,
      onChange: setState,
      requestMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
    });
    controller.current = session;
    return () => {
      session.dispose();
      if (controller.current === session) controller.current = null;
    };
  }, [videoRef]);

  return {
    state,
    supported,
    start: () => { void controller.current?.start(); },
    stop: () => controller.current?.stop(),
  };
}
