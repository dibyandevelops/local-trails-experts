import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ThemeToggle from '@/components/theme-toggle';

beforeEach(() => {
  localStorage.removeItem('mtb_theme');
  document.documentElement.classList.remove('dark');
});

afterEach(() => {
  localStorage.removeItem('mtb_theme');
  document.documentElement.classList.remove('dark');
  document.documentElement.style.colorScheme = '';
});

describe('ThemeToggle', () => {
  it('defaults to light and allows switching to dark', () => {
    render(<ThemeToggle />);
    expect(document.documentElement).not.toHaveClass('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('mtb_theme')).toBe('dark');
  });

  it('respects a saved dark preference', () => {
    localStorage.setItem('mtb_theme', 'dark');
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass('dark');
  });
});
