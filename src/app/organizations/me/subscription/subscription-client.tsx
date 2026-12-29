'use client';

import Link from 'next/link';
import { BadgeCheck, CalendarDays, Wrench } from 'lucide-react';

const includedFeatures = [
  { icon: BadgeCheck, label: 'Public Local Partner profile after verification' },
  { icon: Wrench, label: 'Up to 3 active service listings' },
  { icon: CalendarDays, label: 'One monthly promotion for an event, ride, or service' },
];

export default function OrganizationSubscriptionClient() {
  return (
    <main className="container mx-auto max-w-3xl space-y-6 px-4 py-8 text-gray-900 dark:text-slate-100">
      <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm dark:border-emerald-900/70 dark:bg-slate-900">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">Local Partner plan</p>
        <h1 className="mt-2 text-3xl font-black text-gray-950 dark:text-white">Free during the pilot</h1>
        <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-slate-300">
          No subscription payment is required. Verified, active Local Partners can use these core features while we learn what helps local cycling businesses grow.
        </p>
        <ul className="mt-5 space-y-3">
          {includedFeatures.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-3 text-sm font-medium">
              <Icon className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
              {label}
            </li>
          ))}
        </ul>
      </section>
      <p className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        Paid subscriptions are paused. We’ll announce any future paid options before charging Local Partners.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/organizations/me" className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-emerald-950">
          Local Partner dashboard
        </Link>
        <Link href="/organizations/subscription" className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
          Pilot details
        </Link>
      </div>
    </main>
  );
}
