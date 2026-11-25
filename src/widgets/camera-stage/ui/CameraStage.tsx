import { useState } from 'react';
import { CompassMark } from './CompassMark';

export function CameraStage() {
  const [effectsEnabled, setEffectsEnabled] = useState(true);
  return (
    <section className="camera-card" aria-label="Camera experience">
      <div className="stage-header"><span className="eyebrow">Live stage</span><span className="camera-state"><span className="state-dot" aria-hidden="true" />Camera off</span></div>
      <div className="camera-viewport">
        {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => <div key={corner} className={`stage-corner corner-${corner}`} aria-hidden="true" />)}
        <div className="camera-placeholder"><CompassMark /><h2>Your camera, your technique</h2><p>Start your camera to begin.</p></div>
        <span className="stage-caption" aria-hidden="true">A moment of focus. A burst of blue.</span>
      </div>
      <div className="stage-controls">
        <div className="control-row">
          <button className="button button-primary" type="button" disabled aria-describedby="camera-setup-note">Start camera</button>
          <label className="setting"><input type="checkbox" checked={effectsEnabled} onChange={(event) => setEffectsEnabled(event.target.checked)} /><span>Effects</span></label>
        </div>
        <div className="feedback-row"><p id="camera-setup-note" className="status-text" role="status">Camera setup is not available yet.</p><span className="hold-duration">0.5 sec hold</span></div>
        <progress className="pose-progress" max={1} value={0} aria-label="Pose hold" />
        <p className="effects-description">{effectsEnabled ? 'Blue silver effects enabled.' : 'Effects paused. Pose feedback will stay available.'}</p>
      </div>
    </section>
  );
}
