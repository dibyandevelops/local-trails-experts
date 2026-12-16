'use client';

import { useRef, useState, useEffect, useMemo } from 'react';
import { Event, ExpertiseLevel, SportType, User } from '@/types';
import * as Dialog from '@radix-ui/react-dialog';
import * as Toast from '@radix-ui/react-toast';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCurrentUser } from '@/hooks/use-current-user';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  cancelEvent,
  fetchEvents,
  fetchVerifiedExperts,
  joinEvent,
  leaveEvent,
} from '@/services/events/events.service';
import { fetchMyParticipantEvents } from '@/services/participants/participants.service';
import { QUERY_KEYS } from '@/services/constants/query-keys';
import { useUiStore } from '@/stores/ui.store';
import { getSportLabel } from '@/services/constants/sports';
import { getDifficultyLabel } from '@/services/constants/difficulty';
import DateText from '@/components/ui/date-text';
import { useAppFeedback } from '@/components/app-feedback-provider';

const EMPTY_EVENTS: Event[] = [];
const isPastEvent = (eventDate: string) => new Date(eventDate).getTime() < Date.now();
type ParticipantBookingLite = {
  event_id: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded' | null;
};

export default function EventsPageClient() {
  const { confirm, notify } = useAppFeedback();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const eventsFilterDraft = useUiStore((state) => state.eventsFilterDraft);
  const setEventsFilterDraft = useUiStore((state) => state.setEventsFilterDraft);
  const joinEventModalOpen = useUiStore((state) => state.joinEventModalOpen);
  const setJoinEventModalOpen = useUiStore((state) => state.setJoinEventModalOpen);
  const [joinedEventIds, setJoinedEventIds] = useState<Set<string>>(new Set());
  const [joinTarget, setJoinTarget] = useState<Event | null>(null);
  const [riskAcknowledged, setRiskAcknowledged] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const lastSyncedQuery = useRef<string>('');
  const [filtersReady, setFiltersReady] = useState(false);
  const { data: currentUser = null } = useCurrentUser();

  const selectedExpertise = eventsFilterDraft.expertise;
  const userExpertise = eventsFilterDraft.userExpertise;
  const showOnlyUpcoming = eventsFilterDraft.showUpcoming;
  const selectedCity = eventsFilterDraft.city;
  const selectedSport = eventsFilterDraft.sport;
  const selectedExpert = eventsFilterDraft.expert;

  useEffect(() => {
    const query = searchParams.toString();
    if (query === lastSyncedQuery.current) {
      if (!filtersReady) {
        setFiltersReady(true);
      }
      return;
    }

    const expertFromQuery = searchParams.get('expert');
    const cityFromQuery = searchParams.get('city');
    const sportFromQuery = searchParams.get('sport');
    const expertiseFromQuery = searchParams.get('expertise');
    const upcomingFromQuery = searchParams.get('upcoming');

    const patch: Partial<typeof eventsFilterDraft> = {};
    if (expertFromQuery !== null && expertFromQuery !== selectedExpert) {
      patch.expert = expertFromQuery;
    }
    if (cityFromQuery !== null && cityFromQuery !== selectedCity) {
      patch.city = cityFromQuery;
    }
    if (sportFromQuery !== null && sportFromQuery !== selectedSport) {
      patch.sport = sportFromQuery as SportType | '';
    }
    if (
      expertiseFromQuery !== null &&
      expertiseFromQuery !== selectedExpertise
    ) {
      patch.expertise = expertiseFromQuery as ExpertiseLevel | '';
    }
    if (upcomingFromQuery !== null) {
      const parsedUpcoming = upcomingFromQuery === 'true';
      if (parsedUpcoming !== showOnlyUpcoming) {
        patch.showUpcoming = parsedUpcoming;
      }
    }
    if (Object.keys(patch).length > 0) {
      setEventsFilterDraft(patch);
    }

    lastSyncedQuery.current = query;
    setFiltersReady(true);
  }, [
    searchParams,
    filtersReady,
    selectedExpert,
    selectedCity,
    selectedSport,
    selectedExpertise,
    showOnlyUpcoming,
    eventsFilterDraft,
    setEventsFilterDraft,
  ]);

  useEffect(() => {
    if (!filtersReady) return;
    const params = new URLSearchParams();
    if (selectedExpert) params.set('expert', selectedExpert);
    if (selectedCity) params.set('city', selectedCity);
    if (selectedSport) params.set('sport', selectedSport);
    if (selectedExpertise) params.set('expertise', selectedExpertise);
    if (showOnlyUpcoming) params.set('upcoming', 'true');

    const query = params.toString();
    if (query === lastSyncedQuery.current) {
      return;
    }
    const nextUrl = query ? `/events?${query}` : '/events';
    lastSyncedQuery.current = query;
    router.replace(nextUrl);
  }, [
    filtersReady,
    selectedExpert,
    selectedCity,
    selectedSport,
    selectedExpertise,
    showOnlyUpcoming,
    router,
  ]);

  const { data: events = [], isLoading: loading } = useQuery<Event[]>({
    queryKey: QUERY_KEYS.events.list({
      expertise: selectedExpertise,
      city: selectedCity,
      sport: selectedSport,
      expert: selectedExpert,
      upcoming: showOnlyUpcoming,
    }),
    queryFn: ({ signal }) =>
      fetchEvents(
        {
          expertise: selectedExpertise,
          city: selectedCity,
          sport: selectedSport,
          expert: selectedExpert,
          upcoming: showOnlyUpcoming,
        },
        signal
      ),
    enabled: filtersReady,
  });

  const { data: experts = [] } = useQuery<User[]>({
    queryKey: QUERY_KEYS.experts.verified,
    queryFn: ({ signal }) => fetchVerifiedExperts(signal),
    refetchInterval: 30000,
  });

  const { data: catalogEvents = [] } = useQuery<Event[]>({
    queryKey: QUERY_KEYS.events.list({ upcoming: showOnlyUpcoming }),
    queryFn: ({ signal }) => fetchEvents({ upcoming: showOnlyUpcoming }, signal),
    refetchInterval: 30000,
  });

  const { data: joinedEventsData } = useQuery<Event[]>({
    queryKey: QUERY_KEYS.events.joinedByParticipant,
    queryFn: ({ signal }) => fetchMyParticipantEvents(signal),
    enabled: currentUser?.role === 'participant',
  });
  const joinedEvents = joinedEventsData ?? EMPTY_EVENTS;
  const { data: myBookings = [] } = useQuery<ParticipantBookingLite[]>({
    queryKey: ['participant-bookings-events-page'],
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/bookings/me', { signal, cache: 'no-store' });
      if (!response.ok) return [];
      const data = await response.json().catch(() => ({}));
      return data.bookings || [];
    },
    enabled: currentUser?.role === 'participant',
    refetchInterval: 30000,
  });
  const paidEventIds = useMemo(
    () =>
      new Set(
        myBookings
          .filter((booking) => booking.status !== 'cancelled' && booking.payment_status === 'paid')
          .map((booking) => booking.event_id)
      ),
    [myBookings]
  );

  useEffect(() => {
    if (currentUser?.role !== 'participant') {
      setJoinedEventIds((prev) => (prev.size === 0 ? prev : new Set<string>()));
      return;
    }
    const next = new Set(joinedEvents.map((evt) => evt.id));
    setJoinedEventIds((prev) => {
      if (prev.size === next.size) {
        const same = Array.from(next).every((id) => prev.has(id));
        if (same) return prev;
      }
      return next;
    });
  }, [currentUser, joinedEvents]);

  const joinMutation = useMutation({
    mutationFn: (payload: { eventId: string; data: { participant_name: string; participant_email: string; phone?: string; expertise_level: ExpertiseLevel } }) =>
      joinEvent(payload.eventId, payload.data),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.events.list() }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.events.joinedByParticipant }),
        queryClient.invalidateQueries({ queryKey: ['participant-bookings-events-page'] }),
      ]);
    },
  });

  const leaveMutation = useMutation({
    mutationFn: (eventId: string) => leaveEvent(eventId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.events.list() }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.events.joinedByParticipant }),
        queryClient.invalidateQueries({ queryKey: ['participant-bookings-events-page'] }),
      ]);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (eventId: string) => cancelEvent(eventId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });

  const handleJoinEvent = (eventData: Event) => {
    if (isPastEvent(eventData.event_date)) {
      return;
    }
    if (!currentUser) {
      const next =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : '/events';
      window.dispatchEvent(
        new CustomEvent('open-register', {
          detail: {
            message: 'Create a participant account to join events.',
            next,
          },
        })
      );
      return;
    }
    setJoinTarget(eventData);
    setRiskAcknowledged(false);
    setJoinEventModalOpen(true);
  };

  const confirmJoin = async () => {
    if (!joinTarget || !currentUser) return;
    try {
      await joinMutation.mutateAsync({
        eventId: joinTarget.id,
        data: {
          participant_name: currentUser.name || 'Participant',
          participant_email: currentUser.email,
          phone: currentUser.phone || undefined,
          expertise_level: userExpertise,
        },
      });
      setJoinTarget(null);
      setJoinEventModalOpen(false);
      setToastOpen(true);
      setJoinedEventIds((prev) => new Set(prev).add(joinTarget.id));
    } catch (error) {
      notify({ title: 'Could not join event', description: error instanceof Error ? error.message : 'Failed to join event', tone: 'error' });
    }
  };

  const handleLeaveEvent = async (eventId: string) => {
    if (!currentUser) return;
    const confirmed = await confirm({ title: 'Leave this event?', description: 'You might lose your spot.', confirmLabel: 'Leave event', destructive: true });
    if (!confirmed) return;
    try {
      await leaveMutation.mutateAsync(eventId);
      setJoinedEventIds((prev) => {
        const next = new Set(prev);
        next.delete(eventId);
        return next;
      });
    } catch (error) {
      notify({ title: 'Could not leave event', description: error instanceof Error ? error.message : 'Failed to leave event', tone: 'error' });
    }
  };

  const handleCancelEvent = async (eventId: string) => {
    const confirmed = await confirm({ title: 'Cancel this event?', description: 'This cancels the event for everyone and cannot be undone.', confirmLabel: 'Cancel event', destructive: true });
    if (!confirmed) return;
    try {
      await cancelMutation.mutateAsync(eventId);
    } catch (error) {
      notify({ title: 'Could not cancel event', description: error instanceof Error ? error.message : 'Failed to cancel event', tone: 'error' });
    }
  };

  const expertiseLevels: ExpertiseLevel[] = ['beginner', 'intermediate', 'advanced', 'expert'];
  const sportTypes = useMemo(() => {
    const set = new Set<SportType>();
    for (const event of catalogEvents) {
      if (event.sport_type) set.add(event.sport_type);
    }
    return Array.from(set)
      .sort((a, b) => getSportLabel(a).localeCompare(getSportLabel(b)))
      .map((sport) => ({
        value: sport,
        label: getSportLabel(sport),
      }));
  }, [catalogEvents]);

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const event of catalogEvents) {
      const city = (event.city || '').trim();
      if (city) set.add(city);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalogEvents]);

  const eventsByExpertise = expertiseLevels.reduce((acc, level) => {
    acc[level] = events.filter((event) => event.required_expertise === level);
    return acc;
  }, {} as Record<ExpertiseLevel, Event[]>);
  const activeFilterCount = [
    selectedExpertise,
    selectedCity.trim(),
    selectedSport,
    selectedExpert,
    showOnlyUpcoming ? 'upcoming' : '',
  ].filter(Boolean).length;
  const controlClass =
    'min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:ring-emerald-950';
  const labelClass = 'mb-1 block text-sm font-bold text-gray-800 dark:text-slate-100';

  return (
    <div className="space-y-6 pb-6">
      <section className="relative overflow-hidden rounded-[2rem] border border-hero-border/70 bg-gradient-to-br from-hero-from via-hero-via to-hero-to px-5 py-7 shadow-sm dark:border-emerald-800/60 dark:from-slate-950 dark:via-emerald-950/45 dark:to-lime-950/25 md:px-8 md:py-9">
        <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-hero-glow/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 h-40 w-40 rounded-full bg-hero-glow/30 blur-3xl" />
        <div className="relative max-w-3xl">
          <div className="mb-3 flex flex-wrap gap-2">
            <span className="rounded-full border border-hero-border/80 bg-hero-pill/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-hero-pill-text">
              Events
            </span>
            <span className="rounded-full border border-hero-border/80 bg-hero-pill/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-hero-pill-text">
              Nepal
            </span>
          </div>
          <h1 className="text-balance text-3xl font-black leading-tight text-gray-950 dark:text-gray-100 sm:text-5xl">
            Find the next local ride or training.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-gray-600 dark:text-gray-300 md:text-base">
            Browse upcoming rides, trainings, and community sessions. Filter by sport, city, expertise, or guide host.
          </p>
        </div>
      </section>

      <div className="rounded-3xl border border-emerald-200/70 bg-white/90 p-4 shadow-sm dark:border-emerald-900/60 dark:bg-slate-950/70 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
              Filter events
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              {activeFilterCount > 0
                ? `${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}`
                : 'Showing the full event catalog'}
            </p>
          </div>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() =>
                setEventsFilterDraft({
                  expertise: '',
                  city: '',
                  sport: '',
                  expert: '',
                  showUpcoming: false,
                })
              }
              className="rounded-full border border-gray-300 px-3 py-1.5 text-xs font-bold text-gray-700 transition hover:bg-gray-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
            >
              Clear filters
            </button>
          )}
        </div>
        {sportTypes.length > 0 && (
          <div className="mb-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-gray-600 dark:text-slate-300">
              Quick filter by sport
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setEventsFilterDraft({ sport: '' })}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  !selectedSport
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                All
              </button>
              {sportTypes.map((sport: { value: SportType; label: string }) => {
                const active = selectedSport === sport.value;
                return (
                  <button
                    key={sport.value}
                    type="button"
                    onClick={() => setEventsFilterDraft({ sport: sport.value })}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {sport.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-4">
          <div>
            <label className={labelClass}>Your Expertise Level</label>
            <select
              value={userExpertise}
              onChange={(e) =>
                setEventsFilterDraft({
                  userExpertise: e.target.value as ExpertiseLevel,
                })
              }
              className={controlClass}
            >
              {expertiseLevels.map((level) => (
                <option key={level} value={level}>
                  {level.charAt(0).toUpperCase() + level.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Filter by Expertise</label>
            <select
              value={selectedExpertise}
              onChange={(e) =>
                setEventsFilterDraft({
                  expertise: e.target.value as ExpertiseLevel | '',
                })
              }
              className={controlClass}
            >
              <option value="">All Levels</option>
              {expertiseLevels.map((level) => (
                <option key={level} value={level}>
                  {level.charAt(0).toUpperCase() + level.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>City</label>
            <input
              list="events-city-options"
              type="text"
              value={selectedCity}
              onChange={(e) => setEventsFilterDraft({ city: e.target.value })}
              className={controlClass}
              placeholder="Kathmandu, Pokhara..."
            />
            <datalist id="events-city-options">
              {cityOptions.map((city: string) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </div>
          <div className="flex items-end rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 dark:border-emerald-900/60 dark:bg-emerald-950/35">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={showOnlyUpcoming}
                onChange={(e) =>
                  setEventsFilterDraft({ showUpcoming: e.target.checked })
                }
                className="mr-2"
              />
              <span className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                Show only upcoming events
              </span>
            </label>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className={labelClass}>Sport Type</label>
            <select
              value={selectedSport}
              onChange={(e) =>
                setEventsFilterDraft({ sport: e.target.value as SportType | '' })
              }
              className={controlClass}
            >
              <option value="">All Sports</option>
              {sportTypes.map((sport: { value: SportType; label: string }) => (
                <option key={sport.value} value={sport.value}>
                  {sport.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Guide</label>
            <select
              value={selectedExpert}
              onChange={(e) => setEventsFilterDraft({ expert: e.target.value })}
              className={controlClass}
            >
              <option value="">All guides</option>
              {experts.map((expert) => (
                <option key={expert.id} value={expert.id}>
                  {expert.name || expert.email}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <EventsGridSkeleton />
      ) : (
        <>
          {selectedExpertise ? (
            <div>
              <h2 className="mb-5 text-2xl font-black capitalize text-gray-950 dark:text-white">
                {selectedExpertise} Events
              </h2>
              {events.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-emerald-300 bg-emerald-50/70 px-5 py-12 text-center dark:border-emerald-900/70 dark:bg-emerald-950/20">
                  <p className="text-lg font-black text-gray-950 dark:text-white">No events found</p>
                  <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">
                    Try another expertise level or clear filters.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {events.map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onJoin={() => handleJoinEvent(event)}
                      onEdit={() => router.push(`/events/create?mode=edit&id=${event.id}`)}
                      onLeave={() => handleLeaveEvent(event.id)}
                      onCancel={() => handleCancelEvent(event.id)}
                      canJoin={
                        !isPastEvent(event.event_date) &&
                        event.current_participants < event.max_participants &&
                        !joinedEventIds.has(event.id)
                      }
                      isPastEvent={isPastEvent(event.event_date)}
                      hasJoined={joinedEventIds.has(event.id)}
                      isAdminOrExpert={
                        currentUser?.role === 'admin' ||
                        currentUser?.role === 'expert'
                      }
                      canEdit={
                        currentUser?.role === 'expert' &&
                        currentUser?.id === event.host_user_id
                      }
                      canConfirmPayment={
                        joinedEventIds.has(event.id) &&
                        !isPastEvent(event.event_date) &&
                        Number(event.price_npr || 0) > 0 &&
                        !paidEventIds.has(event.id)
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8 sm:space-y-10">
              {expertiseLevels.map((level) => {
                const levelEvents = eventsByExpertise[level];
                if (levelEvents.length === 0) return null;

                return (
                  <section key={level} className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-2 border-b border-emerald-200 pb-3 dark:border-emerald-900/60">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                          {level}
                        </p>
                        <h2 className="mt-1 text-2xl font-black capitalize text-gray-950 dark:text-white">
                          {level} Events
                        </h2>
                      </div>
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
                        {levelEvents.length} event{levelEvents.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                      {levelEvents.map((event) => (
                        <EventCard
                          key={event.id}
                          event={event}
                          onJoin={() => handleJoinEvent(event)}
                          onEdit={() => router.push(`/events/create?mode=edit&id=${event.id}`)}
                          onLeave={() => handleLeaveEvent(event.id)}
                          onCancel={() => handleCancelEvent(event.id)}
                          canJoin={
                            !isPastEvent(event.event_date) &&
                            event.current_participants < event.max_participants &&
                            !joinedEventIds.has(event.id)
                          }
                          isPastEvent={isPastEvent(event.event_date)}
                          hasJoined={joinedEventIds.has(event.id)}
                          isAdminOrExpert={
                            currentUser?.role === 'admin' ||
                            currentUser?.role === 'expert'
                          }
                          canEdit={
                            currentUser?.role === 'expert' &&
                            currentUser?.id === event.host_user_id
                          }
                          canConfirmPayment={
                            joinedEventIds.has(event.id) &&
                            !isPastEvent(event.event_date) &&
                            Number(event.price_npr || 0) > 0 &&
                            !paidEventIds.has(event.id)
                          }
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
              {events.length === 0 && (
                <div className="rounded-3xl border border-dashed border-emerald-300 bg-emerald-50/70 px-5 py-12 text-center dark:border-emerald-900/70 dark:bg-emerald-950/20">
                  <p className="text-lg font-black text-gray-950 dark:text-white">No events found</p>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-600 dark:text-slate-300">
                    Try clearing filters or choosing a broader city/activity.
                  </p>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <Dialog.Root
        open={joinEventModalOpen && Boolean(joinTarget)}
        onOpenChange={(open) => {
          setJoinEventModalOpen(open);
          if (!open) {
            setJoinTarget(null);
            setRiskAcknowledged(false);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 w-[90vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-gray-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <Dialog.Title className="text-lg font-black text-gray-950 dark:text-white">
              Confirm your spot
            </Dialog.Title>
            {joinTarget && (
              <div className="mt-3 space-y-3 text-sm text-gray-700 dark:text-slate-300">
                <p className="font-bold text-gray-950 dark:text-white">{joinTarget.title}</p>
                <p>
                  <DateText value={joinTarget.event_date} pattern="PPP p" />
                  {joinTarget.city ? ` • ${joinTarget.city}` : ''}
                </p>
                <p>
                  <span className="font-semibold">Price:</span>{' '}
                  {joinTarget.price_npr && joinTarget.price_npr > 0
                    ? `NPR ${joinTarget.price_npr}`
                    : 'Free'}
                </p>
                {joinTarget.trail && (
                  <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="font-semibold text-gray-900 dark:text-white">
                      Trail: {joinTarget.trail.name}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-slate-300">
                      {joinTarget.trail.location}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-slate-300">
                      {joinTarget.trail.distance_km
                        ? `${joinTarget.trail.distance_km} km`
                        : ''}
                      {joinTarget.trail.elevation_gain_m
                        ? ` • ${joinTarget.trail.elevation_gain_m}m elevation`
                        : ''}
                    </p>
                  </div>
                )}
                {joinTarget.meeting_point && (
                  <p>
                    <span className="font-semibold">Meeting point:</span>{' '}
                    {joinTarget.meeting_point}
                  </p>
                )}
                {joinTarget.meeting_point && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                      joinTarget.meeting_point
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center rounded-xl border border-emerald-600 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-200 dark:hover:bg-emerald-950/40"
                  >
                    Open in Google Maps
                  </a>
                )}
                {joinTarget.difficulty && (
                  <p>
                    <span className="font-semibold">Difficulty:</span>{' '}
                    {joinTarget.difficulty}
                  </p>
                )}
                <div className="rounded-2xl border border-amber-100 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
                  <p className="font-semibold mb-1">Rules & checklist</p>
                  <ul className="space-y-1">
                    <li>• Wear a helmet at all times</li>
                    <li>• Carry a water bottle</li>
                    <li>• Be on time at the meeting point</li>
                    <li>• Follow the guide’s instructions</li>
                  </ul>
                </div>
                <label className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
                  <input
                    type="checkbox"
                    checked={riskAcknowledged}
                    onChange={(event) => setRiskAcknowledged(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-emerald-300 text-emerald-700 focus:ring-emerald-500"
                  />
                  <span>
                    I acknowledge the activity carries risk and I will follow the guide’s
                    safety instructions.
                  </span>
                </label>
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="button"
                onClick={confirmJoin}
                disabled={joinMutation.isPending || !riskAcknowledged}
                className="rounded-xl bg-green-700 px-4 py-2 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-60"
              >
                {joinMutation.isPending ? 'Joining...' : 'Confirm & Join'}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Toast.Provider swipeDirection="right">
        <Toast.Root
          open={toastOpen}
          onOpenChange={setToastOpen}
          className="fixed bottom-4 right-4 w-[90vw] max-w-sm rounded-2xl border border-gray-200 bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-950"
        >
          <Toast.Title className="text-sm font-bold text-gray-950 dark:text-white">
            You are in!
          </Toast.Title>
          <Toast.Description className="mt-1 text-xs text-gray-600 dark:text-slate-300">
            Your spot has been confirmed. See you at the trail.
          </Toast.Description>
        </Toast.Root>
        <Toast.Viewport className="fixed bottom-4 right-4 z-50" />
      </Toast.Provider>
    </div>
  );
}

function EventCard({
  event,
  onJoin,
  onEdit,
  onLeave,
  onCancel,
  canJoin,
  isPastEvent,
  hasJoined,
  isAdminOrExpert,
  canEdit,
  canConfirmPayment,
}: {
  event: Event;
  onJoin: () => void;
  onEdit: () => void;
  onLeave: () => void;
  onCancel: () => void;
  canJoin: boolean;
  isPastEvent: boolean;
  hasJoined: boolean;
  isAdminOrExpert: boolean;
  canEdit: boolean;
  canConfirmPayment: boolean;
}) {
  const descriptionSections = (event.description || '')
    .split('\n\n')
    .map((section) => section.trim())
    .filter(Boolean);

  return (
    <Link
      href={`/events/${event.id}`}
      className="group block overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-xl dark:border-emerald-900/50 dark:bg-slate-950/70 dark:hover:border-emerald-700"
    >
      <div className="border-b border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-sky-50 px-4 py-3 dark:border-emerald-900/60 dark:from-emerald-950/40 dark:via-slate-950/30 dark:to-sky-950/30 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {event.sport_type && (
              <span className="rounded-full border border-emerald-300/90 bg-emerald-100/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-900 dark:border-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-100">
                {getSportLabel(event.sport_type)}
              </span>
            )}
            <span className="rounded-full border border-sky-300/90 bg-sky-100/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-sky-900 dark:border-sky-800 dark:bg-sky-900/50 dark:text-sky-100">
              {event.required_expertise}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {hasJoined && (
              <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                You&apos;re in
              </span>
            )}
            <span className="rounded-full border border-amber-300/90 bg-amber-100/90 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-900/60 dark:text-amber-100">
              {event.price_npr && event.price_npr > 0 ? `NPR ${event.price_npr}` : 'Free'}
            </span>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-black text-gray-950 transition-colors group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-300">
              {event.title}
            </h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
              <DateText value={event.event_date} pattern="PPP p" />
              {event.city ? ` • ${event.city}` : ''}
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200">
            {event.current_participants}/{event.max_participants} joined
          </span>
        </div>

        {descriptionSections.length > 0 && (
          <p className="mb-4 line-clamp-3 whitespace-pre-line text-sm leading-6 text-gray-700 dark:text-slate-200">
            {descriptionSections[0]}
          </p>
        )}

        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {event.difficulty && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Difficulty
              </p>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {getDifficultyLabel(event.difficulty)}
              </p>
            </div>
          )}
          {event.trail?.distance_km ? (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 px-3 py-2 dark:border-blue-900/60 dark:bg-blue-950/40">
              <p className="text-[10px] uppercase tracking-wide text-blue-600 dark:text-blue-300">
                Distance
              </p>
              <p className="text-xs font-semibold text-blue-900 dark:text-blue-100">
                {event.trail.distance_km} km
              </p>
            </div>
          ) : null}
          {event.trail?.elevation_gain_m ? (
            <div className="rounded-2xl border border-violet-200 bg-violet-50 px-3 py-2 dark:border-violet-900/60 dark:bg-violet-950/40">
              <p className="text-[10px] uppercase tracking-wide text-violet-600 dark:text-violet-300">
                Elevation
              </p>
              <p className="text-xs font-semibold text-violet-900 dark:text-violet-100">
                {event.trail.elevation_gain_m} m
              </p>
            </div>
          ) : null}
        </div>

        {event.trail && (
          <div className="mb-4 rounded-2xl border border-gray-200 bg-gray-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{event.trail.name}</p>
            <p className="text-xs text-gray-600 dark:text-slate-300">{event.trail.location}</p>
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-slate-300">
          {event.organizer_name && <p>Guide: {event.organizer_name}</p>}
          {event.organizer_phone && <p>Phone: {event.organizer_phone}</p>}
          {event.meeting_point && <p className="truncate">Meet: {event.meeting_point}</p>}
        </div>

        <div
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
        >
          {canEdit ? (
            <button
              onClick={onEdit}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-700"
            >
              Edit Event
            </button>
          ) : (
            <button
              onClick={onJoin}
              disabled={!canJoin}
              className={`rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
                canJoin
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'cursor-not-allowed bg-gray-300 text-gray-500 dark:bg-slate-700 dark:text-slate-400'
              }`}
            >
              {hasJoined ? 'Joined' : canJoin ? 'Join Event' : isPastEvent ? 'Event Ended' : 'Event Full'}
            </button>
          )}
          {hasJoined && (
            <button
              onClick={onLeave}
              className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900/60"
            >
              Leave
            </button>
          )}
          {canConfirmPayment && (
            <button
              onClick={() => window.location.assign(`/events/${event.id}?pay=1`)}
              className="rounded-xl border border-emerald-300 px-4 py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-200 dark:hover:bg-emerald-900/40"
            >
              Confirm Payment
            </button>
          )}
          {isAdminOrExpert && (
            <button
              onClick={onCancel}
              className="rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
            >
              Cancel Event
            </button>
          )}
        </div>
      </div>
    </Link>
  );
}

function EventsGridSkeleton() {
  return (
    <div className="grid animate-pulse grid-cols-1 gap-5 md:grid-cols-2">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={`event-skeleton-${index}`}
          className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/60"
        >
          <div className="mb-3 h-6 w-2/3 rounded bg-gray-200 dark:bg-slate-800" />
          <div className="mb-4 h-4 w-1/3 rounded bg-gray-200 dark:bg-slate-800" />
          <div className="mb-3 space-y-2">
            <div className="h-4 w-full rounded bg-gray-200 dark:bg-slate-800" />
            <div className="h-4 w-5/6 rounded bg-gray-200 dark:bg-slate-800" />
            <div className="h-4 w-4/6 rounded bg-gray-200 dark:bg-slate-800" />
          </div>
          <div className="mb-4 h-20 rounded-lg bg-gray-200 dark:bg-slate-800" />
          <div className="h-10 w-full rounded bg-gray-200 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}
