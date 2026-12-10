'use client';

import { useState } from 'react';
import AppDialog from '@/components/ui/app-dialog';
import type { AdminUser } from '@/services/admin/admin.service';
import { updateAdminUserPassword } from '@/services/admin/admin.service';

type Props = {
  user: AdminUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white';

export default function AdminPasswordDialog({ user, open, onOpenChange }: Props) {
  const [action, setAction] = useState<'set_password' | 'send_reset_link'>('send_reset_link');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const close = (nextOpen: boolean) => {
    if (!nextOpen) {
      setAction('send_reset_link');
      setPassword('');
      setConfirmPassword('');
      setConfirmed(false);
      setError('');
      setSuccess('');
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || submitting) return;
    if (action === 'set_password' && password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await updateAdminUserPassword(user.id, action, action === 'set_password' ? password : undefined);
      setPassword('');
      setConfirmPassword('');
      setConfirmed(false);
      setSuccess(
        action === 'send_reset_link'
          ? 'Password reset link sent to ' + user.email + '.'
          : 'Password changed. Share the new password with the account owner through a secure channel.'
      );
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not update the password.');
    } finally {
      setSubmitting(false);
    }
  };

  const passwordValid = password.length >= 8 && /\d/.test(password) && new TextEncoder().encode(password).length <= 72;
  const canSubmit = Boolean(
    user &&
      !submitting &&
      (action === 'send_reset_link' ||
        (passwordValid && password === confirmPassword && confirmed))
  );

  return (
    <AppDialog
      open={open}
      onOpenChange={close}
      title="Account password"
      description={user ? (user.name || user.email) + ' · ' + (user.role === 'expert' ? 'guide' : 'rider') : undefined}
    >
      <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">Choose a recovery option</legend>
          <label className="flex cursor-pointer gap-3 rounded-xl border border-gray-200 p-3 dark:border-slate-700">
            <input
              type="radio"
              name="admin-password-action"
              checked={action === 'send_reset_link'}
              onChange={() => setAction('send_reset_link')}
              className="mt-1 accent-emerald-700"
            />
            <span>
              <span className="block text-sm font-semibold text-gray-900 dark:text-white">Email a reset link</span>
              <span className="mt-1 block text-xs leading-5 text-gray-600 dark:text-slate-300">
                Send a one hour password reset link to {user?.email || 'the account email'}.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer gap-3 rounded-xl border border-gray-200 p-3 dark:border-slate-700">
            <input
              type="radio"
              name="admin-password-action"
              checked={action === 'set_password'}
              onChange={() => setAction('set_password')}
              className="mt-1 accent-emerald-700"
            />
            <span>
              <span className="block text-sm font-semibold text-gray-900 dark:text-white">Set a new password</span>
              <span className="mt-1 block text-xs leading-5 text-gray-600 dark:text-slate-300">
                Set a password now, then share it with the account owner through a secure channel.
              </span>
            </span>
          </label>
        </fieldset>

        {action === 'set_password' && (
          <div className="space-y-3">
            <div>
              <label htmlFor="admin-new-password" className="mb-1 block text-sm font-medium text-gray-800 dark:text-slate-100">
                New password
              </label>
              <input
                id="admin-new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                maxLength={72}
                required
                className={inputClass}
              />
              <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">At least 8 characters, including a number.</p>
            </div>
            <div>
              <label htmlFor="admin-confirm-password" className="mb-1 block text-sm font-medium text-gray-800 dark:text-slate-100">
                Confirm new password
              </label>
              <input
                id="admin-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                className={inputClass}
              />
            </div>
            <label className="flex items-start gap-2 text-xs leading-5 text-gray-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="mt-1 accent-emerald-700"
              />
              <span>I understand this replaces the account password and will only share it through a secure channel.</span>
            </label>
          </div>
        )}

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
        {success && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">{success}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => close(false)}
            disabled={submitting}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Close
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Working…' : action === 'send_reset_link' ? 'Send reset link' : 'Change password'}
          </button>
        </div>
      </form>
    </AppDialog>
  );
}
