import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, CalendarDays, Store, Wrench } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Free Local Partner Pilot | LocoXperts',
  description: 'Help riders discover your bike shop, riding community, guide service, or trail group through a free Local Partner profile, services, events, and marketplace listings.',
};

const pilotFeatures = [
  {
    icon: BadgeCheck,
    title: 'Partner profile',
    description: 'Share your location, contact details, and cycling work. Verification is based on review, not payment.',
  },
  {
    icon: Wrench,
    title: 'Up to 3 active services',
    description: 'Publish guided rides, bike repair, rentals, or other services you offer.',
  },
  {
    icon: CalendarDays,
    title: 'One monthly promotion slot',
    description: 'Highlight an upcoming ride, event, or service with a link to its details or registration.',
  },
  {
    icon: Store,
    title: 'Marketplace listings',
    description: 'List up to 5 cycles, parts, or riding accessories at a time. Buyers contact you directly; LocoXperts does not process the sale or payment.',
  },
];

export default function OrganizationSubscriptionLandingPage() {
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 text-gray-900 dark:text-slate-100">
      <section className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-lime-50 p-6 shadow-sm sm:p-10 dark:border-emerald-900/60 dark:from-emerald-950/50 dark:via-slate-900 dark:to-slate-950">
        <p className="inline-flex rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800 dark:border-emerald-900 dark:bg-slate-950 dark:text-emerald-200">
          Free partner pilot
        </p>
        <h1 className="mt-5 max-w-3xl text-3xl font-black text-gray-950 sm:text-5xl dark:text-white">
          Help local riders find your shop, community, or services
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-gray-600 dark:text-slate-300">
          The Local Partner pilot is free. A verified, active profile can help riders find your business or community, see the services you offer, and discover your rides and events. No payment is required.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/organizations/create" className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-emerald-950">
            Create a partner profile
          </Link>
          <Link href="/organizations/me" className="rounded-xl border border-emerald-300 bg-white px-5 py-3 text-sm font-bold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-900 dark:bg-slate-950 dark:text-emerald-200">
            Manage your profile
          </Link>
        </div>
      </section>

      <section aria-label="Local Partner pilot benefits" className="grid gap-4 sm:grid-cols-2">
        {pilotFeatures.map(({ icon: Icon, title, description }) => (
          <article key={title} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <Icon className="h-6 w-6 text-emerald-700 dark:text-emerald-300" />
            <h2 className="mt-4 text-lg font-bold text-gray-950 dark:text-white">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-slate-300">{description}</p>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-gray-950 dark:text-white">What your Local Partner profile can do</h2>
        <ul className="mt-3 grid gap-2 text-sm leading-6 text-gray-600 sm:grid-cols-2 dark:text-slate-300">
          <li>• Give riders one clear place to check your location, contact details, and cycling services.</li>
          <li>• Help people looking for nearby shops, repair, rentals, guides, communities, and trail groups discover you.</li>
          <li>• Show rides and events created by guides associated with your partner profile.</li>
          <li>• Build trust through profile review and useful, up-to-date information. Verification is based on review, not payment.</li>
        </ul>
      </section>

      <p className="text-center text-sm text-gray-500 dark:text-slate-400">
        LocoXperts may introduce paid promotion options later. We’ll share the details before any charges begin.
      </p>
    </main>
  );
}
