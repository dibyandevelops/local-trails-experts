'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CommunityEventForm from '@/components/feature-components/community-event-form/community-event-form';
import { useCurrentUser } from '@/hooks/use-current-user';
import { COMMUNITY_NAME } from '@/lib/branding';

export default function CreateCommunityEventPage() {
  const router = useRouter();
  const { data: user = null, isLoading } = useCurrentUser();
  const canCreate = user?.role === 'admin' || (user?.role === 'expert' && user.is_verified_expert);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
      <Link href="/events" className="text-sm font-semibold text-emerald-800 underline underline-offset-4 dark:text-lime-200">
        Back to events
      </Link>
      <header className="mt-5 rounded-3xl border border-emerald-100 bg-gradient-to-br from-white via-emerald-50 to-lime-50 p-6 dark:border-emerald-900/60 dark:from-slate-950 dark:via-emerald-950/40 dark:to-slate-900 sm:p-8">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-800 dark:text-lime-200">
          Community event
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 dark:text-white">
          Create a {COMMUNITY_NAME} event
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Set up a community ride or training session for riders to discover and join.
        </p>
      </header>

      {isLoading ? (
        <div className="mt-6 h-64 animate-pulse rounded-3xl bg-slate-100 dark:bg-slate-900" />
      ) : canCreate ? (
        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-7">
          <CommunityEventForm
            onCompleted={() => router.push('/events')}
            onCancel={() => router.push('/events')}
          />
        </section>
      ) : (
        <section className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
          <h2 className="font-bold">Verified guides and admins can create community events.</h2>
          <p className="mt-2">Sign in with an eligible account or return to the events calendar.</p>
          <div className="mt-4 flex flex-wrap gap-4">
            {!user && (
              <Link href="/login?next=%2Fevents%2Fcommunity%2Fcreate" className="font-bold underline underline-offset-4">
                Log in
              </Link>
            )}
            <Link href="/events" className="font-bold underline underline-offset-4">
              View events
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
