import { useRef, useState } from 'react';
import { useCameraSession } from '@/features/camera-session';
import { usePoseTracking } from '@/features/pose-tracking';
import { DEFAULT_TRIGGER_CONFIG, usePoseTrigger } from '@/features/pose-trigger';
import { AFTERGLOW_RELEASE_MS } from '@/features/afterglow-effect';
import { CompassMark } from './CompassMark';
import { TrackingOverlay } from './TrackingOverlay';
import { useAfterglow, useReducedMotion } from '../model/use-afterglow';
import { useAuraFraming } from '../model/use-aura-framing';

const TRIGGER_CONFIG = { ...DEFAULT_TRIGGER_CONFIG, releaseFadeMs: AFTERGLOW_RELEASE_MS };

export function CameraStage() {
  const [effectsEnabled, setEffectsEnabled] = useState(true);
  const [showTracking, setShowTracking] = useState(false);
  const [personMasking, setPersonMasking] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const effectCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const camera = useCameraSession(videoRef);
  const active = camera.state.status === 'ready';
  const pending = camera.state.status === 'requesting';
  const tracking = usePoseTracking(videoRef, camera.state.status === 'ready' ? camera.state.sessionId : null, personMasking && effectsEnabled);
  const triggerSessionId = camera.state.status === 'ready' ? camera.state.sessionId : null;
  const framing = useAuraFraming(stageRef, videoRef);
  const trigger = usePoseTrigger(tracking.frameRef, triggerSessionId, TRIGGER_CONFIG, framing.resolve);
  const effect = useAfterglow(effectCanvasRef, videoRef, { event: trigger.event, phase: trigger.phase, sessionId: triggerSessionId, enabled: effectsEnabled, reducedMotion, layoutRef: framing.layoutRef, maskedFrameRef: tracking.maskedFrameRef, maskingRequested: personMasking, maskState: tracking.maskState, onInterrupt: trigger.interrupt });
  const trackingStatus = tracking.state.phase === 'error' ? tracking.state.message
    : tracking.state.phase === 'ready' ? trigger.message
    : 'Camera ready. Preparing pose tracking...';
  const status = !camera.supported
    ? 'Camera access needs Chrome on HTTPS or localhost.'
    : camera.state.status === 'error' ? camera.state.message
    : pending ? 'Allow camera access in Chrome to continue.'
    : active ? trackingStatus
    : camera.state.status === 'stopped' ? 'Camera stopped.' : 'Start your camera to begin.';
  const previewDescription = 'Preview shows the artwork without checking your pose or person outline.';
  const effectDescription = !effect.available ? 'Visual effects are unavailable. Pose feedback still works.'
    : !effectsEnabled ? 'Effects paused. Pose feedback will stay available.'
    : effect.previewing ? previewDescription
    : !personMasking ? 'Simpler overlay effects selected.'
    : !active ? 'Person masking places the glow behind you when your camera is on.'
    : tracking.state.phase !== 'ready' ? previewDescription
    : effect.depthMode === 'ready' ? 'Glow appears behind you.'
    : effect.depthMode === 'waiting' ? 'Preparing person outline...' : 'Showing overlay effects.';
  return (
    <section className="camera-card" aria-label="Camera experience">
      <div className="stage-header"><span className="eyebrow">Live stage</span><span className="camera-state"><span className={`state-dot${active ? ' is-active' : ''}`} aria-hidden="true" />{active ? 'Camera live' : pending ? 'Connecting' : 'Camera off'}</span></div>
      <div className="camera-viewport" ref={stageRef}>
        <video ref={videoRef} className={`camera-video${active ? ' is-visible' : ''}`} muted playsInline aria-label="Live camera preview" />
        <TrackingOverlay frameRef={tracking.frameRef} enabled={active && showTracking} />
        <canvas ref={effectCanvasRef} className="camera-overlay afterglow-overlay" aria-hidden="true" />
        {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => <div key={corner} className={`stage-corner corner-${corner}`} aria-hidden="true" />)}
        {!active && <div className="camera-placeholder"><CompassMark /><h2>Your camera, your technique</h2><p>{pending ? 'Allow camera access to continue.' : 'Start your camera to begin.'}</p></div>}
        {!active && <span className="stage-caption" aria-hidden="true">A moment of focus. A burst of blue.</span>}
      </div>
      <div className="stage-controls">
        <div className="control-row">
          {active || pending
            ? <button className="button button-secondary" type="button" onClick={() => { effect.clear(); camera.stop(); }}>Stop camera</button>
            : <button className="button button-primary" type="button" disabled={!camera.supported} onClick={camera.start} aria-describedby="camera-setup-note">{camera.state.status === 'error' ? 'Retry camera' : 'Start camera'}</button>}
          <label className="setting"><input type="checkbox" checked={effectsEnabled} onChange={(event) => setEffectsEnabled(event.target.checked)} /><span>Effects</span></label>
          <label className="setting"><input type="checkbox" checked={personMasking} onChange={(event) => setPersonMasking(event.target.checked)} aria-describedby="effects-description" /><span>Person masking</span></label>
          <label className="setting"><input type="checkbox" checked={showTracking} onChange={(event) => setShowTracking(event.target.checked)} /><span>Show tracking</span></label>
          <button className="button button-preview" type="button" onClick={effect.preview} disabled={!effectsEnabled || !effect.available} aria-describedby="effects-description">Preview effect</button>
          {active && tracking.state.phase === 'error' && <button className="button button-secondary" type="button" onClick={tracking.retry}>Retry tracking</button>}
        </div>
        <div className="feedback-row"><p id="camera-setup-note" className={`status-text${camera.state.status === 'error' ? ' is-error' : ''}`} role="status">{status}</p><span className="hold-duration">0.5 sec hold</span></div>
        <progress className="pose-progress" max={1} value={trigger.progress} aria-label="Pose hold" />
        <p id="effects-description" className="effects-description">{effectDescription}{reducedMotion && effectsEnabled && effect.available ? ' Reduced motion is on. The aura uses a steady glow.' : ''}</p>
      </div>
    </section>
  );
}
