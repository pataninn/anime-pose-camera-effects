import { useRef, useState } from 'react';
import { useCameraSession } from '@/features/camera-session';
import { usePoseTracking } from '@/features/pose-tracking';
import { DEFAULT_TRIGGER_CONFIG, usePoseTrigger } from '@/features/pose-trigger';
import { AFTERGLOW_DURATION_MS } from '@/features/afterglow-effect';
import { CompassMark } from './CompassMark';
import { TrackingOverlay } from './TrackingOverlay';
import { useAfterglow } from '../model/use-afterglow';

const TRIGGER_CONFIG = { ...DEFAULT_TRIGGER_CONFIG, effectDurationMs: AFTERGLOW_DURATION_MS };

export function CameraStage() {
  const [effectsEnabled, setEffectsEnabled] = useState(true);
  const [showTracking, setShowTracking] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const effectCanvasRef = useRef<HTMLCanvasElement>(null);
  const camera = useCameraSession(videoRef);
  const active = camera.state.status === 'ready';
  const pending = camera.state.status === 'requesting';
  const tracking = usePoseTracking(videoRef, camera.state.status === 'ready' ? camera.state.sessionId : null);
  const triggerSessionId = camera.state.status === 'ready' && tracking.state.phase === 'ready' ? camera.state.sessionId : null;
  const trigger = usePoseTrigger(tracking.frameRef, triggerSessionId, TRIGGER_CONFIG);
  const effect = useAfterglow(effectCanvasRef, videoRef, trigger.event, triggerSessionId, effectsEnabled);
  const trackingStatus = tracking.state.phase === 'error' ? tracking.state.message
    : tracking.state.phase === 'ready' ? trigger.message
    : 'Camera ready. Preparing pose tracking...';
  const status = !camera.supported
    ? 'Camera access needs Chrome on HTTPS or localhost.'
    : camera.state.status === 'error' ? camera.state.message
    : pending ? 'Allow camera access in Chrome to continue.'
    : active ? trackingStatus
    : camera.state.status === 'stopped' ? 'Camera stopped.' : 'Start your camera to begin.';
  return (
    <section className="camera-card" aria-label="Camera experience">
      <div className="stage-header"><span className="eyebrow">Live stage</span><span className="camera-state"><span className={`state-dot${active ? ' is-active' : ''}`} aria-hidden="true" />{active ? 'Camera live' : pending ? 'Connecting' : 'Camera off'}</span></div>
      <div className="camera-viewport">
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
          <label className="setting"><input type="checkbox" checked={showTracking} onChange={(event) => setShowTracking(event.target.checked)} /><span>Show tracking</span></label>
          <button className="button button-preview" type="button" onClick={effect.preview} disabled={!effectsEnabled || !effect.available} aria-describedby="effects-description">Preview effect</button>
          {active && tracking.state.phase === 'error' && <button className="button button-secondary" type="button" onClick={tracking.retry}>Retry tracking</button>}
        </div>
        <div className="feedback-row"><p id="camera-setup-note" className={`status-text${camera.state.status === 'error' ? ' is-error' : ''}`} role="status">{status}</p><span className="hold-duration">0.5 sec hold</span></div>
        <progress className="pose-progress" max={1} value={trigger.progress} aria-label="Pose hold" />
        <p id="effects-description" className="effects-description">{!effect.available ? 'Visual effects are unavailable. Pose feedback still works.' : !effectsEnabled ? 'Effects paused. Pose feedback will stay available.' : effect.reducedMotion ? 'Reduced motion is on. Preview plays a softer glow without checking your pose.' : 'Preview plays the artwork without checking your pose.'}</p>
      </div>
    </section>
  );
}
