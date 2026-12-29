import 'server-only';
import { unstable_cache } from 'next/cache';
import pool from '@/lib/db';
import { isUuidLike } from '@/lib/trail-slug';
import type { RouteData, Trail } from '@/types';

export type FetchedTrail = Trail & {
  matched_by: 'id' | 'slug';
};

export async function getPublicTrailRedirectSlug(slug: string): Promise<string | null> {
  const result = await pool.query(
    `SELECT t.slug
     FROM trail_slug_redirects r
     JOIN trails t ON t.id = r.trail_id
     WHERE r.slug = $1 AND t.status = 'approved' AND t.is_hidden = FALSE
     LIMIT 1`,
    [slug]
  );
  return result.rows[0]?.slug ?? null;
}

export type TrailSeo = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  location: string;
  latitude: number | null;
  longitude: number | null;
  distance_km: number | null;
  elevation_gain_m: number | null;
  estimated_time_hours: number | null;
  difficulty: string;
  sport_type: string | null;
  image_url: string | null;
  updated_at: Date | string | null;
};

async function queryTrailSeo(identifier: string): Promise<TrailSeo | null> {
  const lookup = isUuidLike(identifier) ? 'id = $1::uuid' : 'slug = $1';
  const result = await pool.query(
    `
    SELECT
      id,
      slug,
      name,
      description,
      location,
      latitude,
      longitude,
      distance_km,
      elevation_gain_m,
      estimated_time_hours,
      difficulty,
      sport_type,
      trail_thumbnail_url AS image_url,
      updated_at
    FROM trails
    WHERE ${lookup}
      AND status = 'approved'
      AND is_hidden = FALSE
    LIMIT 1
    `,
    [identifier]
  );

  return (result.rows[0] as TrailSeo | undefined) ?? null;
}

const getCachedTrailSeo = unstable_cache(
  queryTrailSeo,
  ['public-trail-seo'],
  { revalidate: 60, tags: ['public-trails'] }
);

export function getTrailSeo(identifier: string): Promise<TrailSeo | null> {
  return getCachedTrailSeo(identifier);
}

