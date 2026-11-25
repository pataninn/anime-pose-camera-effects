import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';

vi.mock('@/features/afterglow-effect', () => ({
  AFTERGLOW_RELEASE_MS: 220,
  createAfterglowRenderer: () => ({ startLive: vi.fn(), updateLayout: vi.fn(), release: vi.fn(), preview: vi.fn(() => true), clear: vi.fn(), resize: vi.fn(), dispose: vi.fn() }),
}));

describe('application foundation', () => {
  it('lets keyboard users choose simpler effects independently of Effects before starting a camera', async () => {
    const user=userEvent.setup();render(<App />);
    const masking=screen.getByRole('checkbox',{name:'Person masking'});
    expect(masking).toBeChecked();masking.focus();await user.keyboard('[Space]');
    expect(masking).not.toBeChecked();expect(screen.getByText('Simpler overlay effects selected.')).toBeVisible();
    await user.click(screen.getByRole('checkbox',{name:'Effects'}));expect(masking).not.toBeChecked();
    await user.click(masking);expect(masking).toBeChecked();
    await user.click(screen.getByRole('checkbox',{name:'Effects'}));expect(masking).toBeChecked();
    expect(screen.getByText('Person masking places the glow behind you when your camera is on.')).toBeVisible();
    expect(screen.getByRole('button',{name:'Start camera'})).toBeDisabled();
  });
  it('mounts the app through its configured source alias', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Blue Silver Afterglow', level: 1 })).toBeVisible();
    expect(screen.getByRole('main')).toBeInTheDocument();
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
