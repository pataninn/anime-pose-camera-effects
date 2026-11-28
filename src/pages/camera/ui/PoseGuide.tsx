export function PoseGuide() {
  return (
    <aside className="pose-guide panel" aria-labelledby="guide-title">
      <div className="guide-inner">
        <p className="eyebrow guide-kicker">The stance</p><h2 id="guide-title">Make it yours.</h2>
        <svg className="stance-illustration" viewBox="0 0 280 165" aria-hidden="true">
          <ellipse cx="140" cy="150" rx="104" ry="10" className="stance-floor" />
          <path className="stance-frame" d="M8 28V8h20M252 8h20v20M272 137v20h-20M28 157H8v-20" />
          <g className="stance-body"><circle cx="140" cy="36" r="11" /><path d="M140 48v46M134 94l-30 20-16 34M146 94l30 20 16 34M78 148h20M182 148h20M140 62l24-4 24-10M140 62l-14 16 10-8" /></g>
          <circle className="stance-hand" cx="192" cy="46" r="6" />
        </svg>
        <ol className="guide-steps">
          <li><span className="step-icon" aria-hidden="true">01</span><div><h3>Step back</h3><p>Keep your shoulders, hips, knees, and both feet in view.</p></div></li>
          <li><span className="step-icon" aria-hidden="true">02</span><div><h3>Find the squat</h3><p>Feet apart. A comfortable half-squat is enough.</p></div></li>
          <li><span className="step-icon" aria-hidden="true">03</span><div><h3>Reach and charge</h3><p>Reach either arm toward the camera. Keep the other upper arm roughly vertical, elbow below shoulder, and wrist near elbow. Hold for 0.5 seconds.</p></div></li>
        </ol>
        <p className="guide-note">We check your arm position, not your fingers.</p>
        <p className="reset-note">Hold your stance to sustain the aura. Stand up or lower your arm to release it, then reset for your next afterglow.</p>
      </div>
    </aside>
  );
}
