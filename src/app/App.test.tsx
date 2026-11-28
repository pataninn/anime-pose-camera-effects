import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';

vi.mock('@/features/afterglow-effect', () => ({
  AFTERGLOW_RELEASE_MS: 220,
  createAfterglowRenderer: () => ({ startLive: vi.fn(), updateLayout: vi.fn(), release: vi.fn(), preview: vi.fn(() => true), clear: vi.fn(), resize: vi.fn(), dispose: vi.fn() }),
}));

describe('camera application', () => {
  it('keeps native effect controls keyboard accessible without exposing a masking preference', async () => {
    const user = userEvent.setup(); render(<App />);
    expect(screen.queryByRole('checkbox', { name: 'Person masking' })).not.toBeInTheDocument();
    const effects = screen.getByRole('checkbox', { name: 'Effects' });
    effects.focus(); await user.keyboard('[Space]'); expect(effects).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Fullscreen' })).toBeDisabled();
    expect(screen.getByText('Fullscreen is unavailable in this view.')).toBeVisible();
  });
  it('lets users disable effects without an active camera session', async () => {
    const user = userEvent.setup();
    render(<App />);
    const effects = screen.getByRole('checkbox', { name: 'Effects' });
    expect(effects).toBeChecked();
    await user.click(effects);
    expect(effects).not.toBeChecked();
    expect(screen.getByText('Effects paused. Pose feedback will stay available.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Start camera' })).toBeDisabled();
  });

  it('provides pose instructions outside its decorative illustration', () => {
    render(<App />);
    expect(screen.getByRole('complementary', { name: 'Make it yours.' })).toBeVisible();
    expect(screen.getByText(/Reach either arm toward the camera/)).toBeVisible();
    expect(screen.getByText('Feet apart. A comfortable half-squat is enough.')).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Pose hold' })).toHaveAttribute('value', '0');
  });

  it('offers a clearly labeled preview without reporting pose recognition success', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Preview effect' }));
    expect(screen.getByText('Preview shows the artwork without checking your pose or person outline.')).toBeVisible();
    expect(screen.queryByText('Afterglow released.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Effects' }));
    expect(screen.getByRole('button', { name: 'Preview effect' })).toBeDisabled();
  });
});
