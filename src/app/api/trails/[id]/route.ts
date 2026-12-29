import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { revalidateHomeFeaturedTrails } from '@/lib/revalidate-public-trails';
import { revalidatePublicTrailPages } from '@/lib/revalidate-public-trail-pages';
import { isValidTrailSlug } from '@/lib/trail-slug';
import pool from '@/lib/db';
import { Trail } from '@/types';
import { getAuthFromRequest } from '@/lib/auth';
import { notifyNewPublicTrail } from '@/lib/new-trail-push';
import { normalizeSafetyLabels } from '@/lib/trail-safety';
import { isTrailSuitability, normalizeTrailSuitability } from '@/lib/trail-suitability';
import { COMMUNITY_NAME } from '@/lib/branding';
import { rateLimit } from '@/lib/rate-limit';
import { normalizeYouTubeVideoUrl } from '@/lib/youtube-video';
import { isValidTrailVerificationDate, normalizeTrailContentText } from '@/lib/trail-content';
import { createTrailThumbnailUrl } from '@/lib/trail-image-thumbnail';

function normalizeKomootEmbedInput(raw: string) {
  const value = raw.trim();
  if (!value) return '';
  if (value.includes('<iframe')) {
    const match = value.match(/src=["']([^"']+)["']/i);
    return match?.[1]?.trim() || '';
  }
  return value;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limited = await rateLimit(request, 'trail-detail', 60, 60);
  if (limited) return limited;
  try {
    const communityNameSql = COMMUNITY_NAME.replace(/'/g, "''");
    const { id } = await params;
    const includeRoute = request.nextUrl.searchParams.get('includeRoute') !== 'false';
    const trailFields = includeRoute
      ? 't.*'
      : `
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
          t.is_hidden
        `;

    const result = await pool.query(
      `
        SELECT
          ${trailFields},
          CASE
            WHEN u.role = 'admin' THEN '${communityNameSql}'
            ELSE u.name
          END AS submitted_by_name,
          u.email AS submitted_by_email,
          COALESCE(associated_experts.expert_count, 0)::int AS associated_expert_count,
          COALESCE(associated_experts.experts, '[]'::json) AS associated_experts,
          COALESCE(active_campaigns.campaign_count, 0)::int AS campaign_count,
          COALESCE(active_campaigns.campaigns, '[]'::json) AS active_campaigns
        FROM trails t
        LEFT JOIN users u ON u.id = t.submitted_by_user_id
        LEFT JOIN LATERAL (
          SELECT
            COUNT(*)::int AS expert_count,
            json_agg(
              json_build_object(
                'id', expert.id,
                'name', expert.name,
                'email', expert.email,
                'city', expert.city,
                'profile_photo_url', expert.profile_photo_url,
                'is_verified_expert', expert.is_verified_expert,
                'average_rating', COALESCE(er.average_rating, 0),
                'review_count', COALESCE(er.review_count, 0)
              )
              ORDER BY
                expert.is_verified_expert DESC,
                COALESCE(er.average_rating, 0) DESC,
                COALESCE(er.review_count, 0) DESC,
                (expert.profile_photo_url IS NOT NULL) DESC,
                et.sort_order ASC,
                et.created_at DESC
            ) AS experts
          FROM expert_trails et
          JOIN users expert ON expert.id = et.expert_user_id
          LEFT JOIN (
            SELECT
              expert_user_id,
              AVG(rating)::float AS average_rating,
              COUNT(*)::int AS review_count
            FROM expert_reviews
            GROUP BY expert_user_id
          ) er ON er.expert_user_id = expert.id
          WHERE et.trail_id = t.id
            AND expert.role = 'expert'
            AND COALESCE(expert.is_hidden, FALSE) = FALSE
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
        ) active_campaigns ON TRUE
        WHERE t.id::text = $1 OR t.slug = $1
        ORDER BY CASE WHEN t.id::text = $1 THEN 0 ELSE 1 END
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Trail not found' },
        { status: 404 }
      );
    }

    const trailRow = result.rows[0];

    const auth = getAuthFromRequest(request);
    const currentUserResult = auth?.sub
      ? await pool.query('SELECT role FROM users WHERE id = $1 LIMIT 1', [auth.sub])
      : { rows: [] };
    const canViewUnpublished =
      currentUserResult.rows[0]?.role === 'admin' ||
      Boolean(auth?.sub && trailRow.submitted_by_user_id === auth.sub);
    if (
      (trailRow.status !== 'approved' || trailRow.is_hidden) &&
      !canViewUnpublished
    ) {
      return NextResponse.json({ error: 'Trail not found' }, { status: 404 });
    }

    // Parse route_data if it exists
    if (trailRow.route_data && typeof trailRow.route_data === 'string') {
      try {
        trailRow.route_data = JSON.parse(trailRow.route_data);
      } catch (e) {
        // If parsing fails, keep as is
      }
    }

    const trail: Trail = trailRow;

    return NextResponse.json({ trail }, { status: 200 });
  } catch (error) {
    console.error('Error fetching trail:', error);
    return NextResponse.json(
      { error: 'Failed to fetch trail' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limited = await rateLimit(request, 'trail-update', 15, 60);
  if (limited) return limited;

  try {
    const auth = getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const currentUserResult = await pool.query(
      'SELECT role, is_verified_expert FROM users WHERE id = $1 LIMIT 1',
      [auth.sub]
    );
    const currentRole = currentUserResult.rows[0]?.role;
    if (!currentRole) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json() as Partial<Trail> & { action?: 'hide' | 'unhide' | 'delete' | 'remove_route' };

    const existing = await pool.query('SELECT * FROM trails WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return NextResponse.json({ error: 'Trail not found' }, { status: 404 });
    }

    const trail = existing.rows[0];
    const isAdmin = currentRole === 'admin';
    const isExpert = currentRole === 'expert';
    const isOwnerExpert = isExpert && trail.submitted_by_user_id === auth.sub;
    const hasSlugField = Object.prototype.hasOwnProperty.call(body, 'slug');
    if (hasSlugField && !isAdmin) {
      return NextResponse.json({ error: 'Only admins can change trail URLs.' }, { status: 403 });
    }
    if (hasSlugField && (typeof body.slug !== 'string' || !isValidTrailSlug(body.slug))) {
      return NextResponse.json(
        { error: 'Use up to 120 lowercase letters, numbers and single hyphens for the trail URL.' },
        { status: 400 }
      );
    }
    const nextSlug = hasSlugField ? body.slug! : trail.slug;

    if (body.name && body.name.trim()) {
      const nameCheck = await pool.query(
        'SELECT id FROM trails WHERE LOWER(name) = LOWER($1) AND id <> $2 LIMIT 1',
        [body.name.trim(), id]
      );
      if (nameCheck.rows.length > 0) {
        return NextResponse.json(
          { error: 'Trail name already exists. Please choose another name.' },
          { status: 409 }
        );
      }
    }

    const hazardFieldsProvided =
      Object.prototype.hasOwnProperty.call(body, 'is_hazardous') ||
      Object.prototype.hasOwnProperty.call(body, 'hazard_note');

    if (hazardFieldsProvided) {
      if (!(isAdmin || isExpert)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const result = await pool.query(
        `
        UPDATE trails
        SET
          is_hazardous = $1,
          hazard_note = $2,
          hazard_updated_by = $3,
          hazard_updated_at = NOW(),
          updated_at = NOW()
        WHERE id = $4
        RETURNING *
        `,
        [
          body.is_hazardous ?? trail.is_hazardous ?? false,
          body.hazard_note ?? trail.hazard_note ?? null,
          auth.sub,
          id,
        ]
      );

      return NextResponse.json({ trail: result.rows[0] }, { status: 200 });
    }

    if (!isAdmin && !isOwnerExpert) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Handle hide/unhide action using is_hidden column
    if (body.action === 'hide' || body.action === 'unhide') {
      const isHidden = body.action === 'hide';
      const result = await pool.query(
        `UPDATE trails SET is_hidden = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [isHidden, id]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Trail not found' }, { status: 404 });
      }

      if (!isHidden && trail.is_hidden) {
        await notifyNewPublicTrail(result.rows[0]);
      }
      revalidateHomeFeaturedTrails();
      revalidatePublicTrailPages();
      return NextResponse.json({ trail: result.rows[0], success: true }, { status: 200 });
    }

    if (body.action === 'remove_route') {
      if (!isAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const result = await pool.query(
        `
        UPDATE trails
        SET route_data = NULL,
            distance_km = NULL,
            elevation_gain_m = NULL,
            estimated_time_hours = NULL,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
        `,
        [id]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Trail not found' }, { status: 404 });
      }

      revalidatePublicTrailPages();
      return NextResponse.json({ trail: result.rows[0], success: true }, { status: 200 });
    }

    // Handle delete action
    if (body.action === 'delete') {
      if (!isAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const result = await pool.query(
        'DELETE FROM trails WHERE id = $1 RETURNING id',
        [id]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Trail not found' }, { status: 404 });
      }

      revalidateHomeFeaturedTrails();
      revalidatePublicTrailPages();
      return NextResponse.json({ success: true }, { status: 200 });
    }

    // Original update logic for other fields
    const hasSafetyLabelsField = Object.prototype.hasOwnProperty.call(
      body,
      'safety_labels'
    );
    const hasSuitableActivitiesField = Object.prototype.hasOwnProperty.call(
      body,
      'suitable_activities'
    );
    const hasYouTubeVideoField = Object.prototype.hasOwnProperty.call(
      body,
      'youtube_video_url'
    );
    const rawYouTubeVideoUrl = String(body.youtube_video_url || '').trim();
    const youtubeVideoUrl = hasYouTubeVideoField
      ? normalizeYouTubeVideoUrl(rawYouTubeVideoUrl)
      : trail.youtube_video_url ?? null;
    if (hasYouTubeVideoField && rawYouTubeVideoUrl && !youtubeVideoUrl) {
      return NextResponse.json(
        { error: 'Enter a valid YouTube video URL or embed link.' },
        { status: 400 }
      );
    }
    if (rawYouTubeVideoUrl.length > 2000) {
      return NextResponse.json({ error: 'YouTube video URL is too long.' }, { status: 400 });
    }
    if (
      hasSuitableActivitiesField &&
      (!Array.isArray(body.suitable_activities) || body.suitable_activities.some((value) => !isTrailSuitability(value)))
    ) {
      return NextResponse.json({ error: 'Choose valid trail suitability activities.' }, { status: 400 });
    }
    const nextSportType = body.sport_type ?? trail.sport_type ?? 'mtb';
    const suitableActivities = normalizeTrailSuitability(
      hasSuitableActivitiesField ? body.suitable_activities : trail.suitable_activities
    ).filter((activity) => activity !== nextSportType);
    const nextName = body.name ?? trail.name;
    const trailContentFields = [
      ['how_to_get_there', normalizeTrailContentText(body.how_to_get_there, 'how_to_get_there')],
      ['water_stops', normalizeTrailContentText(body.water_stops, 'water_stops')],
      ['repair_stops', normalizeTrailContentText(body.repair_stops, 'repair_stops')],
      ['best_season', normalizeTrailContentText(body.best_season, 'best_season')],
    ] as const;
    const trailContentError = trailContentFields
      .filter(([field]) => Object.prototype.hasOwnProperty.call(body, field))
      .map(([, result]) => result.error)
      .find(Boolean);
    if (trailContentError) {
      return NextResponse.json({ error: trailContentError }, { status: 400 });
    }
    const hasLastVerifiedField = Object.prototype.hasOwnProperty.call(body, 'last_verified_at');
    const lastVerifiedAt = hasLastVerifiedField
      ? String(body.last_verified_at || '').trim() || null
      : trail.last_verified_at ?? null;
    if (hasLastVerifiedField && !isValidTrailVerificationDate(lastVerifiedAt)) {
      return NextResponse.json(
        { error: 'Enter a valid last verified date that is not in the future.' },
        { status: 400 }
      );
    }
    if (
      hasLastVerifiedField &&
      lastVerifiedAt &&
      currentRole !== 'admin' &&
      !currentUserResult.rows[0]?.is_verified_expert
    ) {
      return NextResponse.json(
        { error: 'Only verified guides or admins can set the last verified date.' },
        { status: 403 }
      );
    }
    const trailContentValues = Object.fromEntries(
      trailContentFields.map(([field, result]) => [
        field,
        Object.prototype.hasOwnProperty.call(body, field) ? result.value : trail[field] ?? null,
      ])
    );
    const hasImageUpdate =
      Object.prototype.hasOwnProperty.call(body, 'image_url') ||
      Object.prototype.hasOwnProperty.call(body, 'trail_images');
    const nextImageUrl = Object.prototype.hasOwnProperty.call(body, 'image_url')
      ? body.image_url ?? null
      : trail.image_url;
    const nextTrailImages = Array.isArray(body.trail_images)
      ? body.trail_images
      : trail.trail_images ?? [];
    const trailThumbnailUrl = hasImageUpdate
      ? await createTrailThumbnailUrl(nextImageUrl || nextTrailImages[0])
      : trail.trail_thumbnail_url ?? await createTrailThumbnailUrl(nextImageUrl || nextTrailImages[0]);

    const result = await pool.query(
      `
      UPDATE trails
      SET
        name = $1,
        slug = $2,
        description = $3,
        difficulty = $4,
        sport_type = $5,
        location = $6,
        latitude = $7,
        longitude = $8,
        distance_km = $9,
        elevation_gain_m = $10,
        estimated_time_hours = $11,
        image_url = $12,
        trail_images = $13,
        komoot_embed_url = $14,
        youtube_video_url = $15,
        safety_labels = $16,
        suitable_activities = $17,
        how_to_get_there = $18,
        water_stops = $19,
        repair_stops = $20,
        best_season = $21,
        last_verified_at = $22::date,
        trail_thumbnail_url = $23,
        updated_at = NOW()
      WHERE id = $24
      RETURNING *
      `,
      [
        nextName,
        nextSlug,
        body.description ?? trail.description,
        body.difficulty ?? trail.difficulty,
        nextSportType,
        body.location ?? trail.location,
        body.latitude ?? trail.latitude,
        body.longitude ?? trail.longitude,
        body.distance_km ?? trail.distance_km,
        body.elevation_gain_m ?? trail.elevation_gain_m,
        body.estimated_time_hours ?? trail.estimated_time_hours,
        body.image_url ?? trail.image_url,
        body.trail_images ?? trail.trail_images ?? [],
        body.komoot_embed_url
          ? normalizeKomootEmbedInput(body.komoot_embed_url)
          : trail.komoot_embed_url ?? null,
        youtubeVideoUrl,
        hasSafetyLabelsField
          ? normalizeSafetyLabels(body.safety_labels)
          : trail.safety_labels ?? [],
        suitableActivities,
        trailContentValues.how_to_get_there,
        trailContentValues.water_stops,
        trailContentValues.repair_stops,
        trailContentValues.best_season,
        lastVerifiedAt,
        trailThumbnailUrl,
        id,
      ]
    );

    revalidateHomeFeaturedTrails();
    revalidatePublicTrailPages();
    if (nextSlug !== trail.slug) {
      revalidatePath(`/trails/${trail.slug}`);
      revalidatePath(`/trails/${nextSlug}`);
      revalidatePath('/trails');
      revalidatePath('/sitemap.xml');
    }
    return NextResponse.json({ trail: result.rows[0] }, { status: 200 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
      return NextResponse.json(
        { error: 'This trail URL is already in use or reserved by an older trail URL.' },
        { status: 409 }
      );
    }
    console.error('Error updating trail:', error);
    return NextResponse.json(
      { error: 'Failed to update trail' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  return NextResponse.json(
    { error: 'Delete is not supported. Use PATCH action=hide or action=delete.' },
    { status: 405 }
  );
}
