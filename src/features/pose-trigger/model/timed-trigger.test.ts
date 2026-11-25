import { describe, expect, it } from 'vitest';
import { createPoseFixture } from './pose-fixtures.test-utils';
import { matchAkazaPose } from './match-akaza-pose';
import { DEFAULT_TRIGGER_CONFIG, initialTriggerState, suspendTrigger, updateTimedTrigger, type TriggerConfig, type TriggerState } from './timed-trigger';
import type { PoseFrame } from '@/entities/pose';

function frameAt(time: number, arm: 'left' | 'right' | 'none' = 'left', sessionId = 1): PoseFrame {
  return { ...createPoseFixture(arm), timestampMs: time, frameId: time + 1, sessionId };
}
function step(state: TriggerState, time: number, arm: 'left' | 'right' | 'none' = 'left', config = DEFAULT_TRIGGER_CONFIG) {
  const frame = frameAt(time, arm);
  return updateTimedTrigger(state, { sessionId: 1, frame, match: matchAkazaPose(frame), nowMs: time }, config);
}
function held(config: TriggerConfig = DEFAULT_TRIGGER_CONFIG) {
  let result = step(initialTriggerState(), 0, 'left', config);
  for (const time of [100, 200, 300, 400, 500]) result = step(result.state, time, 'left', config);
  return result;
}

describe('timed pose activation', () => {
  it('requires a continuous 500ms hold with a fresh observation at the boundary', () => {
    let result = step(initialTriggerState(), 0);
    for (const time of [100, 200, 300, 400, 499]) result = step(result.state, time);
    expect(result.event).toBeNull();
    result = step(result.state, 500);
    expect(result.event).toMatchObject({ sessionId: 1, frameId: 501, timestampMs: 500, anchor: { x: 0.5, y: 0.25 } });
    expect(result.state.phase).toBe('playing');
  });

  it('never completes a hold from a duplicate cached frame', () => {
    let state = step(initialTriggerState(), 0).state;
    for (const time of [100, 200, 300, 400]) state = step(state, time).state;
    const cached = frameAt(400);
    const result = updateTimedTrigger(state, { sessionId: 1, frame: cached, match: matchAkazaPose(cached), nowMs: 550 });
    expect(result.event).toBeNull();
    expect(result.state.phase).toBe('holding');
    expect(updateTimedTrigger(result.state, { sessionId: 1, frame: cached, match: matchAkazaPose(cached), nowMs: 650 }).state.phase).toBe('searching');
  });

  it('interrupts a hold on a near-miss and begins a new one', () => {
    let state = step(initialTriggerState(), 0).state;
    state = step(state, 100).state;
    state = step(state, 200, 'none').state;
    expect(state.phase).toBe('searching');
    expect(step(state, 300).state.holdStartedAtMs).toBe(300);
  });

  it('resets pending hold on missing tracking and excessive observation gaps', () => {
    let state = step(initialTriggerState(), 0).state;
    state = step(state, 100).state;
    state = updateTimedTrigger(state, { sessionId: 1, frame: null, match: null, nowMs: 150 }).state;
    expect(state.holdStartedAtMs).toBeNull();
    state = step(state, 200).state;
    const result = step(state, 600);
    expect(result.event).toBeNull();
    expect(result.state.holdStartedAtMs).toBe(600);
  });

  it('ignores future timestamps and observations from another session', () => {
    const state = step(initialTriggerState(), 0).state;
    const future = frameAt(200);
    expect(updateTimedTrigger(state, { sessionId: 1, frame: future, match: matchAkazaPose(future), nowMs: 100 }).state.holdStartedAtMs).toBeNull();
    const wrong = frameAt(100, 'left', 2);
    expect(updateTimedTrigger(state, { sessionId: 1, frame: wrong, match: matchAkazaPose(wrong), nowMs: 100 }).event).toBeNull();
  });

  it('does not repeatedly trigger a continuously held pose', () => {
    let result = held();
    expect(result.event).not.toBeNull();
    for (let time = 600; time <= 4000; time += 100) {
      result = step(result.state, time);
      expect(result.event).toBeNull();
    }
    expect(result.state.phase).toBe('waiting-for-release');
  });

  it('requires both cooldown and confident release before another hold', () => {
    let state = held().state;
    state = step(state, 700, 'none').state;
    expect(state.released).toBe(true);
    expect(step(state, 1900).state.phase).toBe('cooldown');
    state = step(state, 2400).state;
    expect(state.phase).toBe('cooldown');
    state = step(state, 2500).state;
    expect(state.phase).toBe('holding');
    let result = step(state, 2600);
    for (const time of [2700, 2800, 2900, 3000]) result = step(result.state, time);
    expect(result.event?.timestampMs).toBe(3000);
  });

  it('does not count an occluded body as confident release', () => {
    const triggered = held().state;
    let state = updateTimedTrigger(triggered, { sessionId: 1, frame: null, match: null, nowMs: 2600 }).state;
    expect(state.phase).toBe('waiting-for-release');
    expect(state.released).toBe(false);
    state = step(state, 2700).state;
    expect(state.phase).toBe('waiting-for-release');
    expect(step(state, 2800, 'none').state.phase).toBe('searching');
  });

  it('visibility suspension resets pending holds but preserves release lock', () => {
    expect(suspendTrigger(step(initialTriggerState(), 100).state).holdStartedAtMs).toBeNull();
    const suspended = suspendTrigger(held().state);
    const result = step(suspended, 5000);
    expect(result.event).toBeNull();
    expect(result.state.phase).toBe('waiting-for-release');
  });

  it('a new camera session gets a fresh state without inheriting an old trigger', () => {
    const frame = frameAt(1000, 'right', 2);
    const result = updateTimedTrigger(held().state, { sessionId: 2, frame, match: matchAkazaPose(frame), nowMs: 1000 });
    expect(result.state.sessionId).toBe(2);
    expect(result.state.triggeredAtMs).toBeNull();
    expect(result.state.holdStartedAtMs).toBe(1000);
  });

  it('waits for an injected longer effect duration even after cooldown and release', () => {
    const config = { ...DEFAULT_TRIGGER_CONFIG, effectDurationMs: 3000 };
    let state = held(config).state;
    state = step(state, 700, 'none', config).state;
    expect(step(state, 2600, 'none', config).state.phase).toBe('playing');
    expect(step(state, 3500, 'none', config).state.phase).toBe('searching');
  });
});
