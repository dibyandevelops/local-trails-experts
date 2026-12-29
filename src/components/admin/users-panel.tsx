'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { QUERY_KEYS } from '@/services/constants/query-keys';
import { getSportLabel } from '@/services/constants/sports';
import {
  deleteAdminUser,
  fetchAdminUsers,
  type AdminUser,
  updateAdminExpertVisibility,
} from '@/services/admin/admin.service';
import VerificationDetailsContent, {
  hasVerificationDetails,
} from '@/components/ui/verification-details-content';
import DateText from '@/components/ui/date-text';
import AppDialog from '@/components/ui/app-dialog';
import ExpertTrailsManagerModal from '@/components/admin/expert-trails-manager-modal';
import AccountSwitchDialog from '@/components/admin/account-switch-dialog';
import AdminPasswordDialog from '@/components/admin/admin-password-dialog';
import { ORGANIZATION_TYPE_LABELS } from '@/lib/organization-types';
import { useAppFeedback } from '@/components/app-feedback-provider';

type UsersPanelProps = {
  role: 'expert' | 'participant';
  title: string;
  description: string;
};

function ExpertVisibilityBadge({ isHidden }: { isHidden?: boolean | null }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
        isHidden
          ? 'bg-slate-100 text-slate-700'
          : 'bg-emerald-50 text-emerald-700'
      }`}
    >
      {isHidden ? 'Hidden' : 'Visible'}
    </span>
  );
}

function GuideOrganizations({ user }: { user: AdminUser }) {
  const organizations = user.organizations || [];

  if (!organizations.length) {
    return <span className="text-xs text-gray-500">Independent</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {organizations.map((organization) => (
        <span key={organization.id} className="inline-flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-gray-800 dark:text-slate-100">
            {organization.name}
          </span>
          {organization.organization_type && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              {ORGANIZATION_TYPE_LABELS[organization.organization_type]}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

export default function UsersPanel({ role, title, description }: UsersPanelProps) {
  const { confirm, notify } = useAppFeedback();
  const queryClient = useQueryClient();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [trailManagerOpen, setTrailManagerOpen] = useState(false);
  const [activeUser, setActiveUser] = useState<AdminUser | null>(null);
  const [accountSwitchOpen, setAccountSwitchOpen] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const {
    data: users = [],
    isLoading,
  } = useQuery<AdminUser[]>({
    queryKey: QUERY_KEYS.admin.users(role),
    queryFn: () => fetchAdminUsers(role),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (userId: string) => deleteAdminUser(userId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.admin.users(role) });
    },
  });

  const visibilityMutation = useMutation({
    mutationFn: ({ userId, isHidden }: { userId: string; isHidden: boolean }) =>
      updateAdminExpertVisibility(userId, isHidden),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.admin.users(role) }),
        queryClient.invalidateQueries({ queryKey: ['experts'] }),
      ]);
    },
  });

  const handleToggleExpertVisibility = async (user: AdminUser) => {
    try {
      await visibilityMutation.mutateAsync({
        userId: user.id,
        isHidden: !user.is_hidden,
      });
    } catch (error) {
      console.error('Error updating guide visibility', error);
      notify({ title: 'Could not update visibility', description: error instanceof Error ? error.message : 'Failed to update guide visibility', tone: 'error' });
    }
  };

  const handleDeleteUser = async (user: AdminUser) => {
    if (!(await confirm({ title: `Delete ${user.name || user.email}?`, description: 'This cannot be undone and may fail if the user has related records.', confirmLabel: 'Delete user', destructive: true }))) {
      return;
    }
    try {
      await deleteUserMutation.mutateAsync(user.id);
    } catch (error) {
      console.error('Error deleting user', error);
      notify({ title: 'Could not delete user', description: error instanceof Error ? error.message : 'Failed to delete user', tone: 'error' });
    }
  };

  const handleOpenAccountSwitch = (user: AdminUser) => {
    setActiveUser(user);
    setAccountSwitchOpen(true);
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="text-xl font-semibold text-gray-900 mb-2">{title}</h2>
      <p className="text-sm text-gray-600 mb-4">{description}</p>
      {isLoading ? (
        <p className="text-sm text-gray-600">Loading {role}s...</p>
      ) : users.length === 0 ? (
        <p className="text-sm text-gray-600">No {role}s found.</p>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {users.map((user) => (
              <div key={user.id} className="rounded-lg border border-gray-200 p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-gray-900">{user.name || 'Unnamed'}</p>
                      {role === 'expert' && <ExpertVisibilityBadge isHidden={user.is_hidden} />}
                    </div>
                    <p className="text-xs text-gray-500">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteUser(user)}
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/70"
                    disabled={deleteUserMutation.isPending}
                  >
                    Delete
                  </button>
                </div>
                {role === 'expert' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveUser(user);
                        setTrailManagerOpen(true);
                      }}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100 dark:hover:bg-emerald-950/70"
                    >
                      Manage trails
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleExpertVisibility(user)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                      disabled={visibilityMutation.isPending}
                    >
                      {user.is_hidden ? 'Show on guides page' : 'Hide from guides page'}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenAccountSwitch(user)}
                  className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-100 dark:hover:bg-indigo-950/70"
                >
                  Switch account…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveUser(user);
                    setPasswordDialogOpen(true);
                  }}
                  className="ml-2 mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-950/70"
                >
                  Password recovery…
                </button>
                {role === 'expert' &&
                  hasVerificationDetails({
                    yearsExperience: user.verification_years_experience,
                    certifications: user.verification_certifications,
                    guidingHistory: user.verification_guiding_history,
                    safetyTraining: user.verification_safety_training,
                    achievements: user.verification_achievements,
                    stravaUrl: user.verification_strava_url,
                    links: user.verification_links,
                  }) && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveUser(user);
                        setDetailsOpen(true);
                      }}
                      className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      View verification
                    </button>
                  )}
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs text-gray-600">
                  {role === 'expert' && (
                    <div className="col-span-2">
                      <p className="text-[11px] font-semibold uppercase text-gray-400">Local Partner</p>
                      <GuideOrganizations user={user} />
                    </div>
                  )}
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-gray-400">City</p>
                    <p>{user.city || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-gray-400">Phone</p>
                    <p>{user.phone || '—'}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[11px] font-semibold uppercase text-gray-400">Sports</p>
                    <p>
                      {(user.sports || []).length > 0
                        ? (user.sports || []).map((sport) => getSportLabel(sport)).join(', ')
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-gray-400">Joined</p>
                    <p>
                      <DateText value={user.created_at} pattern="PPP" />
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">{role === 'expert' ? 'Guide' : 'Participant'}</th>
                  {role === 'expert' && <th className="px-3 py-2">Local Partner</th>}
                  <th className="px-3 py-2">City</th>
                  <th className="px-3 py-2">Sports</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-3 py-2">Joined</th>
                  {role === 'expert' && <th className="px-3 py-2">Verification</th>}
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-t border-gray-200">
                    <td className="px-3 py-3 text-sm text-gray-900">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{user.name || 'Unnamed'}</span>
                        {role === 'expert' && <ExpertVisibilityBadge isHidden={user.is_hidden} />}
                      </div>
                      <div className="text-xs text-gray-500">{user.email}</div>
                    </td>
                    {role === 'expert' && (
                      <td className="px-3 py-3 align-top">
                        <GuideOrganizations user={user} />
                      </td>
                    )}
                    <td className="px-3 py-3 text-xs text-gray-600">
                      {user.city || '—'}
                    </td>
                    <td className="px-3 py-3 text-xs text-gray-600">
                      {(user.sports || []).length > 0
                        ? (user.sports || []).map((sport) => getSportLabel(sport)).join(', ')
                        : '—'}
                    </td>
                    <td className="px-3 py-3 text-xs text-gray-600">
                      {user.phone || '—'}
                    </td>
                    <td className="px-3 py-3 text-xs text-gray-500">
                      <DateText value={user.created_at} pattern="PPP" />
                    </td>
                    {role === 'expert' && (
                      <td className="px-3 py-3 text-xs text-gray-600">
                        {hasVerificationDetails({
                          yearsExperience: user.verification_years_experience,
                          certifications: user.verification_certifications,
                          guidingHistory: user.verification_guiding_history,
                          safetyTraining: user.verification_safety_training,
                          achievements: user.verification_achievements,
                          stravaUrl: user.verification_strava_url,
                          links: user.verification_links,
                        }) ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveUser(user);
                              setDetailsOpen(true);
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                          >
                            View
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    <td className="px-3 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveUser(user);
                            setPasswordDialogOpen(true);
                          }}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-950/70"
                        >
                          Password
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAccountSwitch(user)}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-100 dark:hover:bg-indigo-950/70"
                        >
                          Switch account
                        </button>
                        {role === 'expert' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveUser(user);
                                setTrailManagerOpen(true);
                              }}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100 dark:hover:bg-emerald-950/70"
                            >
                              Trails
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleExpertVisibility(user)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                              disabled={visibilityMutation.isPending}
                            >
                              {user.is_hidden ? 'Show' : 'Hide'}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(user)}
                          className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/70"
                          disabled={deleteUserMutation.isPending}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <AppDialog
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) setActiveUser(null);
        }}
        title="Guide verification details"
        description={activeUser?.name || activeUser?.email || undefined}
        maxWidthClassName="max-w-2xl"
      >
        <div className="mt-4">
          <VerificationDetailsContent
            yearsExperience={activeUser?.verification_years_experience}
            certifications={activeUser?.verification_certifications}
            guidingHistory={activeUser?.verification_guiding_history}
            safetyTraining={activeUser?.verification_safety_training}
            achievements={activeUser?.verification_achievements}
            stravaUrl={activeUser?.verification_strava_url}
            links={activeUser?.verification_links}
          />
        </div>
      </AppDialog>

      <ExpertTrailsManagerModal
        expert={activeUser}
        open={trailManagerOpen}
        onOpenChange={(open) => {
          setTrailManagerOpen(open);
          if (!open) setActiveUser(null);
        }}
      />
      <AccountSwitchDialog
        user={activeUser}
        open={accountSwitchOpen}
        onOpenChange={(open) => {
          setAccountSwitchOpen(open);
          if (!open) setActiveUser(null);
        }}
      />
      <AdminPasswordDialog
        user={activeUser}
        open={passwordDialogOpen}
        onOpenChange={(open) => {
          setPasswordDialogOpen(open);
          if (!open) setActiveUser(null);
        }}
      />
    </section>
  );
}