async function queryPublicTrailByIdentifier(
  identifier: string
): Promise<FetchedTrail | null> {
  const isIdLookup = isUuidLike(identifier);
  const lookup = isIdLookup ? 't.id = $1::uuid' : 't.slug = $1';
  const result = await pool.query(
    `
    SELECT
      t.id,
      t.slug,
      t.name,
      t.description,
      t.difficulty,
      t.sport_type,
      t.suitable_activities,
      t.location,
      t.safety_labels,
      t.is_hazardous,
      t.hazard_note,
      t.hazard_updated_by,
      t.hazard_updated_at,
      t.latitude,
      t.longitude,
      t.distance_km,
      t.elevation_gain_m,
      t.estimated_time_hours,
      t.trail_thumbnail_url AS image_url,
      COALESCE(cardinality(t.trail_images), 0) + CASE
        WHEN NULLIF(t.image_url, '') IS NOT NULL
          AND (t.trail_images IS NULL OR NOT (t.image_url = ANY(t.trail_images)))
        THEN 1 ELSE 0
      END AS trail_image_count,
      '{}'::text[] AS trail_images,
      t.komoot_embed_url,
      t.youtube_video_url,
      t.how_to_get_there,
      t.water_stops,
      t.repair_stops,
      t.best_season,
      t.last_verified_at,
      NULL::jsonb AS route_data,
      t.created_at,
      t.updated_at,
      t.submitted_by_user_id,
      t.status,
      t.is_hidden,
      CASE
        WHEN u.role = 'admin' THEN 'LocoMTBGroup'
        ELSE u.name
      END AS created_by,
      u.name AS submitted_by_name,
      u.email AS submitted_by_email,
      COALESCE(associated_experts.expert_count, 0)::int AS associated_expert_count,
      COALESCE(associated_experts.experts, '[]'::json) AS associated_experts,
      COALESCE(active_campaigns.campaign_count, 0)::int AS campaign_count,
      COALESCE(active_campaigns.campaigns, '[]'::json) AS active_campaigns,
      '${isIdLookup ? 'id' : 'slug'}' AS matched_by
    FROM trails t
    LEFT JOIN users u ON t.submitted_by_user_id = u.id
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*)::int AS expert_count,
        json_agg(
          json_build_object(
            'id', expert_row.id,
            'name', expert_row.name,
            'email', expert_row.email,
            'city', expert_row.city,
            'profile_photo_url', expert_row.profile_photo_url,
            'is_verified_expert', expert_row.is_verified_expert,
            'average_rating', COALESCE(expert_row.average_rating, 0),
            'review_count', COALESCE(expert_row.review_count, 0)
          )
          ORDER BY
            expert_row.is_verified_expert DESC,
            COALESCE(expert_row.average_rating, 0) DESC,
            COALESCE(expert_row.review_count, 0) DESC,
            (expert_row.profile_photo_url IS NOT NULL) DESC,
            expert_row.sort_order ASC,
            expert_row.created_at DESC
        ) AS experts
      FROM (
        SELECT
          expert.id,
          expert.name,
          expert.email,
          expert.city,
          expert.profile_photo_url,
          expert.is_verified_expert,
          et.sort_order,
          et.created_at,
          AVG(er.rating)::float AS average_rating,
          COUNT(er.id)::int AS review_count
        FROM expert_trails et
        JOIN users expert ON expert.id = et.expert_user_id
        LEFT JOIN expert_reviews er ON er.expert_user_id = expert.id
        WHERE et.trail_id = t.id
          AND expert.role = 'expert'
          AND COALESCE(expert.is_hidden, FALSE) = FALSE
        GROUP BY
          expert.id,
          expert.name,
          expert.email,
          expert.city,
          expert.profile_photo_url,
          expert.is_verified_expert,
          et.sort_order,
          et.created_at
      ) expert_row
    ) associated_experts ON TRUE
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*)::int AS campaign_count,
        json_agg(
          json_build_object(
            'id', fc.id,
            'title', fc.title,
            'description', fc.description,
            'target_amount_npr', fc.target_amount_npr::text,
            'raised_amount_npr', fc.raised_amount_npr::text,
            'organization_name', org.name,
            'organization_slug', org.slug
          )
          ORDER BY fc.created_at DESC
        ) AS campaigns
      FROM fundraising_campaigns fc
      JOIN organizations org ON org.id = fc.organization_id
      WHERE fc.trail_id = t.id
        AND fc.status IN ('active', 'looking_for_funds')
        AND org.is_active = TRUE
        AND org.is_verified = TRUE
        AND COALESCE(org.subscription_status, 'inactive') IN ('trialing', 'active')
        AND (org.subscription_expires_at IS NULL OR org.subscription_expires_at > NOW())
    ) active_campaigns ON TRUE
    WHERE ${lookup}
      AND t.status = 'approved'
      AND t.is_hidden = FALSE
    LIMIT 1
    `,
    [identifier]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const trail = result.rows[0] as FetchedTrail & { route_data?: unknown; trail_images?: unknown };

  if (trail.route_data && typeof trail.route_data === 'string') {
    try {
      trail.route_data = JSON.parse(trail.route_data) as RouteData;
    } catch {
      trail.route_data = null;
    }
  }

  trail.trail_images = [];

  if (!Array.isArray(trail.associated_experts)) {
    trail.associated_experts = [];
  }

  if (!Array.isArray(trail.active_campaigns)) {
    trail.active_campaigns = [];
  }

  return trail;
}

const getCachedPublicTrailByIdentifier = unstable_cache(
  queryPublicTrailByIdentifier,
  ['public-trail-by-identifier'],
  { revalidate: 60, tags: ['public-trails'] }
);

export function fetchPublicTrailByIdentifier(identifier: string): Promise<FetchedTrail | null> {
  return getCachedPublicTrailByIdentifier(identifier);
}

export async function getPublicTrailStaticParams(limit = 1000): Promise<Array<{ id: string }>> {
  const result = await pool.query(
    `
    SELECT slug
    FROM trails
    WHERE status = 'approved' AND is_hidden = FALSE
    ORDER BY updated_at DESC
    LIMIT $1
    `,
    [limit]
  );

  return result.rows.map((row: { slug: string }) => ({ id: row.slug }));
}
