'use client';

import Link from 'next/link';
import { CalendarDays, Megaphone } from 'lucide-react';
import OrganizationCampaignsSection from './organization-campaigns-section';
import OrganizationGallerySection from './organization-gallery-section';
import OrganizationEventsSection from './organization-events-section';
import OrganizationMembersSection from './organization-members-section';
import OrganizationProfileHeader from './organization-profile-header';
import OrganizationPromotionsSection from './organization-promotions-section';
import OrganizationTrailsSection from './organization-trails-section';
import OrganizationUpdatesSection from './organization-updates-section';
import OrganizationServicesSection from './organization-services-section';
import { OrganizationDetailRequestError, useOrganizationDetail } from './hooks/use-organization-detail';

export default function OrganizationDetailClient({ slug }: { slug: string }) {
  const { data, isLoading, error, refetch, isFetching } = useOrganizationDetail(slug);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="h-10 w-36 animate-pulse rounded-lg bg-gray-200 dark:bg-slate-800" />
        <div className="mt-4 h-52 animate-pulse rounded-2xl bg-gray-200 dark:bg-slate-800" />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="h-44 animate-pulse rounded-2xl bg-gray-200 dark:bg-slate-800" />
          <div className="h-44 animate-pulse rounded-2xl bg-gray-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    const isNotFound = error instanceof OrganizationDetailRequestError && error.status === 404;
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <Link
          href="/organizations"
          className="inline-flex rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Back to Local Partners
        </Link>
        <div className="mt-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-white">
            {isNotFound ? 'Local Partner not found' : 'Could not load Local Partner'}
          </h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">
            {isNotFound
              ? 'This Local Partner may be hidden or the profile link may be incorrect.'
              : error instanceof Error
                ? error.message
                : 'There was a problem loading this Local Partner. Please try again.'}
          </p>
          {!isNotFound && (
            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="mt-4 inline-flex rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-500 dark:text-emerald-950"
            >
              {isFetching ? 'Retrying...' : 'Try again'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const hasSidebar = data.members.length > 0 || data.campaigns.length > 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link
        href="/organizations"
        className="inline-flex rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        Back to Local Partners
      </Link>
      <div className="mt-4">
        <OrganizationProfileHeader organization={data.organization} />
      </div>
      <section className="mt-5 flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/25 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-xl bg-white p-2.5 text-emerald-800 shadow-sm dark:bg-slate-900 dark:text-emerald-300">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-semibold text-gray-950 dark:text-white">Hosting a ride or event?</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-700 dark:text-slate-300">
              Verified Local Partners can use their monthly promotion to spotlight an event on this profile.
            </p>
          </div>
        </div>
        <Link
          href="/organizations/me#monthly-promotion"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300"
        >
          <Megaphone className="h-4 w-4" aria-hidden="true" />
          Promote an event
        </Link>
      </section>
      <div
        className={
          hasSidebar
            ? 'mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]'
            : 'mt-6'
        }
      >
        <div className="space-y-6">
          <OrganizationTrailsSection trails={data.trails} />
          <OrganizationEventsSection events={data.events || []} />
          <OrganizationPromotionsSection
            promotions={data.promotions || []}
            organizationName={data.organization.name}
          />
          <OrganizationUpdatesSection updates={data.updates} />
          <OrganizationServicesSection
            services={data.services || []}
            organizationName={data.organization.name}
            organizationPhone={data.organization.contact_phone}
            organizationWhatsappUrl={data.organization.whatsapp_url}
          />
          <OrganizationGallerySection
            items={data.galleryItems}
            organizationName={data.organization.name}
          />
        </div>
        {hasSidebar && (
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <OrganizationMembersSection members={data.members} />
            <OrganizationCampaignsSection campaigns={data.campaigns} />
          </aside>
        )}
      </div>
    </div>
  );
}
