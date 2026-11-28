import { CameraStage } from '@/widgets/camera-stage';
import { PoseGuide } from './PoseGuide';

export function CameraPage() {
  return (
    <main className="experience">
      <div className="page-atmosphere" aria-hidden="true" />
      <header className="experience-header">
        <div>
          <p className="eyebrow hero-tag"><span className="identity-mark" aria-hidden="true" />Camera experiment</p>
          <h1 aria-label="Blue Silver Afterglow">
            <span className="title-line" data-text="Blue Silver" aria-hidden="true"><span className="title-blue">Blue</span> <span className="title-silver">Silver</span></span>
            <span className="title-line title-afterglow" data-text="Afterglow" aria-hidden="true">Afterglow<i className="title-period" /></span>
          </h1>
          <div className="hero-slash" aria-hidden="true" />
        </div>
        <div className="hero-side">
          <p className="privacy-note"><span className="privacy-mark" aria-hidden="true" />Camera stays on your device.</p>
          <ol className="experience-sequence"><li>Find your stance</li><li>Hold the pose</li><li>Release the afterglow</li></ol>
        </div>
      </header>
      <div className="experience-layout"><CameraStage /><PoseGuide /></div>
      <footer className="experience-footer"><span>Inspired by Destructive Death: Blue Silver Chaotic Afterglow</span><span>Made for your browser.</span></footer>
    </main>
  );
}
