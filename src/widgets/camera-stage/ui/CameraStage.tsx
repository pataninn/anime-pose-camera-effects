import { useRef, useState } from 'react';
import { useCameraSession } from '@/features/camera-session';
import { usePoseTracking } from '@/features/pose-tracking';
import { DEFAULT_TRIGGER_CONFIG, usePoseTrigger } from '@/features/pose-trigger';
import { AFTERGLOW_RELEASE_MS } from '@/features/afterglow-effect';
import { CompassMark } from './CompassMark';
import { TrackingOverlay } from './TrackingOverlay';
import { useAfterglow, useReducedMotion } from '../model/use-afterglow';
import { useAuraFraming } from '../model/use-aura-framing';
import { useFullscreen } from '../model/use-fullscreen';

const TRIGGER_CONFIG = { ...DEFAULT_TRIGGER_CONFIG, releaseFadeMs: AFTERGLOW_RELEASE_MS };
const AURA_LABELS = { searching: 'Standby', holding: 'Holding', playing: 'Afterglow', releasing: 'Releasing', cooldown: 'Reset', 'waiting-for-release': 'Reset' };

export function CameraStage() {
  const [effectsEnabled, setEffectsEnabled] = useState(true);
  const [showTracking, setShowTracking] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const effectCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const fullscreen = useFullscreen(cardRef, fullscreenButtonRef);
  const camera = useCameraSession(videoRef);
  const active = camera.state.status === 'ready';
  const pending = camera.state.status === 'requesting';
  const sessionId = camera.state.status === 'ready' ? camera.state.sessionId : null;
  const tracking = usePoseTracking(videoRef, sessionId);
  const framing = useAuraFraming(stageRef, videoRef);
  const trigger = usePoseTrigger(tracking.frameRef, sessionId, TRIGGER_CONFIG, framing.resolve);
  const effect = useAfterglow(effectCanvasRef, videoRef, { event: trigger.event, phase: trigger.phase, sessionId, enabled: effectsEnabled, reducedMotion, layoutRef: framing.layoutRef, maskedFrameRef: tracking.maskedFrameRef, maskState: tracking.maskState, onInterrupt: trigger.interrupt });
  const trackingStatus = tracking.state.phase === 'error' ? tracking.state.message
    : tracking.state.phase === 'ready' ? trigger.message : 'Camera ready. Preparing pose tracking...';
  const status = !camera.supported ? 'Camera access needs Chrome on HTTPS or localhost.'
    : camera.state.status === 'error' ? camera.state.message
    : pending ? 'Allow camera access in Chrome to continue.'
    : active ? trackingStatus : camera.state.status === 'stopped' ? 'Camera stopped.' : 'Start your camera to begin.';
  const effectDescription = !effect.available ? 'Visual effects are unavailable. Pose feedback still works.'
    : !effectsEnabled ? 'Effects paused. Pose feedback will stay available.'
    : effect.previewing ? 'Preview shows the artwork without checking your pose or person outline.'
    : !active ? 'The glow appears behind you when a person outline is available.'
    : effect.depthMode === 'ready' ? 'Glow appears behind you.'
    : effect.depthMode === 'waiting' ? 'Preparing person outline...' : 'Showing overlay effects.';
  const cameraLabel = effect.previewing ? 'Preview running' : active ? 'Camera live' : pending ? 'Connecting' : camera.state.status === 'error' ? 'Camera unavailable' : 'Camera off';
  const poseReady = active && (trigger.phase === 'holding' || trigger.phase === 'playing');
  const bodyTracked = active && tracking.state.phase === 'ready' && Boolean(tracking.frameRef.current?.landmarks.length);
  const auraLabel = effect.previewing ? 'Preview' : !effectsEnabled ? 'Paused' : AURA_LABELS[trigger.phase];

  return (
    <section className="camera-card panel" ref={cardRef} aria-label="Camera experience">
      <div className="stage-header">
        <span className="stage-title"><i aria-hidden="true" />Live stage</span>
        <div className="stage-badges" aria-hidden="true"><span className={`badge${effectsEnabled ? ' is-on' : ''}`}>FX</span><span className={`badge${bodyTracked ? ' is-on' : ''}`}>TRACK</span></div>
        <span className={`camera-state${active ? ' is-active' : ''}`}><span className="state-dot" aria-hidden="true" />{cameraLabel}</span>
      </div>
      <div className="camera-viewport" ref={stageRef}>
        <video ref={videoRef} className={`camera-video${active ? ' is-visible' : ''}`} muted playsInline aria-label="Live camera preview" />
        <TrackingOverlay frameRef={tracking.frameRef} enabled={active && showTracking} />
        <canvas ref={effectCanvasRef} className="camera-overlay afterglow-overlay" aria-hidden="true" />
        {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map(corner => <div key={corner} className={`stage-corner corner-${corner}`} aria-hidden="true" />)}
        {!active && <div className="camera-placeholder"><CompassMark /><h2>Your camera, your technique</h2><p>{pending ? 'Allow camera access to continue.' : 'Start your camera to begin, or run a preview.'}</p></div>}
        <div className="stage-hud" aria-hidden="true">
          <div><span className="hud-label">Pose readiness</span><div className={`stance-pips${poseReady ? ' is-ready' : ''}`}><i /><i /><i /></div></div>
          <div className="hold-hud"><span className="hud-label">Hold 0.5s</span><div className="hold-segments">{Array.from({ length: 10 }, (_, index) => <i key={index} className={index < Math.ceil(trigger.progress * 10) ? 'is-on' : ''} />)}</div></div>
          <div className={`aura-hud phase-${trigger.phase}`}><span className="hud-label">Aura</span><b>{auraLabel}</b></div>
        </div>
      </div>
      <div className="stage-controls">
        <div className="control-row">
          {active || pending
            ? <button className="button button-primary" type="button" onClick={() => { effect.clear(); camera.stop(); }}>Stop camera</button>
            : <button className="button button-primary" type="button" disabled={!camera.supported} onClick={camera.start} aria-describedby="camera-setup-note">{camera.state.status === 'error' ? 'Retry camera' : 'Start camera'}</button>}
          <span className="control-spacer" />
          <button className="button button-ghost" type="button" onClick={effect.previewing ? effect.clear : effect.preview} disabled={!effectsEnabled || !effect.available} aria-describedby="effects-description">{effect.previewing ? 'Stop preview' : 'Preview effect'}</button>
          <button className="button button-ghost" type="button" ref={fullscreenButtonRef} onClick={() => { void fullscreen.toggle(); }} disabled={!fullscreen.supported} aria-describedby={fullscreen.error ? 'fullscreen-message' : undefined}>{fullscreen.active ? 'Exit fullscreen' : 'Fullscreen'}</button>
          {active && tracking.state.phase === 'error' && <button className="button button-ghost" type="button" onClick={tracking.retry}>Retry tracking</button>}
        </div>
        <div className="toggle-row">
          <label className="setting"><input type="checkbox" checked={effectsEnabled} onChange={event => setEffectsEnabled(event.target.checked)} /><span className="setting-track" aria-hidden="true" /><span>Effects</span></label>
          <label className="setting"><input type="checkbox" checked={showTracking} onChange={event => setShowTracking(event.target.checked)} /><span className="setting-track" aria-hidden="true" /><span>Show tracking</span></label>
        </div>
        <div className="feedback-row"><p id="camera-setup-note" className={`status-text${camera.state.status === 'error' ? ' is-error' : ''}`} role="status">{status}</p><span className="hold-duration">0.5 sec hold</span></div>
        <progress className="visually-hidden" max={1} value={trigger.progress} aria-label="Pose hold" />
        <p id="effects-description" className="effects-description">{effectDescription}{reducedMotion && effectsEnabled && effect.available ? ' Reduced motion is on. The aura uses a steady glow.' : ''}</p>
        {fullscreen.error && <p id="fullscreen-message" className="fullscreen-message" role="alert">{fullscreen.error}</p>}
      </div>
    </section>
  );
}
