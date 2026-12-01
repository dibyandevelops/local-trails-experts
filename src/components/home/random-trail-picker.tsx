'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import type { Difficulty, Trail } from '@/types';
import { TRAIL_DIFFICULTY_OPTIONS } from '@/services/constants/difficulty';
import { TRAIL_SPORTS } from '@/services/constants/sports';
import { fetchTrailsPaginated } from '@/services/trails/trails.service';
import { RandomTrailDialog } from '@/components/feature-components/trails/trails-page-dialogs';
import type { RideProfile } from '@/components/feature-components/trails/trails-page-options';

const fieldClass = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white';

export default function RandomTrailPicker() {
  const router = useRouter();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('');
  const [sport, setSport] = useState('mtb');
  const [rideProfile, setRideProfile] = useState<RideProfile>('');
  const [location, setLocation] = useState('');
  const [trail, setTrail] = useState<Trail | null>(null);
  const [matchesCount, setMatchesCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const shuffleTrail = async () => {
    setFiltersOpen(false);
    setResultOpen(true);
    setLoading(true);
    setTrail(null);
    setError('');

    try {
      const result = await fetchTrailsPaginated({
        difficulty,
        sport,
        rideProfile,
        location: location.trim(),
        sort: 'random',
        randomSeed: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
        offset: 0,
        pageSize: 1,
      });
      setMatchesCount(result.pagination.total);
      if (!result.trails.length) {
        setError('No trails match those filters yet. Try a different combination.');
      } else {
        setTrail(result.trails[0]);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not pick a trail right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-emerald-950 dark:text-slate-100">
        <span className="font-medium text-emerald-950/75 dark:text-slate-300">Not sure where to ride?</span>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className="inline-flex min-h-9 items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 text-xs font-black text-amber-950 shadow-sm transition hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 dark:border-amber-700 dark:bg-amber-950/45 dark:text-amber-100 dark:hover:bg-amber-900/60"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 4h3v3M3 6h2.5c3.8 0 5.2 8 9 8H17M14 12l3 2-3 2M3 14h2.5c1.6 0 2.8-1.4 3.8-3M11 7c1-1.4 2-3 3.5-3H17M14 2l3 2-3 2" />
          </svg>
          Surprise me
        </button>
      </div>

      <Dialog.Root open={filtersOpen} onOpenChange={setFiltersOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-emerald-200 bg-white p-5 shadow-2xl dark:border-emerald-900/70 dark:bg-slate-950 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Trail roulette</p>
                <Dialog.Title className="mt-1 text-xl font-black text-slate-950 dark:text-white">What kind of ride sounds good?</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-slate-600 dark:text-slate-300">Choose a few filters, or leave them open to any trail.</Dialog.Description>
              </div>
              <Dialog.Close aria-label="Close trail filters" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-300 text-xl text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">×</Dialog.Close>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Difficulty
                <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty | '')} className={fieldClass}>
                  <option value="">Any difficulty</option>
                  {TRAIL_DIFFICULTY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Activity
                <select value={sport} onChange={(event) => setSport(event.target.value)} className={fieldClass}>
                  <option value="">Any activity</option>
                  {TRAIL_SPORTS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Ride length
                <select value={rideProfile} onChange={(event) => setRideProfile(event.target.value as RideProfile)} className={fieldClass}>
                  <option value="">Any length</option>
                  <option value="short">Short ride</option>
                  <option value="medium">Medium ride</option>
                  <option value="long">Long ride</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Area
                <input value={location} onChange={(event) => setLocation(event.target.value)} className={fieldClass} placeholder="e.g. Kathmandu" />
              </label>
            </div>
            <button type="button" onClick={() => void shuffleTrail()} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-emerald-700 px-5 text-sm font-bold text-white transition hover:bg-emerald-800 dark:bg-lime-300 dark:text-emerald-950 dark:hover:bg-lime-200">
              Shuffle trails
            </button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <RandomTrailDialog
        open={resultOpen}
        trail={trail}
        matchesCount={matchesCount}
        loading={loading}
        error={error}
        onOpenChange={setResultOpen}
        onShuffle={() => void shuffleTrail()}
        onOpenTrail={(selectedTrail) => router.push(`/trails/${selectedTrail.slug || selectedTrail.id}`)}
      />
    </>
  );
}
