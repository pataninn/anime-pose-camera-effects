import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '@/app/App';

describe('application foundation', () => {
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
    expect(screen.getByText(/Extend either arm toward the camera/)).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Pose hold' })).toHaveAttribute('value', '0');
  });
});
