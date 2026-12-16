import type { Metadata } from 'next';
import OrganizationDetailClient from '@/components/feature-components/organizations/organization-detail-client';
import { getOrganizationSeo } from '@/lib/data/public-organizations';
import { ORGANIZATION_TYPE_LABELS } from '@/lib/organization-types';
import { absoluteUrl, DEFAULT_DESCRIPTION, SITE_NAME } from '@/lib/seo';

export const dynamic = 'force-dynamic';

function cleanDescription(value: string | null | undefined, fallback: string) {
  const normalized = String(value || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return fallback;
  return normalized.length > 180 ? `${normalized.slice(0, 177).trimEnd()}…` : normalized;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  try {
    const organization = await getOrganizationSeo(slug);
    if (!organization) {
      return {
        title: 'Organization not found',
        robots: { index: false, follow: false },
      };
    }

    const typeLabel = organization.organization_type
      ? ORGANIZATION_TYPE_LABELS[organization.organization_type]
      : 'Cycling organization';
    const location = [organization.city, organization.country].filter(Boolean).join(', ');
    const title = `${organization.name}${location ? ` in ${location}` : ''} | ${SITE_NAME}`;
    const fallback = `${typeLabel}${location ? ` in ${location}` : ' in Nepal'}. Explore its cycling profile, trails, events, services, and community on LocoXperts.`;
    const description = cleanDescription(
      organization.description || organization.tagline,
      fallback
    );
    const canonical = `/organizations/${encodeURIComponent(organization.slug)}`;
    const image = absoluteUrl(`${canonical}/opengraph-image`);

    return {
      title,
      description,
      alternates: { canonical },
      openGraph: {
        title,
        description,
        url: canonical,
        siteName: SITE_NAME,
        type: 'profile',
        images: [{ url: image, width: 1200, height: 630, alt: `${organization.name} on LocoXperts` }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [image],
      },
    };
  } catch {
    return {
      title: 'Organization profile',
      description: DEFAULT_DESCRIPTION,
      alternates: { canonical: `/organizations/${encodeURIComponent(slug)}` },
    };
  }
}

export default async function OrganizationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <OrganizationDetailClient slug={slug} />;
}
