'use client';

import { useEffect, useState } from 'react';
import type { AccountSwitchMode } from '@/lib/auth';

type Props = {
  session: { mode: AccountSwitchMode; targetName: string; expiresAt: number } | null;
};

function formatRemaining(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

export default function AccountSwitchBanner({ session }: Props) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    session ? Math.max(0, session.expiresAt - Math.floor(Date.now() / 1000)) : 0
  );
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState('');
  const expired = secondsLeft <= 0;

  useEffect(() => {
    if (!session) return;
    const updateCountdown = () =>
      setSecondsLeft(Math.max(0, session.expiresAt - Math.floor(Date.now() / 1000)));
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [session]);

  if (!session) return null;

  const endSession = async () => {
    if (expired) {
      window.location.assign('/login?reason=account_switch_expired');
      return;
    }
    if (ending) return;
    setEnding(true);
    setError('');
    try {
      const response = await fetch('/api/admin/account-switch/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not end the account switch.');
      window.location.assign('/admin#accounts');
    } catch (stopError) {
      setError(stopError instanceof Error ? stopError.message : 'Could not end the account switch.');
      setEnding(false);
    }
  };

  return (
    <aside
      aria-label="Admin account switch is active"
      className={`sticky top-0 z-[60] border-b px-4 py-2.5 shadow-sm ${
        session.mode === 'preview'
          ? 'border-indigo-300 bg-indigo-50 text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/95 dark:text-indigo-100'
          : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-100'
      }`}
    >
      <div className="container mx-auto flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-semibold sm:text-sm">
          Admin {session.mode === 'preview' ? 'preview' : 'action session'} as {session.targetName}
          <span aria-live="off" className="ml-2 font-normal">
            {expired ? 'Session expired.' : `Ends in ${formatRemaining(secondsLeft)}.`}
          </span>
          <span className="ml-2 block font-normal sm:inline">
            {session.mode === 'preview'
              ? 'Changes are blocked.'
              : 'Allowed actions are logged; security, payment, and admin actions are blocked.'}
          </span>
        </p>
        <div className="flex items-center gap-3">
          {error && <span role="alert" className="text-xs font-medium">{error}</span>}
          <button
            type="button"
            onClick={endSession}
            disabled={ending}
            className="shrink-0 rounded-lg border border-current/30 bg-white/70 px-3 py-1.5 text-xs font-bold hover:bg-white disabled:opacity-60 dark:bg-black/20 dark:hover:bg-black/30"
          >
            {ending ? 'Ending…' : expired ? 'Sign in as admin' : 'Exit account view'}
          </button>
        </div>
      </div>
    </aside>
  );
}
