'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { UiState, useUiStore } from '@/stores/ui.store';

type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'mtb_theme';

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function applyTheme(theme: ThemeMode) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.style.colorScheme = theme;
}

export function initializeTheme() {
  if (typeof window === 'undefined') return;
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  const nextTheme: ThemeMode = stored === 'dark' || stored === 'light'
    ? stored
    : 'dark';
  applyTheme(nextTheme);
}

export default function ThemeToggle({
  className,
}: {
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const theme = useUiStore((state: UiState) => state.theme);
  const setTheme = useUiStore((state: UiState) => state.setTheme);

  useEffect(() => {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    const nextTheme: ThemeMode =
      stored === 'dark' || stored === 'light' ? stored : 'dark';
    setTheme(nextTheme);
    applyTheme(nextTheme);
    setMounted(true);
  }, [setTheme]);

  useEffect(() => {
    if (!mounted) return;
    applyTheme(theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme, mounted]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };
  const activeTheme = mounted ? theme : 'light';
  const switchToLight = activeTheme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={
        className ||
        'inline-flex items-center gap-2 rounded-lg border border-green-600 px-3 py-1.5 text-sm font-semibold hover:bg-green-700'
      }
      aria-label={switchToLight ? 'Switch to light mode' : 'Switch to dark mode'}
      title={switchToLight ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {switchToLight ? (
        <Sun className="h-5 w-5 text-yellow-200" aria-hidden="true" />
      ) : (
        <Moon className="h-5 w-5 text-slate-100" aria-hidden="true" />
      )}
    </button>
  );
}
