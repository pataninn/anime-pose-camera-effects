import { describe, expect, it } from 'vitest';
import { createPoseFixture } from './pose-fixtures.test-utils';
import { matchAkazaPose } from './match-akaza-pose';
import { DEFAULT_TRIGGER_CONFIG, initialTriggerState, suspendTrigger, updateTimedTrigger, type TriggerState } from './timed-trigger';
function frameAt(time: number, arm: 'left' | 'right' | 'none' = 'left', sessionId = 1) {
  return { ...createPoseFixture(arm), timestampMs: time, frameId: time + 1, sessionId };
}
function step(state: TriggerState, time: number, arm: 'left' | 'right' | 'none' = 'left', eligible = true) {
  const frame = frameAt(time, arm);
  return updateTimedTrigger(state, { sessionId: 1, frame, match: matchAkazaPose(frame), nowMs: time, eligible });
}
function held() {
  let result = step(initialTriggerState(), 0);
  for (const time of [100, 200, 300, 400, 500]) result = step(result.state, time);
  return result;
}
describe('grounded sustained pose activation', () => {
  it('requires the 500ms hold and a new fresh observation at the boundary', () => {
    let result = step(initialTriggerState(), 0);
    for (const time of [100, 200, 300, 400, 499]) result = step(result.state, time);
    expect(result.event).toBeNull();
    result = step(result.state, 500);
    expect(result.event).toMatchObject({ timestampMs: 500, sessionId: 1 });
    expect(result.state.phase).toBe('playing');
  });
  it('never completes a hold from a duplicate cached frame', () => {
    let state = step(initialTriggerState(), 0).state;
    for (const time of [100, 200, 300, 400]) state = step(state, time).state;
    const cached = frameAt(400);
    expect(updateTimedTrigger(state, { sessionId: 1, frame: cached, match: matchAkazaPose(cached), nowMs: 550 }).event).toBeNull();
    expect(updateTimedTrigger(state, { sessionId: 1, frame: cached, match: matchAkazaPose(cached), nowMs: 650 }).state.phase).toBe('searching');
  });
  it('cannot begin holding without eligible feet even when the pose matcher passes', () => {
    let state = initialTriggerState();
    for (const time of [0, 100, 200, 300, 400, 500, 600]) {
      const result = step(state, time, 'left', false); state = result.state;
      expect(result.event).toBeNull(); expect(state.phase).toBe('searching');
    }
    expect(step(state, 700).state.holdStartedAtMs).toBe(700);
  });
  it('sustains a single activation beyond five seconds while fresh matching continues', () => {
    let result = held();
    for (let time = 600; time <= 6000; time += 100) {
      result = step(result.state, time);
      expect(result.event).toBeNull(); expect(result.state.phase).toBe('playing');
    }
  });
  it('ends on missing feet and cannot resurrect during fade or after feet return', () => {
    let result = step(held().state, 600, 'left', false);
    expect(result.state.phase).toBe('releasing');
    result = step(result.state, 700);
    expect(result.state.phase).toBe('releasing');
    result = step(result.state, 900);
    expect(result.state.phase).toBe('cooldown');
    result = step(result.state, 2700);
    expect(result.state.phase).toBe('waiting-for-release');
    expect(result.event).toBeNull();
  });
  it('requires confident release and the remaining activation-based cooldown after a short hold', () => {
    let state = step(held().state, 700, 'none').state;
    expect(state.phase).toBe('releasing');
    state = step(state, 1000, 'none').state;
    expect(state.phase).toBe('cooldown');
    state = step(state, 2400, 'none').state;
    expect(state.phase).toBe('cooldown');
    state = step(state, 2500, 'none').state;
    expect(state.phase).toBe('searching');
    expect(step(state, 2600).state.holdStartedAtMs).toBe(2600);
  });
  it('after a long sustain, release needs only its short fade then a new hold', () => {
    let state = held().state;
    for (let time = 600; time <= 5000; time += 100) state = step(state, time).state;
    state = step(state, 5100, 'none').state;
    expect(state.phase).toBe('releasing');
    expect(step(state, 5319, 'none').state.phase).toBe('releasing');
    state = step(state, 5320, 'none').state;
    expect(state.phase).toBe('searching');
    expect(step(state, 5420).state.holdStartedAtMs).toBe(5420);
  });
  it('missing/stale data ends playback but is never a confident release', () => {
    let state = updateTimedTrigger(held().state, { sessionId: 1, frame: null, match: null, nowMs: 2600 }).state;
    expect(state.phase).toBe('releasing'); expect(state.released).toBe(false);
    state = updateTimedTrigger(state, { sessionId: 1, frame: null, match: null, nowMs: 2820 }).state;
    expect(state.phase).toBe('waiting-for-release');
    expect(step(state, 2920).state.phase).toBe('waiting-for-release');
    expect(step(state, 3020, 'none').state.phase).toBe('searching');
  });
  it('hidden/off/preference interruption preserves the post-activation release lock', () => {
    const interrupted = suspendTrigger(held().state, 1000);
    expect(step(interrupted, 5000).state.phase).toBe('waiting-for-release');
    expect(step(interrupted, 5000).event).toBeNull();
    expect(suspendTrigger(step(initialTriggerState(), 100).state).holdStartedAtMs).toBeNull();
  });
  it('resets a pending hold on a near-miss or excessive gap', () => {
    let state = step(initialTriggerState(), 0).state;
    state = step(state, 100).state;
    state = step(state, 200, 'none').state;
    expect(state.holdStartedAtMs).toBeNull();
    state = step(state, 300).state;
    expect(step(state, 700).state.holdStartedAtMs).toBe(700);
  });
  it('rejects future/wrong-session input and resets for a new camera session', () => {
    const future = frameAt(200);
    expect(updateTimedTrigger(step(initialTriggerState(), 0).state, { sessionId: 1, frame: future, match: matchAkazaPose(future), nowMs: 100 }).state.holdStartedAtMs).toBeNull();
    const next = frameAt(1000, 'right', 2);
    const result = updateTimedTrigger(held().state, { sessionId: 2, frame: next, match: matchAkazaPose(next), nowMs: 1000 });
    expect(result.state.triggeredAtMs).toBeNull(); expect(result.state.holdStartedAtMs).toBe(1000);
  });
  it('uses an explicit bounded release fade rather than a fixed live duration', () => {
    const config = { ...DEFAULT_TRIGGER_CONFIG, releaseFadeMs: 300 };
    const frame = frameAt(600, 'none');
    const result = updateTimedTrigger(held().state, { sessionId: 1, frame, match: matchAkazaPose(frame), nowMs: 600 }, config);
    const later = frameAt(899, 'none');
    expect(updateTimedTrigger(result.state, { sessionId: 1, frame: later, match: matchAkazaPose(later), nowMs: 899 }, config).state.phase).toBe('releasing');
  });
});
