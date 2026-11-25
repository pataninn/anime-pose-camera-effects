import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PoseFrame } from '@/entities/pose';
import { createPoseTracker } from './pose-tracker';
import type { MaskState, TrackedMaskedFrame, TrackingState } from './types';

export function usePoseTracking(videoRef: RefObject<HTMLVideoElement | null>, sessionId: number | null) {
  const [state, setState] = useState<TrackingState>({ phase: 'idle' });
  const [hasBody, setHasBody] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const frameRef = useRef<PoseFrame | null>(null);
  const bodyPresent = useRef(false);
  // This ref owns transferred packets; readers borrow until replacement/disposal.
  const maskedFrameRef = useRef<TrackedMaskedFrame | null>(null);
  const [maskState, setMaskState] = useState<MaskState>('waiting');

  useEffect(() => {
    const video = videoRef.current;
    frameRef.current = null;
    maskedFrameRef.current?.image.dispose(); maskedFrameRef.current = null; setMaskState('waiting');
    bodyPresent.current = false;
    setHasBody(false);
    if (!video || sessionId === null) { setState({ phase: 'idle' }); return; }
    let active = true;
    const tracker = createPoseTracker({
      video, sessionId,
      onState: (next) => { if (active) setState(next); },
      onMaskState: (next) => { if (active) setMaskState(next); },
      onMaskedFrame: (next) => {
        maskedFrameRef.current?.image.dispose();
        maskedFrameRef.current = active ? next : null;
        if (!active) next?.image.dispose();
      },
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

  return { state, hasBody, frameRef, maskedFrameRef, maskState, retry: () => setRetryKey((value) => value + 1) };
}
