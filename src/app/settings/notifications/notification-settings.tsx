'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/hooks/use-current-user';
import { enableBrowserPush } from '@/lib/enable-browser-push';
import { isNewTrailRegion, NEW_TRAIL_REGIONS, type NewTrailRegion } from '@/lib/new-trail-push-preferences';

type Preferences = { enabled: boolean; regions: NewTrailRegion[] };

async function loadPreferences(): Promise<Preferences> {
  const response = await fetch('/api/me/new-trail-push', { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load preferences.');
  return data;
}

function PreferencesForm({ initial, userId }: { initial: Preferences; userId: string }) {
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [regions, setRegions] = useState<NewTrailRegion[]>(initial.regions);
  const [allRegions, setAllRegions] = useState(initial.regions.length === 0);
  const [message, setMessage] = useState('');
  const [enablingDevice, setEnablingDevice] = useState(false);
  const save = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/me/new-trail-push', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, regions: allRegions ? [] : regions }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save preferences.');
      return data as Preferences;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['new-trail-push', userId], data);
      setMessage('Notification preferences saved.');
    },
    onError: (error) => setMessage(error.message),
  });

  async function enableDevice() {
    setEnablingDevice(true);
    setMessage('');
    try {
      await enableBrowserPush();
      setMessage('Push notifications are enabled on this device.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not enable push notifications.');
    } finally {
      setEnablingDevice(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <h2 className="text-lg font-bold">New trails</h2>
      <label className="flex items-center gap-3 text-sm font-semibold">
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="h-5 w-5 accent-emerald-700" />
        Send me new trail push alerts
      </label>
      {enabled && (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold">Regions</legend>
          <label className="flex items-center gap-3 text-sm">
            <input type="radio" name="region-mode" checked={allRegions} onChange={() => setAllRegions(true)} className="accent-emerald-700" />
            All regions
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="radio" name="region-mode" checked={!allRegions} onChange={() => setAllRegions(false)} className="accent-emerald-700" />
            Selected regions
          </label>
          {!allRegions && NEW_TRAIL_REGIONS.map((region) => (
            <label key={region.value} className="ml-6 flex items-center gap-3 text-sm">
              <input type="checkbox" checked={regions.includes(region.value)} onChange={(event) => {
                const value = event.target.value;
                if (!isNewTrailRegion(value)) return;
                setRegions((current) => event.target.checked
                  ? [...current, value]
                  : current.filter((item) => item !== value));
              }} value={region.value} className="accent-emerald-700" />
              {region.label}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={save.isPending || (enabled && !allRegions && regions.length === 0)} onClick={() => { setMessage(''); save.mutate(); }}
          className="min-h-11 rounded-full bg-emerald-700 px-5 text-sm font-semibold text-white disabled:opacity-60">
          {save.isPending ? 'Saving…' : 'Save preferences'}
        </button>
        <button type="button" disabled={enablingDevice} onClick={enableDevice}
          className="min-h-11 rounded-full border border-slate-300 px-5 text-sm font-semibold dark:border-slate-600">
          {enablingDevice ? 'Enabling…' : 'Enable push on this device'}
        </button>
      </div>
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  );
}

export default function NotificationSettings() {
  const { data: user, isLoading } = useCurrentUser();
  const preferences = useQuery({
    queryKey: ['new-trail-push', user?.id],
    queryFn: loadPreferences,
    enabled: Boolean(user?.id),
  });
  return (
    <div className="mx-auto max-w-2xl space-y-5 py-8 text-slate-900 dark:text-slate-100">
      <h1 className="text-3xl font-bold">Notification settings</h1>
      {isLoading ? <p>Loading…</p> : !user ? (
        <p><Link href="/login?next=%2Fsettings%2Fnotifications" className="font-semibold underline">Log in</Link> to manage notifications.</p>
      ) : preferences.isPending ? <p>Loading preferences…</p>
        : preferences.isError ? <p role="alert">{preferences.error.message}</p>
        : <PreferencesForm key={user.id} initial={preferences.data} userId={user.id} />}
    </div>
  );
}
