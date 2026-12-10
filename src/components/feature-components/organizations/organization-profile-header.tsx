import {
  BadgeCheck,
  Globe,
  Handshake,
  Mail,
  MapPin,
  MessageCircle,
  Mountain,
  Phone,
  Share2,
  Users,
} from 'lucide-react';
import OrganizationAvatar from './organization-avatar';
import type { OrganizationDetail } from './hooks/use-organization-detail';
import { ORGANIZATION_TYPE_LABELS } from '@/lib/organization-types';

export default function OrganizationProfileHeader({
  organization,
}: {
  organization: OrganizationDetail;
}) {
  const isPartner =
    organization.is_verified &&
    ['trialing', 'active'].includes(organization.subscription_status || 'inactive') &&
    (!organization.subscription_expires_at || new Date(organization.subscription_expires_at) > new Date());

  return (
    <header className="rounded-2xl border border-emerald-200/70 bg-white p-5 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900/70 sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
        <OrganizationAvatar
          name={organization.name}
          logoUrl={organization.logo_url}
          sizeClassName="h-20 w-20 sm:h-24 sm:w-24"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-green-800 dark:text-green-200 sm:text-3xl">
              {organization.name}
            </h1>
            {organization.organization_type && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {ORGANIZATION_TYPE_LABELS[organization.organization_type]}
              </span>
            )}
            {organization.is_verified && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified
              </span>
            )}
            {isPartner && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 dark:border-cyan-900/60 dark:bg-cyan-950/40 dark:text-cyan-200">
                <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
                Partner
              </span>
            )}
          </div>
          {organization.tagline && (
            <p className="mt-2 text-base font-medium leading-6 text-gray-700 dark:text-slate-200">
              {organization.tagline}
            </p>
          )}
          {organization.description && (
            <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50/80 px-4 py-4 dark:border-slate-800 dark:bg-slate-950/50 sm:px-5">
              <p className="max-w-4xl whitespace-pre-line text-[15px] leading-7 text-gray-700 dark:text-slate-300">
                {organization.description}
              </p>
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <MapPin className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
              {organization.city || 'Kathmandu'}
              {organization.country ? `, ${organization.country}` : ''}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Mountain className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
              {organization.trail_count || 0} trails
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Users className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
              {organization.member_count || 0} team
            </span>
            {organization.website_url && (
              <a
                href={organization.website_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 dark:border-cyan-900/60 dark:bg-cyan-950/40 dark:text-cyan-200"
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Website
              </a>
            )}
            {organization.contact_email && (
              <a
                href={`mailto:${organization.contact_email}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Email
              </a>
            )}
            {organization.contact_phone && (
              <a
                href={`tel:${organization.contact_phone}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                Call {organization.contact_phone}
              </a>
            )}
            {organization.instagram_url && (
              <a href={organization.instagram_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Instagram
              </a>
            )}
            {organization.facebook_url && (
              <a href={organization.facebook_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Facebook
              </a>
            )}
            {organization.whatsapp_url && (
              <a href={organization.whatsapp_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
