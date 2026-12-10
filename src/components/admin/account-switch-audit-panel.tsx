'use client';

import { useQuery } from '@tanstack/react-query';
import DateText from '@/components/ui/date-text';
import {
  fetchAdminAccountSwitchAudit,
  type AdminAccountSwitchAudit,
} from '@/services/admin/admin.service';

function sessionStatus(session: AdminAccountSwitchAudit) {
  if (session.ended_at) return 'Ended';
  if (new Date(session.expires_at).getTime() <= Date.now()) return 'Expired';
  return 'Active';
}

export default function AccountSwitchAuditPanel() {
  const { data: sessions = [], isLoading, error } = useQuery<AdminAccountSwitchAudit[]>({
    queryKey: ['admin-account-switch-audit'],
    queryFn: fetchAdminAccountSwitchAudit,
    refetchInterval: 30_000,
  });

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-5">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-gray-900 dark:text-white">Account switch history</h3>
        <p className="mt-1 text-xs leading-5 text-gray-600 dark:text-slate-300">
          Recent admin previews and action sessions, including attempted and blocked changes.
        </p>
      </div>
      {isLoading ? (
        <p className="text-sm text-gray-600 dark:text-slate-300">Loading account switch history…</p>
      ) : error ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">Could not load account switch history.</p>
      ) : sessions.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-600 dark:border-slate-700 dark:text-slate-300">
          No account switch sessions yet.
        </p>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <article key={session.id} className="rounded-lg border border-gray-200 p-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900 dark:text-white">
                  {session.admin_name || session.admin_email || 'Admin'}{' '}
                  <span className="font-normal text-gray-500">{session.mode === 'preview' ? 'previewed' : 'acted as'}</span>{' '}
                  {session.target_name || session.target_email || session.target_user_id}
                </p>
                <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${
                  sessionStatus(session) === 'Active'
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100'
                    : 'bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-200'
                }`}>
                  {sessionStatus(session)}
                </span>
              </div>
              <p className="mt-2 text-xs text-gray-600 dark:text-slate-300">Reason: {session.reason}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500 dark:text-slate-400">
                <span>Started <DateText value={session.started_at} pattern="PPp" /></span>
                <span>{session.action_attempt_count} action attempts</span>
                <span>{session.blocked_action_count} blocked</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
