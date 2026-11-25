import type { Point2D, PoseFrame } from '@/entities/pose';
import type { PoseMatchResult } from './match-akaza-pose';

export interface TriggerConfig {
  readonly holdMs: number;
  readonly cooldownMs: number;
  readonly effectDurationMs: number;
  readonly maxFrameAgeMs: number;
  readonly maxObservationGapMs: number;
  readonly enterScore: number;
  readonly exitScore: number;
}

export const DEFAULT_TRIGGER_CONFIG: TriggerConfig = {
  holdMs: 500, cooldownMs: 2000, effectDurationMs: 1400,
  maxFrameAgeMs: 200, maxObservationGapMs: 250, enterScore: 0.85, exitScore: 0.65,
};

export type TriggerPhase = 'searching' | 'holding' | 'playing' | 'cooldown' | 'waiting-for-release';

export interface TriggerState {
  readonly phase: TriggerPhase;
  readonly sessionId: number | null;
  readonly holdStartedAtMs: number | null;
  readonly lastFrameId: number | null;
  readonly lastObservationMs: number | null;
  readonly triggeredAtMs: number | null;
  readonly released: boolean;
}

export interface PoseTriggerEvent {
  readonly sessionId: number;
  readonly frameId: number;
  readonly timestampMs: number;
  readonly anchor: Point2D;
}

export interface TriggerInput {
  readonly sessionId: number;
  readonly frame: PoseFrame | null;
  readonly match: PoseMatchResult | null;
  readonly nowMs: number;
}

export function initialTriggerState(sessionId: number | null = null): TriggerState {
  return { phase: 'searching', sessionId, holdStartedAtMs: null, lastFrameId: null, lastObservationMs: null, triggeredAtMs: null, released: false };
}

/** Visibility loss interrupts a hold but must not bypass a previously triggered release lock. */
export function suspendTrigger(state: TriggerState): TriggerState {
  return state.triggeredAtMs === null ? initialTriggerState(state.sessionId)
    : { ...state, holdStartedAtMs: null, lastFrameId: null, lastObservationMs: null };
}

export function updateTimedTrigger(previous: TriggerState, input: TriggerInput, config: TriggerConfig = DEFAULT_TRIGGER_CONFIG): { state: TriggerState; event: PoseTriggerEvent | null; progress: number } {
  const { sessionId, frame, match, nowMs } = input;
  let state = previous.sessionId === sessionId ? previous : initialTriggerState(sessionId);
  const fresh = frame !== null && frame.sessionId === sessionId && Number.isFinite(nowMs)
    && Number.isFinite(frame.timestampMs) && frame.timestampMs <= nowMs && nowMs - frame.timestampMs <= config.maxFrameAgeMs;
  const newFrame = fresh && (state.lastFrameId === null || frame.frameId > state.lastFrameId)
    && (state.lastObservationMs === null || frame.timestampMs > state.lastObservationMs);
  const continuous = fresh && (state.lastObservationMs === null
    || (newFrame ? frame.timestampMs : nowMs) - state.lastObservationMs <= config.maxObservationGapMs);
  const release = newFrame && match?.tracking === 'usable' && !match.matches && match.score < config.exitScore;

  if (state.triggeredAtMs !== null) {
    const elapsed = nowMs - state.triggeredAtMs;
    const released = state.released || release;
    const phase: TriggerPhase = elapsed < config.effectDurationMs ? 'playing'
      : elapsed < config.cooldownMs ? 'cooldown' : released ? 'searching' : 'waiting-for-release';
    state = { ...state, phase, released };
    if (phase !== 'searching') {
      if (newFrame) state = { ...state, lastFrameId: frame.frameId, lastObservationMs: frame.timestampMs };
      return { state, event: null, progress: 0 };
    }
    state = { ...state, triggeredAtMs: null, released: false, holdStartedAtMs: null };
  }

  if (!continuous && newFrame) state = { ...state, phase: 'searching', holdStartedAtMs: null };
  const threshold = state.phase === 'holding' ? config.exitScore : config.enterScore;
  const matches = fresh && (continuous || newFrame) && match?.tracking === 'usable' && match.matches && match.score >= threshold;
  if (!matches) {
    state = { ...state, phase: 'searching', holdStartedAtMs: null };
    if (newFrame) state = { ...state, lastFrameId: frame.frameId, lastObservationMs: frame.timestampMs };
    return { state, event: null, progress: 0 };
  }

  if (state.holdStartedAtMs === null && newFrame) state = { ...state, phase: 'holding', holdStartedAtMs: frame.timestampMs };
  const progress = state.holdStartedAtMs === null ? 0 : Math.min(1, Math.max(0, (nowMs - state.holdStartedAtMs) / config.holdMs));
  if (newFrame && state.holdStartedAtMs !== null && frame.timestampMs - state.holdStartedAtMs >= config.holdMs && match?.tracking === 'usable') {
    const event: PoseTriggerEvent = { sessionId, frameId: frame.frameId, timestampMs: nowMs, anchor: { ...match.anchor } };
    state = { ...state, phase: 'playing', holdStartedAtMs: null, triggeredAtMs: nowMs, released: false, lastFrameId: frame.frameId, lastObservationMs: frame.timestampMs };
    return { state, event, progress: 1 };
  }
  if (newFrame) state = { ...state, lastFrameId: frame.frameId, lastObservationMs: frame.timestampMs };
  return { state, event: null, progress };
}
