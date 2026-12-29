import Link from 'next/link';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import type { OrganizationEvent } from './hooks/use-organization-detail';

function formatEventDate(value: string) {
  return new Intl.DateTimeFormat('en-NP', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export default function OrganizationEventsSection({ events }: { events: OrganizationEvent[] }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-950 dark:text-white">Upcoming rides and events</h2>
          <p className="mt-1 text-sm leading-6 text-gray-600 dark:text-slate-300">
            Events hosted by verified guides who are active members of this Local Partner.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {events.length}
        </span>
      </div>
      {events.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-5 dark:border-slate-700 dark:bg-slate-950/40">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">No upcoming rides are listed yet.</p>
          <p className="mt-1 text-sm leading-6 text-gray-600 dark:text-slate-300">
            Check back for new dates, or browse other upcoming rides and events.
          </p>
          <Link
            href="/events?upcoming=true"
            className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 dark:border-emerald-400 dark:text-emerald-200 dark:hover:bg-emerald-950/40"
          >
            Browse upcoming events
          </Link>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {events.map((event) => {
          const spacesLeft = Math.max(0, event.max_participants - event.current_participants);
          return (
            <article key={event.id} className="rounded-xl border border-gray-200 p-4 dark:border-slate-700 dark:bg-slate-950/40">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold text-gray-950 dark:text-white">{event.title}</h3>
                <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold capitalize text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                  {event.sport_type || 'Ride'}
                </span>
              </div>
              <div className="mt-3 space-y-2 text-sm text-gray-600 dark:text-slate-300">
                <p className="flex items-start gap-2">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                  <span>{formatEventDate(event.event_date)}</span>
                </p>
                {(event.trail_name || event.meeting_point || event.city) && (
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                    <span>{[event.trail_name, event.meeting_point, event.city].filter(Boolean).join(' · ')}</span>
                  </p>
                )}
                <p className="flex items-start gap-2">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                  <span>{spacesLeft > 0 ? `${spacesLeft} spaces available` : 'Ride is full'}</span>
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3">
                <span className="text-xs text-gray-500 dark:text-slate-400">
                  Hosted by {event.host_name || event.organizer_name || 'Local Partner guide'}
                </span>
                <Link
                  href={`/events/${event.id}`}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300"
                >
                  View event
                </Link>
              </div>
            </article>
          );
          })}
        </div>
      )}
    </section>
  );
}
