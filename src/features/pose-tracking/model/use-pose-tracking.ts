import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PoseFrame } from '@/entities/pose';
import { createPoseTracker } from './pose-tracker';
import type { TrackingState } from './types';

export function usePoseTracking(videoRef: RefObject<HTMLVideoElement | null>, sessionId: number | null) {
  const [state, setState] = useState<TrackingState>({ phase: 'idle' });
  const [hasBody, setHasBody] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const frameRef = useRef<PoseFrame | null>(null);
  const bodyPresent = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    frameRef.current = null;
    bodyPresent.current = false;
    setHasBody(false);
    if (!video || sessionId === null) { setState({ phase: 'idle' }); return; }
    let active = true;
    const tracker = createPoseTracker({
      video, sessionId,
      onState: (next) => { if (active) setState(next); },
      onFrame: (frame) => {
        frameRef.current = frame;
        const present = Boolean(frame?.landmarks.length);
        if (active && present !== bodyPresent.current) {
          bodyPresent.current = present;
          setHasBody(present);
        }
      },
    });
    void tracker.start();
    return () => {
      active = false;
      tracker.stop();
      frameRef.current = null;
    };
  }, [videoRef, sessionId, retryKey]);

  return { state, hasBody, frameRef, retry: () => setRetryKey((value) => value + 1) };
}
