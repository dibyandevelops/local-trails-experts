import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { Trail } from '@/types';
import { getAuthFromRequest } from '@/lib/auth';
import { normalizeSafetyLabels } from '@/lib/trail-safety';
import { isTrailSuitability, normalizeTrailSuitability } from '@/lib/trail-suitability';
import { parseGPX } from '@/lib/gpx-parser';
import { DEFAULT_TRAIL_SPORT } from '@/services/constants/sports';
import { buildBrandedEmail, getAppUrl } from '@/lib/email-templates';
import { getUniqueTrailSlug } from '@/lib/trail-slug';
import { rateLimit } from '@/lib/rate-limit';
import { isAllowedImageUrl } from '@/lib/image-url';
import { normalizeYouTubeVideoUrl } from '@/lib/youtube-video';
import { isValidTrailVerificationDate, normalizeTrailContentText } from '@/lib/trail-content';

const MAX_TRAIL_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_TRAIL_IMAGES = 12;
const MAX_TEXT_URL_LENGTH = 2000;
const MAX_TRAIL_IMAGE_LENGTH = 500_000;
const PUBLIC_TRAILS_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
};
const EVENT_ROUTE_SEARCH_TERMS = ['kora'];

function getEventRouteRankSql(alias = 't') {
  return `
    CASE
      WHEN lower(concat_ws(' ', ${alias}.name, ${alias}.slug)) LIKE '%kora%' THEN 1
      ELSE 0
    END
  `;
}

