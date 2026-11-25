import { CameraStage } from '@/widgets/camera-stage';
import { PoseGuide } from './PoseGuide';

export function CameraPage() {
  return (
    <main className="experience">
      <header className="experience-header">
        <div>
          <p className="eyebrow"><span className="identity-mark" aria-hidden="true" />Camera experiment</p>
          <h1>Blue Silver<br className="title-break" /> Afterglow<span className="title-period" aria-hidden="true">.</span></h1>
          <p className="intro">Find your stance. Hold the pose. Release the afterglow.</p>
        </div>
        <p className="privacy-note"><span className="privacy-mark" aria-hidden="true" />Camera stays on your device.</p>
      </header>
      <div className="experience-layout"><CameraStage /><PoseGuide /></div>
      <footer className="experience-footer">
        <span>Inspired by Destructive Death: Blue Silver Chaotic Afterglow</span><span>Made for your browser.</span>
      </footer>
    </main>
  );
}
