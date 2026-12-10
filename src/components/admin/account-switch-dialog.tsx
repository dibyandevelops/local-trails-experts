'use client';

import { useState } from 'react';
import AppDialog from '@/components/ui/app-dialog';
import type { AdminUser } from '@/services/admin/admin.service';
import { startAdminAccountSwitch } from '@/services/admin/admin.service';

type Mode = 'preview' | 'action';

type Props = {
  user: AdminUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const controlClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white';

export default function AccountSwitchDialog({ user, open, onOpenChange }: Props) {
  const [mode, setMode] = useState<Mode>('preview');
  const [reason, setReason] = useState('');
  const [confirmedActionMode, setConfirmedActionMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setMode('preview');
      setReason('');
      setConfirmedActionMode(false);
      setError('');
    }
    onOpenChange(nextOpen);
  };

  const handleStart = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await startAdminAccountSwitch(user.id, mode, reason.trim());
      const destination = user.role === 'expert' ? '/experts/me' : '/participants/me';
      window.location.assign(destination);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Could not start the account switch.');
      setSubmitting(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Switch account view"
      description={user ? `Selected account: ${user.name || user.email} (${user.role === 'expert' ? 'guide' : 'rider'})` : undefined}
    >
      <form className="mt-4 space-y-4" onSubmit={handleStart}>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">Choose a mode</legend>
          <label className="flex cursor-pointer gap-3 rounded-xl border border-gray-200 p-3 dark:border-slate-700">
            <input
              type="radio"
              name="account-switch-mode"
              value="preview"
              checked={mode === 'preview'}
              onChange={() => setMode('preview')}
              className="mt-1 accent-emerald-700"
            />
            <span>
              <span className="block text-sm font-semibold text-gray-900 dark:text-white">Preview as account</span>
              <span className="mt-1 block text-xs leading-5 text-gray-600 dark:text-slate-300">
                Browse the account and its permissions. Any request that changes data will be blocked.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer gap-3 rounded-xl border border-gray-200 p-3 dark:border-slate-700">
            <input
              type="radio"
              name="account-switch-mode"
              value="action"
              checked={mode === 'action'}
              onChange={() => setMode('action')}
              className="mt-1 accent-emerald-700"
            />
            <span>
              <span className="block text-sm font-semibold text-gray-900 dark:text-white">Act as account</span>
              <span className="mt-1 block text-xs leading-5 text-gray-600 dark:text-slate-300">
                Use normal guide or rider actions for up to 15 minutes. Account security, payments, and admin actions stay blocked.
              </span>
            </span>
          </label>
        </fieldset>

        {mode === 'action' && (
          <label className="flex items-start gap-2 text-xs leading-5 text-gray-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={confirmedActionMode}
              onChange={(event) => setConfirmedActionMode(event.target.checked)}
              className="mt-1 accent-emerald-700"
            />
            <span>I understand that allowed actions can change this account or affect other riders, and that action attempts are logged.</span>
          </label>
        )}

        <div>
          <label htmlFor="account-switch-reason" className="mb-1 block text-sm font-medium text-gray-800 dark:text-slate-100">
            Reason for switching
          </label>
          <textarea
            id="account-switch-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={8}
            maxLength={500}
            rows={3}
            required
            className={controlClass}
            placeholder="For example: reproduce a guide profile issue reported by the account owner."
          />
          <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">Required for the audit record. 8–500 characters.</p>
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!user || submitting || reason.trim().length < 8 || (mode === 'action' && !confirmedActionMode)}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Starting…' : mode === 'preview' ? 'Start preview' : 'Start action session'}
          </button>
        </div>
      </form>
    </AppDialog>
  );
}
