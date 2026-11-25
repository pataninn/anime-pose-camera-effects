import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PoseFrame } from '@/entities/pose';
import { matchAkazaPose, type PoseMatchResult } from './match-akaza-pose';
import { DEFAULT_TRIGGER_CONFIG, initialTriggerState, suspendTrigger, updateTimedTrigger, type PoseTriggerEvent, type TriggerConfig, type TriggerPhase } from './timed-trigger';

interface TriggerFeedback { readonly phase: TriggerPhase; readonly progress: number; readonly message: string }
const SEARCH_MESSAGE = 'Step back so your shoulders, hips, and knees are visible.';

export function usePoseTrigger(frameRef: RefObject<PoseFrame | null>, sessionId: number | null, config: TriggerConfig = DEFAULT_TRIGGER_CONFIG) {
  const [feedback, setFeedback] = useState<TriggerFeedback>({ phase: 'searching', progress: 0, message: SEARCH_MESSAGE });
  const [event, setEvent] = useState<PoseTriggerEvent | null>(null);
  const stateRef = useRef(initialTriggerState());

  useEffect(() => {
    stateRef.current = initialTriggerState(sessionId);
    setEvent(null);
    setFeedback({ phase: 'searching', progress: 0, message: SEARCH_MESSAGE });
    if (sessionId === null) return;
    let handle: number | null = null;
    let disposed = false;
    let cachedFrame: PoseFrame | null = null;
    let match: PoseMatchResult | null = null;
    let lastPublish = -Infinity;
    let lastPhase: TriggerPhase = 'searching';

    function schedule(): void {
      if (!disposed && !document.hidden && handle === null) handle = requestAnimationFrame(tick);
    }
    function tick(): void {
      handle = null;
      if (disposed || document.hidden || sessionId === null) return;
      const nowMs = performance.now();
      const frame = frameRef.current;
      if (frame !== cachedFrame) { cachedFrame = frame; match = frame ? matchAkazaPose(frame) : null; }
      const result = updateTimedTrigger(stateRef.current, { frame, match, nowMs, sessionId }, config);
      stateRef.current = result.state;
      if (result.event) setEvent(result.event);
      const phase = result.state.phase;
      const message = phase === 'holding' ? 'Hold that pose...'
        : phase === 'playing' ? 'Afterglow released.'
        : phase === 'cooldown' ? 'Reset your stance. Ready again in a moment.'
        : phase === 'waiting-for-release' ? 'Stand up or lower your arm to reset.'
        : !frame || nowMs - frame.timestampMs > config.maxFrameAgeMs ? SEARCH_MESSAGE
        : match?.tracking === 'unusable' ? match.reason : match?.unmetConditions[0] ?? 'Find your stance.';
      if (result.event || phase !== lastPhase || nowMs - lastPublish >= 100) {
        setFeedback({ phase, progress: result.progress, message });
        lastPublish = nowMs;
        lastPhase = phase;
      }
      schedule();
    }
    function visibilityChanged(): void {
      if (handle !== null) cancelAnimationFrame(handle);
      handle = null;
      cachedFrame = null;
      match = null;
      stateRef.current = suspendTrigger(stateRef.current);
      setFeedback({ phase: stateRef.current.phase, progress: 0, message: 'Back in view? Find your stance again.' });
      schedule();
    }
    document.addEventListener('visibilitychange', visibilityChanged);
    schedule();
    return () => {
      disposed = true;
      if (handle !== null) cancelAnimationFrame(handle);
      document.removeEventListener('visibilitychange', visibilityChanged);
      stateRef.current = initialTriggerState();
    };
  }, [frameRef, sessionId, config]);

  return { ...feedback, event };
}
