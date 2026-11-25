import type { Point2D, PoseFrame } from '@/entities/pose';
import type { PoseMatchResult } from './match-akaza-pose';

export interface TriggerConfig {
  readonly holdMs: number;
  readonly cooldownMs: number;
  readonly releaseFadeMs: number;
  readonly maxFrameAgeMs: number;
  readonly maxObservationGapMs: number;
  readonly enterScore: number;
  readonly exitScore: number;
}
export const DEFAULT_TRIGGER_CONFIG: TriggerConfig = {
  holdMs: 500, cooldownMs: 2000, releaseFadeMs: 220,
  maxFrameAgeMs: 200, maxObservationGapMs: 250, enterScore: 0.85, exitScore: 0.65,
};
export type TriggerPhase = 'searching' | 'holding' | 'playing' | 'releasing' | 'cooldown' | 'waiting-for-release';
export interface TriggerState {
  readonly phase: TriggerPhase;
  readonly sessionId: number | null;
  readonly holdStartedAtMs: number | null;
  readonly lastFrameId: number | null;
  readonly lastObservationMs: number | null;
  readonly triggeredAtMs: number | null;
  readonly visualEndedAtMs: number | null;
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
  readonly eligible?: boolean;
}
export function initialTriggerState(sessionId: number | null = null): TriggerState {
  return { phase: 'searching', sessionId, holdStartedAtMs: null, lastFrameId: null, lastObservationMs: null, triggeredAtMs: null, visualEndedAtMs: null, released: false };
}
/** Immediate visual interruption is not a confident pose release. */
export function suspendTrigger(state: TriggerState, nowMs = state.lastObservationMs ?? 0): TriggerState {
  return state.triggeredAtMs === null ? initialTriggerState(state.sessionId)
    : { ...state, phase: 'cooldown', holdStartedAtMs: null, visualEndedAtMs: nowMs, lastFrameId: null, lastObservationMs: null };
}
export function updateTimedTrigger(previous: TriggerState, input: TriggerInput, config: TriggerConfig = DEFAULT_TRIGGER_CONFIG): { state: TriggerState; event: PoseTriggerEvent | null; progress: number } {
  const { sessionId, frame, match, nowMs } = input;
  const eligible = input.eligible !== false;
  let state = previous.sessionId === sessionId ? previous : initialTriggerState(sessionId);
  const fresh = frame !== null && frame.sessionId === sessionId && Number.isFinite(nowMs)
    && Number.isFinite(frame.timestampMs) && frame.timestampMs <= nowMs && nowMs - frame.timestampMs <= config.maxFrameAgeMs;
  const newFrame = fresh && (state.lastFrameId === null || frame.frameId > state.lastFrameId)
    && (state.lastObservationMs === null || frame.timestampMs > state.lastObservationMs);
  const continuous = fresh && (state.lastObservationMs === null
    || (newFrame ? frame.timestampMs : nowMs) - state.lastObservationMs <= config.maxObservationGapMs);
  const release = newFrame && match?.tracking === 'usable' && !match.matches && match.score < config.exitScore;
  const validMatch = fresh && continuous && eligible && match?.tracking === 'usable' && match.matches && match.score >= config.exitScore;
  const observed = () => {
    if (newFrame) state = { ...state, lastFrameId: frame.frameId, lastObservationMs: frame.timestampMs };
  };

  if (state.triggeredAtMs !== null) {
    const activatedAtMs = state.triggeredAtMs;
    state = { ...state, released: state.released || release };
    if (state.phase === 'playing') {
      if (validMatch) { observed(); return { state, event: null, progress: 1 }; }
      state = { ...state, phase: 'releasing', visualEndedAtMs: nowMs };
    }
    const fading = state.phase === 'releasing' && state.visualEndedAtMs !== null && nowMs - state.visualEndedAtMs < config.releaseFadeMs;
    const phase: TriggerPhase = fading ? 'releasing'
      : nowMs - activatedAtMs < config.cooldownMs ? 'cooldown'
      : state.released ? 'searching' : 'waiting-for-release';
    state = { ...state, phase };
    if (phase !== 'searching') { observed(); return { state, event: null, progress: 0 }; }
    state = { ...state, triggeredAtMs: null, visualEndedAtMs: null, released: false, holdStartedAtMs: null };
  }

  if (!continuous && newFrame) state = { ...state, phase: 'searching', holdStartedAtMs: null };
  const threshold = state.phase === 'holding' ? config.exitScore : config.enterScore;
  const matches = fresh && (continuous || newFrame) && eligible && match?.tracking === 'usable' && match.matches && match.score >= threshold;
  if (!matches) {
    state = { ...state, phase: 'searching', holdStartedAtMs: null };
    observed();
    return { state, event: null, progress: 0 };
  }
  if (state.holdStartedAtMs === null && newFrame) state = { ...state, phase: 'holding', holdStartedAtMs: frame.timestampMs };
  const progress = state.holdStartedAtMs === null ? 0 : Math.min(1, Math.max(0, (nowMs - state.holdStartedAtMs) / config.holdMs));
  if (newFrame && state.holdStartedAtMs !== null && frame.timestampMs - state.holdStartedAtMs >= config.holdMs && match?.tracking === 'usable') {
    const event: PoseTriggerEvent = { sessionId, frameId: frame.frameId, timestampMs: nowMs, anchor: { ...match.anchor } };
    state = { ...state, phase: 'playing', holdStartedAtMs: null, triggeredAtMs: nowMs, visualEndedAtMs: null, released: false };
    observed();
    return { state, event, progress: 1 };
  }
  observed();
  return { state, event: null, progress };
}
