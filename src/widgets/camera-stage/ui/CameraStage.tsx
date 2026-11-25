import { useRef, useState } from 'react';
import { useCameraSession } from '@/features/camera-session';
import { CompassMark } from './CompassMark';

export function CameraStage() {
  const [effectsEnabled, setEffectsEnabled] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCameraSession(videoRef);
  const active = camera.state.status === 'ready';
  const pending = camera.state.status === 'requesting';
  const status = !camera.supported
    ? 'Camera access needs Chrome on HTTPS or localhost.'
    : camera.state.status === 'error' ? camera.state.message
    : pending ? 'Allow camera access in Chrome to continue.'
    : active ? 'Camera ready. Pose tracking will be available shortly.'
    : camera.state.status === 'stopped' ? 'Camera stopped.' : 'Start your camera to begin.';
  return (
    <section className="camera-card" aria-label="Camera experience">
      <div className="stage-header"><span className="eyebrow">Live stage</span><span className="camera-state"><span className={`state-dot${active ? ' is-active' : ''}`} aria-hidden="true" />{active ? 'Camera live' : pending ? 'Connecting' : 'Camera off'}</span></div>
      <div className="camera-viewport">
        <video ref={videoRef} className={`camera-video${active ? ' is-visible' : ''}`} muted playsInline aria-label="Live camera preview" />
        {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => <div key={corner} className={`stage-corner corner-${corner}`} aria-hidden="true" />)}
        {!active && <div className="camera-placeholder"><CompassMark /><h2>Your camera, your technique</h2><p>{pending ? 'Allow camera access to continue.' : 'Start your camera to begin.'}</p></div>}
        {!active && <span className="stage-caption" aria-hidden="true">A moment of focus. A burst of blue.</span>}
      </div>
      <div className="stage-controls">
        <div className="control-row">
          {active || pending
            ? <button className="button button-secondary" type="button" onClick={camera.stop}>Stop camera</button>
            : <button className="button button-primary" type="button" disabled={!camera.supported} onClick={camera.start} aria-describedby="camera-setup-note">{camera.state.status === 'error' ? 'Retry camera' : 'Start camera'}</button>}
          <label className="setting"><input type="checkbox" checked={effectsEnabled} onChange={(event) => setEffectsEnabled(event.target.checked)} /><span>Effects</span></label>
        </div>
        <div className="feedback-row"><p id="camera-setup-note" className={`status-text${camera.state.status === 'error' ? ' is-error' : ''}`} role="status">{status}</p><span className="hold-duration">0.5 sec hold</span></div>
        <progress className="pose-progress" max={1} value={0} aria-label="Pose hold" />
        <p className="effects-description">{effectsEnabled ? 'Blue silver effects enabled.' : 'Effects paused. Pose feedback will stay available.'}</p>
      </div>
    </section>
  );
}
