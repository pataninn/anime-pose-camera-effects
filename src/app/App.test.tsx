import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/app/App';

describe('application foundation', () => {
  it('mounts the app through its configured source alias', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Blue Silver Afterglow', level: 1 })).toBeVisible();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
