export function PoseGuide() {
  return (
    <aside className="pose-guide" aria-labelledby="guide-title">
      <p className="eyebrow">The stance</p><h2 id="guide-title">Make it yours.</h2>
      <svg className="stance-illustration" viewBox="0 0 240 160" aria-hidden="true">
        <ellipse cx="120" cy="144" rx="89" ry="9" className="stance-floor" />
        <g className="stance-body"><circle cx="120" cy="27" r="13" /><path d="M120 41v51m-3-42L91 68l16 8m16-26 17 18 1-29m-25 51L69 98l-9 39m64-47 47 8 9 39M47 138h25m96 0h25m-60-98 8-10 7 11" /></g>
        <path d="M28 146h184" className="stance-baseline" />
      </svg>
      <ol className="guide-steps">
        <li><span className="step-number">01</span><div><h3>Step back</h3><p>Keep your shoulders, hips, knees, and both feet in view.</p></div></li>
        <li><span className="step-number">02</span><div><h3>Find the squat</h3><p>Feet apart. A comfortable half-squat is enough.</p></div></li>
        <li><span className="step-number">03</span><div><h3>Reach and charge</h3><p>Reach either arm toward the camera. Keep the other upper arm roughly vertical, elbow below shoulder, and wrist near elbow. Hold for 0.5 seconds.</p></div></li>
      </ol>
      <p className="guide-note">We check your arm position, not your fingers.</p>
      <p className="guide-note">Person masking places the glow behind you when available. Turn it off for simpler effects.</p>
      <div className="reset-note"><span className="reset-line" aria-hidden="true" /><p>Hold your stance to sustain the aura. Stand up or lower your arm to release it, then reset for your next afterglow.</p></div>
    </aside>
  );
}
