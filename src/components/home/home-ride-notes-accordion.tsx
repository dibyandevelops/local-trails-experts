'use client';

import { useState } from 'react';
import Link from 'next/link';

type HomeRideNotePreview = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  cover_image_url: string | null;
  category: 'trail_guide' | 'expert_note' | 'ride_report' | 'safety' | 'trail_work' | 'ride_note';
  trail_name: string | null;
  expert_name: string | null;
};

function getRideNoteDescription(summary: string) {
  const source = summary.replace(/\s+/g, ' ').trim();
  if (source.length <= 120) return source;
  return `${source.slice(0, 117).replace(/\s+\S*$/, '')}...`;
}

function getCategoryLabel(category: HomeRideNotePreview['category']) {
  if (category === 'trail_guide') return 'Trail guide';
  if (category === 'safety') return 'Safety';
  if (category === 'expert_note') return 'Guide note';
  return 'Ride note';
}

export default function HomeRideNotesAccordion() {
  const [notes, setNotes] = useState<HomeRideNotePreview[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleToggle = async (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (!event.currentTarget.open || notes !== null || isLoading) return;

    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/ride-notes/previews');
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Failed to load featured ride notes.');
      setNotes(Array.isArray(data?.notes) ? data.notes : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to load featured ride notes.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-5xl px-4 pt-10 md:px-8 md:pt-12" aria-label="Community ride notes">
      <details
        onToggle={handleToggle}
        className="group overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950"
      >
        <summary
          aria-controls="featured-ride-notes-content"
          className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 outline-none transition-colors hover:bg-emerald-50/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 dark:hover:bg-slate-900/60 dark:focus-visible:ring-lime-300 [&::-webkit-details-marker]:hidden md:p-6"
        >
          <span>
            <span className="block text-xs font-black uppercase tracking-[0.18em] text-emerald-800 dark:text-lime-300">
              Community Journal
            </span>
            <h2 className="mt-1 text-left text-2xl font-black tracking-[-0.03em] text-emerald-950 dark:text-white md:text-3xl">
              Featured Ride Notes &amp; Guides
            </h2>
            <span className="mt-1 block text-sm text-gray-600 dark:text-slate-400">
              Open to browse recent notes from local riders and guides.
            </span>
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            className="h-5 w-5 shrink-0 text-emerald-700 transition-transform group-open:rotate-180 dark:text-lime-200 motion-reduce:transition-none"
          >
            <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>

        <div id="featured-ride-notes-content" className="border-t border-emerald-100 px-5 pb-5 pt-4 dark:border-slate-800 md:px-6 md:pb-6">
          <div className="mb-3 flex justify-end">
            <Link
              href="/ride-notes"
              className="inline-flex min-h-10 items-center gap-1 text-sm font-black text-emerald-800 underline decoration-2 underline-offset-4 transition hover:text-emerald-600 dark:text-lime-200 dark:hover:text-lime-100"
            >
              Browse all ride notes <span aria-hidden="true">→</span>
            </Link>
          </div>

          {isLoading && <p role="status" className="py-5 text-sm text-gray-600 dark:text-slate-300">Loading ride notes…</p>}
          {error && <p role="alert" className="py-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
          {notes?.length === 0 && !isLoading && (
            <p className="py-4 text-sm text-gray-600 dark:text-slate-300">There are no published ride notes yet.</p>
          )}

          {notes && notes.length > 0 && (
            <div className="flex flex-col gap-3">
              {notes.map((note) => (
                <article key={note.id}>
                  <Link
                    href={`/ride-notes/${note.slug}`}
                    className="group/note flex items-center gap-3 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none dark:focus-visible:ring-lime-300 sm:gap-5 sm:py-4"
                  >
                    {note.cover_image_url && (
                      <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-emerald-950/5 sm:h-24 sm:w-36">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={note.cover_image_url}
                          alt=""
                          width={320}
                          height={240}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition duration-300 group-hover/note:scale-105 motion-reduce:transition-none"
                        />
                      </div>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-700 dark:text-lime-300">
                        <span>{getCategoryLabel(note.category)}</span>
                        {note.trail_name && <span className="text-gray-500 dark:text-slate-400">· {note.trail_name}</span>}
                      </span>
                      <span className="mt-1 block line-clamp-2 text-base font-bold leading-snug text-gray-950 transition-colors group-hover/note:text-emerald-800 dark:text-white dark:group-hover/note:text-lime-200 sm:text-lg">
                        {note.title}
                      </span>
                      <span className="mt-1.5 line-clamp-2 block text-xs leading-5 text-gray-600 dark:text-slate-400">
                        {getRideNoteDescription(note.summary)}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-medium text-gray-500 dark:text-slate-500">
                        <span>{note.expert_name ? `By ${note.expert_name}` : 'Local guide'}</span>
                        <span className="shrink-0 font-bold text-emerald-800 group-hover/note:underline dark:text-lime-300">
                          Read more <span aria-hidden="true">→</span>
                        </span>
                      </span>
                    </span>
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
