'use client';

import dynamic from 'next/dynamic';
import * as Dialog from '@radix-ui/react-dialog';
import * as Toast from '@radix-ui/react-toast';
import type { SportType, Trail, User } from '@/types';
import type { MapStyleMode } from '@/lib/map-styles';
import { getDifficultyLabel } from '@/services/constants/difficulty';
import EventForm from '@/components/feature-components/event-form/event-form';

const TrailsMapPreview = dynamic(() => import('./trails-map-preview'), {
  ssr: false,
  loading: () => (
    <div className="grid h-[calc(82vh-52px)] place-items-center px-4 text-center text-sm text-gray-300">
      Loading map...
    </div>
  ),
});

type TrailMapDialogProps = {
  open: boolean;
  trail: Trail | null;
  detail: Trail | undefined;
  loading: boolean;
  error: Error | null;
  mapStyle: string;
  mapStyleMode: MapStyleMode;
  onOpenChange: (open: boolean) => void;
  onRetry: () => void;
  onMapStyleModeChange: (mode: MapStyleMode) => void;
};

export function TrailMapDialog({
  open,
  trail,
  detail,
  loading,
  error,
  mapStyle,
  mapStyleMode,
  onOpenChange,
  onRetry,
  onMapStyleModeChange,
}: TrailMapDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 h-[82vh] w-[96vw] max-w-5xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-slate-950 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <Dialog.Title className="truncate pr-2 text-sm font-semibold text-white">
              {trail?.name || 'Trail map'}
            </Dialog.Title>
            <Dialog.Close className="rounded border border-white/20 px-3 py-1 text-xs text-white hover:bg-white/10">Close</Dialog.Close>
          </div>
          {loading ? (
            <MapMessage>Loading trail route...</MapMessage>
          ) : error ? (
            <MapMessage>
              <div className="space-y-3">
                <p>{error.message || 'Failed to load trail map.'}</p>
                <button type="button" onClick={onRetry} className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10">Retry map</button>
              </div>
            </MapMessage>
          ) : detail?.route_data?.coordinates?.length ? (
            <TrailsMapPreview trail={detail} mapStyle={mapStyle} mapStyleMode={mapStyleMode} onMapStyleModeChange={onMapStyleModeChange} />
          ) : (
            <MapMessage>No GPX route data available for this trail.</MapMessage>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function MapMessage({ children }: { children: React.ReactNode }) {
  return <div className="grid h-[calc(82vh-52px)] place-items-center px-4 text-center text-sm text-gray-300">{children}</div>;
}

type RandomTrailDialogProps = {
  open: boolean;
  trail: Trail | null;
  matchesCount: number;
  loading: boolean;
  error: string;
  onOpenChange: (open: boolean) => void;
  onShuffle: () => void;
  onOpenTrail: (trail: Trail) => void;
};

export function RandomTrailDialog({
  open,
  trail,
  matchesCount,
  loading,
  error,
  onOpenChange,
  onShuffle,
  onOpenTrail,
}: RandomTrailDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-emerald-200 bg-white p-5 shadow-2xl dark:border-emerald-900/70 dark:bg-slate-950 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Trail roulette</p>
              <Dialog.Title className="mt-1 text-xl font-black text-slate-950 dark:text-white">
                {trail ? 'Your next ride' : 'Find a trail to ride'}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {trail && matchesCount > 0
                  ? `${matchesCount} trail${matchesCount === 1 ? '' : 's'} match your current filters.`
                  : 'We’ll pick from trails that match the filters you’ve selected.'}
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close random trail picker" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-300 text-xl text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              ×
            </Dialog.Close>
          </div>

          {loading ? (
            <div className="mt-5 grid min-h-56 place-items-center rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/60 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
              <div role="status" aria-live="polite" className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                <span className="mx-auto mb-3 block h-6 w-6 animate-spin rounded-full border-2 border-emerald-300 border-t-emerald-700 dark:border-emerald-800 dark:border-t-emerald-300" />
                Shuffling your trail options…
              </div>
            </div>
          ) : error ? (
            <div role="status" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center text-sm font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
              {error}
            </div>
          ) : trail ? (
            <article className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="relative h-44 bg-gradient-to-br from-emerald-800 via-emerald-700 to-lime-600">
                {trail.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={trail.image_url} alt="" className="h-full w-full object-cover" />
                )}
                <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white backdrop-blur">
                  {getDifficultyLabel(trail.difficulty)}
                </span>
              </div>
              <div className="p-4">
                <h3 className="text-xl font-black text-slate-950 dark:text-white">{trail.name}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{trail.location}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {trail.distance_km != null && <span className="rounded-full bg-slate-100 px-3 py-1.5 dark:bg-slate-800">{trail.distance_km} km</span>}
                  {trail.elevation_gain_m != null && <span className="rounded-full bg-slate-100 px-3 py-1.5 dark:bg-slate-800">+{Math.round(trail.elevation_gain_m)} m climb</span>}
                  {trail.sport_type && <span className="rounded-full bg-slate-100 px-3 py-1.5 capitalize dark:bg-slate-800">{trail.sport_type.replaceAll('_', ' ')}</span>}
                </div>
              </div>
            </article>
          ) : null}

          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onShuffle} disabled={loading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-amber-300 px-5 text-sm font-bold text-amber-900 transition hover:bg-amber-50 disabled:cursor-wait disabled:opacity-60 dark:border-amber-800 dark:text-amber-100 dark:hover:bg-amber-950/40">
              Shuffle again
            </button>
            {trail && !loading && !error && (
              <button type="button" onClick={() => onOpenTrail(trail)} className="inline-flex min-h-11 items-center justify-center rounded-full bg-emerald-700 px-5 text-sm font-bold text-white transition hover:bg-emerald-800 dark:bg-lime-300 dark:text-emerald-950 dark:hover:bg-lime-200">
                Explore trail
              </button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type CreateTrailEventDialogProps = {
  open: boolean;
  trailId: string;
  sport: string;
  trail: Trail | null;
  user: User | null;
  onOpenChange: (open: boolean) => void;
  onCompleted: () => void;
};

export function CreateTrailEventDialog({
  open,
  trailId,
  sport,
  trail,
  user,
  onOpenChange,
  onCompleted,
}: CreateTrailEventDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 h-[88vh] w-[96vw] max-w-6xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <Dialog.Title className="truncate pr-2 text-sm font-semibold text-gray-900">Create event for selected trail</Dialog.Title>
            <Dialog.Close className="rounded border border-gray-300 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50">Close</Dialog.Close>
          </div>
          {trailId ? (
            <div className="h-[calc(88vh-52px)] overflow-y-auto p-4">
              <EventForm
                mode="create"
                lockTrailAndSport
                embedded
                initialUser={user}
                prefillTrailId={trailId}
                prefillTrail={trail}
                prefillSport={(sport || 'mtb') as SportType}
                onCompleted={onCompleted}
                onCancel={() => onOpenChange(false)}
              />
            </div>
          ) : (
            <div className="grid h-[calc(88vh-52px)] place-items-center text-sm text-gray-600">Select a trail to create an event.</div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function TrailsToast({
  open,
  title,
  description,
  onOpenChange,
}: {
  open: boolean;
  title: string;
  description: string;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Toast.Provider swipeDirection="right">
      <Toast.Root open={open} onOpenChange={onOpenChange} className="fixed bottom-4 right-4 z-50 w-[90vw] max-w-sm rounded-2xl border border-gray-200 bg-white p-4 shadow-lg">
        <Toast.Title className="text-sm font-semibold text-gray-900">{title}</Toast.Title>
        <Toast.Description className="mt-1 text-xs text-gray-600">{description}</Toast.Description>
      </Toast.Root>
      <Toast.Viewport className="fixed bottom-4 right-4 z-50" />
    </Toast.Provider>
  );
}