function parseOptionalNumber(raw: string | null) {
  if (!raw || !raw.trim()) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeKomootEmbedInput(raw: string) {
  const value = raw.trim();
  if (!value) return '';
  if (value.includes('<iframe')) {
    const match = value.match(/src=["']([^"']+)["']/i);
    return match?.[1]?.trim() || '';
  }
  return value;
}

export async function GET(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    const currentUserResult = auth?.sub
      ? await pool.query('SELECT role FROM users WHERE id = $1 LIMIT 1', [auth.sub])
      : { rows: [] };
    const currentRole = currentUserResult.rows[0]?.role as string | undefined;
    const searchParams = request.nextUrl.searchParams;
    const search = (searchParams.get('search') || '').trim();
    const purpose = (searchParams.get('purpose') || '').trim();
    const difficulty = searchParams.get('difficulty');
    const location = searchParams.get('location');
    const sport = searchParams.get('sport_type') || searchParams.get('sport');
    const lat = parseOptionalNumber(searchParams.get('lat'));
    const lng = parseOptionalNumber(searchParams.get('lng'));
    const radiusKm = parseOptionalNumber(searchParams.get('radiusKm'));
    const hasUserCoords = lat !== null && lng !== null;
    const sort = (searchParams.get('sort') || '').trim();
    const randomSeed = (searchParams.get('randomSeed') || '').trim();
    const excludeEventRoutes = searchParams.get('excludeEventRoutes') === 'true';
    const distanceMinRaw = searchParams.get('distanceMin');
    const distanceMaxRaw = searchParams.get('distanceMax');
    const rideProfile = (searchParams.get('rideProfile') || '').trim();
    const status = searchParams.get('status');
    const hazardous = searchParams.get('hazardous') === 'true';
    const page = Math.max(1, Number(searchParams.get('page') || '1') || 1);
    const offsetParam = parseOptionalNumber(searchParams.get('offset'));
    const pageSizeRaw = Number(searchParams.get('pageSize') || '12') || 12;
    const pageSize = Math.min(50, Math.max(1, pageSizeRaw));
    const offset =
      offsetParam !== null && offsetParam >= 0
        ? Math.floor(offsetParam)
        : (page - 1) * pageSize;
    const searchTokens = search
      .toLowerCase()
      .split(/[\s,./_-]+/)
      .map((token) => token.trim())
      .filter((token) => token.length >= 2)
      .slice(0, 8);
    const isEventRouteSearch = searchTokens.some((token) =>
      EVENT_ROUTE_SEARCH_TERMS.includes(token)
    );

    let whereClause = ' WHERE 1=1';
    const params: any[] = [];
    let paramIndex = 1;
    let distanceExpr = 'NULL::double precision';
    let distanceOrderBy = '';
    let searchRelevanceOrder = '';

    if (hasUserCoords) {
      const latParam = paramIndex++;
      params.push(lat);
      const lngParam = paramIndex++;
      params.push(lng);
      distanceExpr = `
        6371 * acos(
          LEAST(
            1,
            GREATEST(
              -1,
              cos(radians($${latParam})) * cos(radians(t.latitude)) *
              cos(radians(t.longitude) - radians($${lngParam})) +
              sin(radians($${latParam})) * sin(radians(t.latitude))
            )
          )
        )
      `;
      distanceOrderBy = 'distance_from_user_km ASC NULLS LAST, t.name ASC';

      if (radiusKm !== null && radiusKm > 0) {
        whereClause += ` AND t.latitude IS NOT NULL AND t.longitude IS NOT NULL AND (${distanceExpr}) <= $${paramIndex}`;
        params.push(radiusKm);
        paramIndex++;
      }
    }

    // Temporary: hide local tours from the main listing.
    whereClause += ` AND t.sport_type NOT IN ('local_tour')`;
    if (excludeEventRoutes) {
      whereClause += ` AND ${getEventRouteRankSql()} = 0`;
    }

    if (search) {
      const searchPatternParam = paramIndex++;
      const searchTermParam = paramIndex++;
      const searchTokensParam = paramIndex++;
      whereClause += ` AND (
        t.name ILIKE $${searchPatternParam}
        OR t.slug ILIKE $${searchPatternParam}
        OR COALESCE(t.description, '') ILIKE $${searchPatternParam}
        OR t.location ILIKE $${searchPatternParam}
        OR t.difficulty ILIKE $${searchPatternParam}
        OR t.sport_type ILIKE $${searchPatternParam}
        OR NOT EXISTS (
          SELECT 1
          FROM unnest($${searchTokensParam}::text[]) AS token
          WHERE lower(
            concat_ws(
              ' ',
              t.name,
              t.slug,
              t.location,
              t.difficulty,
              t.sport_type,
              COALESCE(t.description, '')
            )
          ) NOT LIKE '%' || token || '%'
        )
        OR EXISTS (
          SELECT 1
          FROM trail_organizations search_to
          JOIN organizations search_org ON search_org.id = search_to.organization_id
          WHERE search_to.trail_id = t.id
            AND search_org.is_active = TRUE
            AND (
              search_org.name ILIKE $${searchPatternParam}
              OR similarity(lower(search_org.name), lower($${searchTermParam})) >= 0.2
              OR word_similarity(lower($${searchTermParam}), lower(search_org.name)) >= 0.32
              OR NOT EXISTS (
                SELECT 1
                FROM unnest($${searchTokensParam}::text[]) AS token
                WHERE lower(search_org.name) NOT LIKE '%' || token || '%'
              )
            )
        )
        OR similarity(lower(COALESCE(t.name, '')), lower($${searchTermParam})) >= 0.2
        OR word_similarity(lower($${searchTermParam}), lower(COALESCE(t.name, ''))) >= 0.32
        OR similarity(lower(COALESCE(t.location, '')), lower($${searchTermParam})) >= 0.2
        OR word_similarity(lower($${searchTermParam}), lower(COALESCE(t.location, ''))) >= 0.32
        OR similarity(lower(COALESCE(t.description, '')), lower($${searchTermParam})) >= 0.16
      )`;
      params.push(`%${search}%`);
      params.push(search);
      params.push(searchTokens.length > 0 ? searchTokens : [search.toLowerCase()]);
      searchRelevanceOrder = `
        GREATEST(
          CASE WHEN t.name ILIKE $${searchPatternParam} THEN 1.0 ELSE 0.0 END,
          CASE WHEN t.slug ILIKE $${searchPatternParam} THEN 0.96 ELSE 0.0 END,
          CASE WHEN t.location ILIKE $${searchPatternParam} THEN 0.9 ELSE 0.0 END,
          CASE WHEN EXISTS (
            SELECT 1
            FROM trail_organizations search_to
            JOIN organizations search_org ON search_org.id = search_to.organization_id
            WHERE search_to.trail_id = t.id
              AND search_org.is_active = TRUE
              AND search_org.name ILIKE $${searchPatternParam}
          ) THEN 0.86 ELSE 0.0 END,
          CASE WHEN NOT EXISTS (
            SELECT 1
            FROM unnest($${searchTokensParam}::text[]) AS token
            WHERE lower(concat_ws(' ', t.name, t.slug, t.location, t.difficulty, t.sport_type)) NOT LIKE '%' || token || '%'
          ) THEN 0.82 ELSE 0.0 END,
          similarity(lower(COALESCE(t.name, '')), lower($${searchTermParam}))::double precision,
          word_similarity(lower($${searchTermParam}), lower(COALESCE(t.name, '')))::double precision,
          similarity(lower(COALESCE(t.location, '')), lower($${searchTermParam}))::double precision,
          word_similarity(lower($${searchTermParam}), lower(COALESCE(t.location, '')))::double precision,
          similarity(lower(COALESCE(t.description, '')), lower($${searchTermParam}))::double precision
        ) DESC,
      `;
    }

    if (difficulty) {
      whereClause += ` AND difficulty = $${paramIndex}`;
      params.push(difficulty);
      paramIndex++;
    }

    if (location) {
      whereClause += ` AND location ILIKE $${paramIndex}`;
      params.push(`%${location}%`);
      paramIndex++;
    }

    if (sport) {
      whereClause += ` AND sport_type = $${paramIndex}`;
      params.push(sport);
      paramIndex++;
    }
    const sportsParam = (searchParams.get('sports') || '').trim();
    if (sportsParam) {
      const sports = sportsParam
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      if (sports.length > 0) {
        whereClause += ` AND t.sport_type = ANY($${paramIndex}::text[])`;
        params.push(sports);
        paramIndex++;
      }
    }

    if (distanceMinRaw) {
      const min = Number(distanceMinRaw);
      if (Number.isFinite(min)) {
        whereClause += ` AND t.distance_km IS NOT NULL AND t.distance_km >= $${paramIndex}`;
        params.push(min);
        paramIndex++;
      }
    }

    if (distanceMaxRaw) {
      const max = Number(distanceMaxRaw);
      if (Number.isFinite(max)) {
        whereClause += ` AND t.distance_km IS NOT NULL AND t.distance_km <= $${paramIndex}`;
        params.push(max);
        paramIndex++;
      }
    }

    if (rideProfile === 'short') {
      whereClause += ` AND COALESCE(t.distance_km, 0) <= 30 AND COALESCE(t.elevation_gain_m, 0) <= 500`;
    } else if (rideProfile === 'medium') {
      whereClause += ` AND COALESCE(t.distance_km, 0) > 30 AND COALESCE(t.distance_km, 0) <= 60 AND COALESCE(t.elevation_gain_m, 0) > 500 AND COALESCE(t.elevation_gain_m, 0) <= 1200`;
    } else if (rideProfile === 'long') {
      whereClause += ` AND (COALESCE(t.distance_km, 0) > 60 OR COALESCE(t.elevation_gain_m, 0) > 1200)`;
    }

    if (hazardous) {
      whereClause += ` AND t.is_hazardous = TRUE`;
    }

    if (currentRole === 'admin' && status) {
      whereClause += ` AND status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    } else if (currentRole === 'admin') {
      whereClause += ` AND status = 'approved'`;
    } else if (currentRole === 'expert') {
      whereClause += ` AND (status = 'approved' AND is_hidden = FALSE OR t.submitted_by_user_id = $${paramIndex})`;
      params.push(auth?.sub ?? '');
      paramIndex++;
    } else {
      whereClause += ` AND status = 'approved' AND is_hidden = FALSE`;
    }

    const countParams = [...params];

    if (purpose === 'request') {
      const requestQuery = `
        SELECT t.id, t.name, t.sport_type
        FROM trails t
        ${whereClause}
        ORDER BY t.name ASC
      `;
      const result = await pool.query(requestQuery, params);
      return NextResponse.json(
        { trails: result.rows || [] },
        { status: 200, headers: auth ? undefined : PUBLIC_TRAILS_CACHE_HEADERS }
      );
    }

    const baseOrderBy = (() => {
      switch (sort) {
        case 'random': {
          if (randomSeed) {
            const seedParam = paramIndex++;
            params.push(randomSeed);
            return `md5($${seedParam}::text || t.id::text) ASC`;
          }
          return 't.created_at DESC, t.name ASC';
        }
        case 'nearest':
          return hasUserCoords ? distanceOrderBy : 't.name ASC';
        case 'name_desc':
          return 't.name DESC';
        case 'distance_asc':
          return 't.distance_km ASC NULLS LAST, t.name ASC';
        case 'distance_desc':
          return 't.distance_km DESC NULLS LAST, t.name ASC';
        case 'elevation_asc':
          return 't.elevation_gain_m ASC NULLS LAST, t.name ASC';
        case 'elevation_desc':
          return 't.elevation_gain_m DESC NULLS LAST, t.name ASC';
        case 'newest':
          return 't.created_at DESC, t.name ASC';
        case '':
          return 't.created_at DESC, t.name ASC';
        case 'name_asc':
        default:
          return 't.name ASC';
      }
    })();
    const eventRouteOrder = !excludeEventRoutes && !isEventRouteSearch
      ? `${getEventRouteRankSql()} ASC, `
      : '';
    const orderBy = searchRelevanceOrder
      ? `${eventRouteOrder}${searchRelevanceOrder} ${baseOrderBy}`
      : `${eventRouteOrder}${baseOrderBy}`;

    const listQuery = `
      SELECT
        t.id,
        t.slug,
        t.name,
        LEFT(t.description, 240) AS description,
        t.difficulty,
        t.sport_type,
        t.location,
        t.is_hazardous,
        t.distance_km,
        t.elevation_gain_m,
        t.estimated_time_hours,
        t.image_url,
        t.trail_images,
        t.komoot_embed_url,
        t.is_hidden,
        built_org.organization_name AS built_by_org_name,
        verified_org.organization_name AS verified_by_org_name,
        maintained_org.organization_name AS maintained_by_org_name,
        COALESCE(associated_experts.expert_count, 0)::int AS associated_expert_count,
        COALESCE(trail_builders.builder_count, 0)::int AS trail_builder_count,
        COALESCE(active_campaigns.campaign_count, 0)::int AS campaign_count,
        COALESCE(tr.review_count, 0) AS review_count,
        COALESCE(tr.average_rating, 0) AS average_rating
      FROM trails t
      LEFT JOIN (
        SELECT
          trail_id,
          AVG(rating)::float AS average_rating,
          COUNT(*)::int AS review_count
        FROM trail_reviews
        GROUP BY trail_id
      ) tr ON tr.trail_id = t.id
      LEFT JOIN LATERAL (
        SELECT o.name AS organization_name
        FROM trail_organizations to2
        JOIN organizations o ON o.id = to2.organization_id
        WHERE to2.trail_id = t.id
          AND to2.relation_type = 'built_by'
          AND o.is_active = TRUE
        ORDER BY to2.is_primary DESC, to2.created_at DESC
        LIMIT 1
      ) built_org ON TRUE
      LEFT JOIN LATERAL (
        SELECT o.name AS organization_name
        FROM trail_organizations to2
        JOIN organizations o ON o.id = to2.organization_id
        WHERE to2.trail_id = t.id
          AND to2.relation_type = 'verified_by'
          AND o.is_active = TRUE
        ORDER BY to2.is_primary DESC, to2.created_at DESC
        LIMIT 1
      ) verified_org ON TRUE
      LEFT JOIN LATERAL (
        SELECT o.name AS organization_name
        FROM trail_organizations to2
        JOIN organizations o ON o.id = to2.organization_id
        WHERE to2.trail_id = t.id
          AND to2.relation_type = 'maintained_by'
          AND o.is_active = TRUE
        ORDER BY to2.is_primary DESC, to2.created_at DESC
        LIMIT 1
      ) maintained_org ON TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS expert_count
        FROM expert_trails et
        JOIN users u ON u.id = et.expert_user_id
        WHERE et.trail_id = t.id
          AND u.role = 'expert'
          AND COALESCE(u.is_hidden, FALSE) = FALSE
      ) associated_experts ON TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(DISTINCT to2.organization_id)::int AS builder_count
        FROM trail_organizations to2
        JOIN organizations o ON o.id = to2.organization_id
        WHERE to2.trail_id = t.id
          AND o.is_active = TRUE
      ) trail_builders ON TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS campaign_count
        FROM fundraising_campaigns fc
        JOIN organizations o ON o.id = fc.organization_id
        WHERE fc.trail_id = t.id
          AND fc.status IN ('active', 'looking_for_funds')
          AND o.is_active = TRUE
      ) active_campaigns ON TRUE
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;
    const listParams = [...params, pageSize, offset];

    const countQuery = `SELECT COUNT(*)::int AS total FROM trails t ${whereClause}`;

    const [result, countResult] = await Promise.all([
      pool.query(listQuery, listParams),
      pool.query(countQuery, countParams),
    ]);
    const trails: Trail[] = result.rows;
    const total = countResult.rows[0]?.total || 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    return NextResponse.json(
      {
        trails,
        pagination: {
          page: Math.floor(offset / pageSize) + 1,
          pageSize,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
        },
      },
      { status: 200, headers: auth ? undefined : PUBLIC_TRAILS_CACHE_HEADERS }
    );
  } catch (error) {
    console.error('Error fetching trails:', error);
    return NextResponse.json(
      { error: 'Failed to fetch trails' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const limited = await rateLimit(request, 'trail-create', 5, 60);
    if (limited) return limited;

    const auth = getAuthFromRequest(request);
    if (!auth?.sub) {
      return NextResponse.json({ error: 'Sign in to submit trails.' }, { status: 401 });
    }

    // Resolve permissions from the current account record so an old signed token
    // cannot retain permissions after a role change or account removal.
    const submitterResult = await pool.query(
      'SELECT id, name, email, role, is_verified_expert FROM users WHERE id = $1 LIMIT 1',
      [auth.sub]
    );
    const submitter = submitterResult.rows[0];
    if (!submitter) {
      return NextResponse.json({ error: 'Sign in to submit trails.' }, { status: 401 });
    }
    if (!['participant', 'expert', 'admin'].includes(submitter.role)) {
      return NextResponse.json({ error: 'Your account cannot submit trails.' }, { status: 403 });
    }

    // Parse the form data first to check required fields
    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { error: 'GPX upload is required. Submit as multipart/form-data.' },
        { status: 400 }
      );
    }

    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > MAX_TRAIL_UPLOAD_BYTES * 2) {
      return NextResponse.json(
        { error: 'Upload is too large. Please use a smaller GPX file.' },
        { status: 413 }
      );
    }

    const formData = await request.formData();

    const name = String(formData.get('name') || '').trim();
    const description = String(formData.get('description') || '').trim();
    const difficulty = String(formData.get('difficulty') || '').trim();
    const location = String(formData.get('location') || '').trim();
    const sport_type =
      String(formData.get('sport_type') || '').trim() || DEFAULT_TRAIL_SPORT;
    const howToGetThere = normalizeTrailContentText(formData.get('how_to_get_there'), 'how_to_get_there');
    const waterStops = normalizeTrailContentText(formData.get('water_stops'), 'water_stops');
    const repairStops = normalizeTrailContentText(formData.get('repair_stops'), 'repair_stops');
    const bestSeason = normalizeTrailContentText(formData.get('best_season'), 'best_season');
    const lastVerifiedAt = String(formData.get('last_verified_at') || '').trim() || null;
    const trailContentError = [
      howToGetThere.error,
      waterStops.error,
      repairStops.error,
      bestSeason.error,
    ].find(Boolean);
    if (trailContentError) {
      return NextResponse.json({ error: trailContentError }, { status: 400 });
    }
    if (!isValidTrailVerificationDate(lastVerifiedAt)) {
      return NextResponse.json(
        { error: 'Enter a valid last verified date that is not in the future.' },
        { status: 400 }
      );
    }
    if (lastVerifiedAt && submitter.role !== 'admin' && !submitter.is_verified_expert) {
      return NextResponse.json(
        { error: 'Only verified guides or admins can set the last verified date.' },
        { status: 403 }
      );
    }
    const image_url = String(formData.get('image_url') || '').trim();
    const komoot_embed_url = normalizeKomootEmbedInput(
      String(formData.get('komoot_embed_url') || '')
    );
    const rawYouTubeVideoUrl = String(formData.get('youtube_video_url') || '').trim();
    const youtube_video_url = normalizeYouTubeVideoUrl(rawYouTubeVideoUrl);
    const rawTrailImages = String(formData.get('trail_images') || '').trim();
    let trailImagesInput: string[] = [];
    if (rawTrailImages) {
      try {
        const parsed = JSON.parse(rawTrailImages) as unknown;
        if (Array.isArray(parsed)) {
          trailImagesInput = parsed.filter(
            (value): value is string =>
              typeof value === 'string' &&
              value.length > 0 &&
              isAllowedImageUrl(value, MAX_TRAIL_IMAGE_LENGTH)
          ).slice(0, MAX_TRAIL_IMAGES);
        }
      } catch {
        trailImagesInput = [];
      }
    }
    const estimated_time_hours = parseOptionalNumber(
      String(formData.get('estimated_time_hours') || '')
    );
    const distanceOverride = parseOptionalNumber(
      String(formData.get('distance_km') || '')
    );
    const elevationOverride = parseOptionalNumber(
      String(formData.get('elevation_gain_m') || '')
    );
    const latitudeOverride = parseOptionalNumber(
      String(formData.get('latitude') || '')
    );
    const longitudeOverride = parseOptionalNumber(
      String(formData.get('longitude') || '')
    );

    if (
      (latitudeOverride !== null && (latitudeOverride < -90 || latitudeOverride > 90)) ||
      (longitudeOverride !== null && (longitudeOverride < -180 || longitudeOverride > 180)) ||
      (distanceOverride !== null && (distanceOverride < 0 || distanceOverride > 100_000)) ||
      (elevationOverride !== null && (elevationOverride < 0 || elevationOverride > 100_000)) ||
      (estimated_time_hours !== null && (estimated_time_hours < 0 || estimated_time_hours > 100_000))
    ) {
      return NextResponse.json({ error: 'Trail measurements are outside the allowed range.' }, { status: 400 });
    }

    const rawSafety = String(formData.get('safety_labels') || '').trim();
    let safetyLabelsInput: unknown = [];
    if (rawSafety) {
      try {
        safetyLabelsInput = JSON.parse(rawSafety);
      } catch {
        safetyLabelsInput = [];
      }
    }

    const rawSuitableActivities = String(formData.get('suitable_activities') || '').trim();
    let suitableActivitiesInput: unknown = [];
    if (rawSuitableActivities) {
      try {
        suitableActivitiesInput = JSON.parse(rawSuitableActivities);
      } catch {
        return NextResponse.json({ error: 'Choose valid trail suitability activities.' }, { status: 400 });
      }
    }
    if (
      !Array.isArray(suitableActivitiesInput) ||
      suitableActivitiesInput.some((value) => !isTrailSuitability(value))
    ) {
      return NextResponse.json({ error: 'Choose valid trail suitability activities.' }, { status: 400 });
    }
    const suitableActivities = normalizeTrailSuitability(suitableActivitiesInput).filter(
      (activity) => activity !== sport_type
    );

    const gpxFile = formData.get('gpx_file') as File | null;
    if (!gpxFile) {
      return NextResponse.json(
        { error: 'GPX file is required.' },
        { status: 400 }
      );
    }
    if (!gpxFile.name.toLowerCase().endsWith('.gpx')) {
      return NextResponse.json(
        { error: 'Only GPX files are supported.' },
        { status: 400 }
      );
    }
    if (gpxFile.size > MAX_TRAIL_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'GPX file is too large. Please keep it under 2 MB.' },
        { status: 413 }
      );
    }

    if (!name || !difficulty || !location || !sport_type) {
      return NextResponse.json(
        { error: 'Missing required fields: name, difficulty, location, sport_type' },
        { status: 400 }
      );
    }
    if (
      name.length > 160 ||
      description.length > 5000 ||
      difficulty.length > 80 ||
      location.length > 240 ||
      sport_type.length > 80 ||
      komoot_embed_url.length > MAX_TEXT_URL_LENGTH ||
      rawYouTubeVideoUrl.length > MAX_TEXT_URL_LENGTH
    ) {
      return NextResponse.json(
        { error: 'Trail details are too long.' },
        { status: 400 }
      );
    }
    if (rawYouTubeVideoUrl && !youtube_video_url) {
      return NextResponse.json(
        { error: 'Enter a valid YouTube video URL or embed link.' },
        { status: 400 }
      );
    }
    if (image_url && !isAllowedImageUrl(image_url, MAX_TRAIL_IMAGE_LENGTH)) {
      return NextResponse.json(
        { error: 'Trail cover image must be a valid HTTPS image URL or a compressed image upload under 500 KB.' },
        { status: 400 }
      );
    }

    const nameCheck = await pool.query(
      'SELECT id FROM trails WHERE LOWER(name) = LOWER($1) LIMIT 1',
      [name]
    );
    if (nameCheck.rows.length > 0) {
      return NextResponse.json(
        { error: 'Trail name already exists. Please choose another name.' },
        { status: 409 }
      );
    }

    const isAdmin = submitter.role === 'admin';
    const isExpert = submitter.role === 'expert';
    const slug = await getUniqueTrailSlug(pool, name);

    const gpxText = await gpxFile.text();
    if (gpxText.length > MAX_TRAIL_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'GPX file is too large. Please keep it under 2 MB.' },
        { status: 413 }
      );
    }

    const routeData = await parseGPX(gpxText);
    const firstPoint = routeData.coordinates[0];
    const latitude = latitudeOverride ?? firstPoint?.latitude ?? null;
    const longitude = longitudeOverride ?? firstPoint?.longitude ?? null;
    const distance_km = distanceOverride ?? routeData.totalDistance ?? null;
    const elevation_gain_m =
      elevationOverride ?? routeData.elevationGain ?? null;

    const submitterEmail = submitter.email;
    const submitterVerified = Boolean(submitter.is_verified_expert);

    // Auto-approve trails created by admins or experts (unverified experts are hidden first)
    const shouldAutoApprove = isAdmin || isExpert;
    const trailStatus = shouldAutoApprove ? 'approved' : 'pending';
    const isHidden = isExpert && !submitterVerified;

    const result = await pool.query(
      `
      INSERT INTO trails (
        name, slug, description, difficulty, location, latitude, longitude,
        distance_km, elevation_gain_m, estimated_time_hours, image_url, trail_images, komoot_embed_url, youtube_video_url, safety_labels, route_data, sport_type, suitable_activities,
        status, submitted_by_user_id, approved_by_admin_id, approved_at, is_hidden,
        how_to_get_there, water_stops, repair_stops, best_season, last_verified_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28::date)
      RETURNING *
      `,
      [
        name,
        slug,
        description || null,
        difficulty,
        location,
        latitude,
        longitude,
        distance_km,
        elevation_gain_m,
        estimated_time_hours ?? null,
        image_url || trailImagesInput[0] || null,
        trailImagesInput,
        komoot_embed_url || null,
        youtube_video_url,
        // Public: anyone can submit safety labels; admins can still edit later.
        normalizeSafetyLabels(safetyLabelsInput),
        JSON.stringify(routeData),
        sport_type,
        suitableActivities,
        trailStatus,
        auth.sub,
        isAdmin ? auth.sub : null,
        isAdmin ? new Date() : null,
        isHidden,
        howToGetThere.value,
        waterStops.value,
        repairStops.value,
        bestSeason.value,
        lastVerifiedAt,
      ]
    );

    // Send notification email for pending trails
    if (trailStatus === 'pending') {
      const adminEmail =
        (process.env.ADMIN_EMAIL || process.env.NEXT_PUBLIC_ADMIN_EMAIL || '').trim();
      const adminEmails = adminEmail ? [adminEmail] : [];
      const { sendEmailSafe } = await import('@/lib/email');
      const approvalEmail = buildBrandedEmail({
        subject: 'Trail approval needed',
        appUrl: getAppUrl(),
        headline: 'Trail approval needed',
        subhead: escapeHtml(name),
        bodyHtml: `A new trail has been submitted for approval.<br/><br/><strong>Trail:</strong> ${escapeHtml(name)}<br/><strong>Sport:</strong> ${escapeHtml(sport_type)}<br/><strong>Submitted by:</strong> ${escapeHtml(submitter.name || 'Participant')} (${escapeHtml(submitterEmail || 'No email')})<br/><strong>Location:</strong> ${escapeHtml(location)}<br/>Please review in the admin console.`,
        bodyText: `A new trail has been submitted for approval.\n\nTrail: ${name}\nSport: ${sport_type}\nSubmitted by: ${submitter.name || 'Participant'} (${submitterEmail || 'No email'})\nLocation: ${location}\nPlease review in admin console.`,
      });
      const dedupeKey = `trail-approval:${name}:${sport_type}:${submitterEmail || 'anonymous'}`;
      if (adminEmails.length > 0) {
        await Promise.all(
          adminEmails.map((to: string) =>
            sendEmailSafe({
              to,
              ...approvalEmail,
              dedupeKey,
            })
          )
        );
      }
    }

    return NextResponse.json(
      {
        trail: result.rows[0],
        requiresApproval: trailStatus === 'pending',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating trail:', error);
    return NextResponse.json(
      { error: 'Failed to create trail' },
      { status: 500 }
    );
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}
