import 'server-only';
import pool from '@/lib/db';
import type { OrganizationType } from '@/lib/organization-types';

export type OrganizationRow = {
  id: string;
  slug: string;
  name: string;
  organization_type: OrganizationType | null;
  tagline: string | null;
  logo_url: string | null;
  city: string | null;
  country: string | null;
  is_verified: boolean;
  subscription_status: 'inactive' | 'trialing' | 'active' | 'past_due' | 'cancelled' | null;
  subscription_plan: 'free' | 'starter' | 'partner' | 'pro' | null;
  subscription_expires_at: string | null;
  can_create_revenue_features: boolean;
  member_count: number;
  trail_count: number;
};

export type OrganizationSeo = Pick<
  OrganizationRow,
  'slug' | 'name' | 'organization_type' | 'tagline' | 'logo_url' | 'city' | 'country' | 'is_verified'
> & { description: string | null };

export async function getOrganizationSeo(slug: string): Promise<OrganizationSeo | null> {
  const result = await pool.query(
    `
    SELECT slug, name, organization_type, tagline, description, logo_url, city, country, is_verified
    FROM organizations
    WHERE slug = $1 AND is_active = TRUE
    LIMIT 1
    `,
    [slug.toLowerCase()]
  );

  return (result.rows[0] as OrganizationSeo | undefined) ?? null;
}

export async function getPublicOrganizations(type?: OrganizationType): Promise<OrganizationRow[]> {
  const result = await pool.query(
    `
    SELECT
      o.id,
      o.slug,
      o.name,
      o.organization_type,
      o.tagline,
      o.logo_url,
      o.city,
      o.country,
      o.is_verified,
      o.subscription_status,
      o.subscription_plan,
      o.subscription_expires_at::text,
      (
        o.is_verified = TRUE
        AND COALESCE(o.subscription_status, 'inactive') IN ('trialing', 'active')
        AND (o.subscription_expires_at IS NULL OR o.subscription_expires_at > NOW())
      ) AS can_create_revenue_features,
      COUNT(DISTINCT om.user_id)::int AS member_count,
      COUNT(DISTINCT to2.trail_id)::int AS trail_count
    FROM organizations o
    LEFT JOIN organization_members om ON om.organization_id = o.id AND om.status = 'active'
    LEFT JOIN trail_organizations to2 ON to2.organization_id = o.id
    WHERE o.is_active = TRUE
      AND ($1::text IS NULL OR o.organization_type = $1)
    GROUP BY o.id
    ORDER BY can_create_revenue_features DESC, o.is_verified DESC, trail_count DESC, o.created_at DESC
    `,
    [type || null]
  );

  return result.rows as OrganizationRow[];
}
