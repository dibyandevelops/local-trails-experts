import {
  BadgeCheck,
  Globe,
  Handshake,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from 'lucide-react';
import OrganizationAvatar from './organization-avatar';
import type { OrganizationDetail } from './hooks/use-organization-detail';
import { ORGANIZATION_TYPE_LABELS } from '@/lib/organization-types';

type SocialBrand = 'Website' | 'Instagram' | 'Facebook';

function SocialBrandIcon({ brand }: { brand: SocialBrand }) {
  if (brand === 'Website') return <Globe className="h-4 w-4" aria-hidden="true" />;

  if (brand === 'Instagram') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
        <circle cx="17.5" cy="6.5" r="1.25" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M13.37 21v-8.2h2.76l.41-3.2h-3.17V7.56c0-.93.26-1.56 1.59-1.56h1.7V3.14C16.36 3.05 15.35 3 14.17 3c-2.75 0-4.63 1.68-4.63 4.77V9.6H6.77v3.2h2.77V21h3.83Z" />
    </svg>
  );
}

export default function OrganizationProfileHeader({
  organization,
}: {
  organization: OrganizationDetail;
}) {
  const isPartner =
    organization.is_verified &&
    ['trialing', 'active'].includes(organization.subscription_status || 'inactive') &&
    (!organization.subscription_expires_at || new Date(organization.subscription_expires_at) > new Date());

  const contactActions = [
    organization.whatsapp_url
      ? {
          label: 'Message on WhatsApp',
          href: organization.whatsapp_url,
          icon: MessageCircle,
          primary: true,
        }
      : null,
    organization.contact_phone
      ? {
          label: 'Call Local Partner',
          href: `tel:${organization.contact_phone}`,
          icon: Phone,
          primary: !organization.whatsapp_url,
        }
      : null,
    organization.contact_email
      ? {
          label: 'Email Local Partner',
          href: `mailto:${organization.contact_email}`,
          icon: Mail,
          primary: !organization.whatsapp_url && !organization.contact_phone,
        }
      : null,
  ].filter((action) => action !== null);

  const socialLinks = [
    organization.website_url ? { label: 'Website' as const, href: organization.website_url } : null,
    organization.instagram_url ? { label: 'Instagram' as const, href: organization.instagram_url } : null,
    organization.facebook_url ? { label: 'Facebook' as const, href: organization.facebook_url } : null,
  ].filter((link) => link !== null);

  return (
    <header className="overflow-hidden rounded-3xl border border-emerald-200/70 bg-white shadow-sm dark:border-emerald-900/60 dark:bg-slate-900">
      <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 px-5 py-7 text-white sm:px-8 sm:py-9">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
          <OrganizationAvatar
            name={organization.name}
            logoUrl={organization.logo_url}
            sizeClassName="h-20 w-20 shrink-0 border-2 border-white/70 shadow-lg sm:h-24 sm:w-24"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {organization.organization_type && (
                <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-50">
                  {ORGANIZATION_TYPE_LABELS[organization.organization_type]}
                </span>
              )}
              {organization.is_verified && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-200 px-3 py-1 text-xs font-bold text-emerald-950">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified
                </span>
              )}
              {isPartner && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-100/40 bg-cyan-100/10 px-3 py-1 text-xs font-semibold text-cyan-50">
                  <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
                  Partner
                </span>
              )}
            </div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              {organization.name}
            </h1>
            {organization.tagline && (
              <p className="mt-2 max-w-3xl text-base leading-7 text-emerald-50/90 sm:text-lg">
                {organization.tagline}
              </p>
            )}
            {(organization.city || organization.country) && (
              <p className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-emerald-100">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {[organization.city, organization.country].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
        </div>
        {(contactActions.length > 0 || socialLinks.length > 0) && (
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-white/15 pt-5 sm:ml-[120px]">
            {contactActions.map(({ label, href, icon: Icon, primary }) => (
              <a
                key={label}
                href={href}
                target={href.startsWith('http') ? '_blank' : undefined}
                rel={href.startsWith('http') ? 'noreferrer' : undefined}
                className={
                  primary
                    ? 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-sm font-bold text-emerald-950 transition hover:bg-lime-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
                    : 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </a>
            ))}
            {socialLinks.map(({ label, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noreferrer"
                aria-label={`Visit ${organization.name} on ${label}`}
                title={label}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <SocialBrandIcon brand={label} />
              </a>
            ))}
          </div>
        )}
      </div>
      {organization.description && (
        <div className="px-5 py-6 sm:px-8 sm:py-7">
          <div className="max-w-4xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800 dark:text-emerald-300">
              About
            </p>
            <p className="mt-3 whitespace-pre-line text-[15px] leading-7 text-gray-700 dark:text-slate-300">
              {organization.description}
            </p>
          </div>
        </div>
      )}
    </header>
  );
}
