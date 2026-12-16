import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import pool from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

const roles = ['rider', 'guide', 'organization', 'exploring'] as const;
const desiredFeatures = [
  'better_trail_details',
  'group_rides',
  'guided_rides',
  'local_services',
  'organization_pages',
  'trail_conditions',
  'more_nepali_content',
] as const;
const rideTypes = [
  'easy_social_ride',
  'beginner_skills',
  'guided_trail_ride',
  'multi_day_tour',
  'women_only_ride',
  'training_ride',
] as const;
const intent = z.enum(['yes', 'maybe', 'not_now']);

const surveySchema = z.object({
  audience_roles: z.array(z.enum(roles)).min(1).max(3),
  satisfaction_rating: z.number().int().min(1).max(5),
  desired_features: z.array(z.enum(desiredFeatures)).max(7).default([]),
  ride_intent: intent.nullable().optional(),
  ride_types: z.array(z.enum(rideTypes)).max(6).default([]),
  guide_listing_intent: intent.nullable().optional(),
  organization_listing_intent: intent.nullable().optional(),
  other_feedback: z.string().trim().max(1200).default(''),
});

export async function POST(request: NextRequest) {
  try {
    const limited = await rateLimit(request, 'platform-survey', 10, 60 * 60);
    if (limited) return limited;

    const parsed = surveySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Please check the survey answers and try again.' }, { status: 400 });
    }
    const answer = parsed.data;
    const rolesSelected = new Set(answer.audience_roles);
    if (rolesSelected.has('exploring') && answer.audience_roles.length > 1) {
      return NextResponse.json({ error: 'Choose “Just exploring” on its own, or select the roles that fit you.' }, { status: 400 });
    }
    if (rolesSelected.has('rider') && !answer.ride_intent) {
      return NextResponse.json({ error: 'Please tell us whether you would join a ride.' }, { status: 400 });
    }
    if (rolesSelected.has('guide') && !answer.guide_listing_intent) {
      return NextResponse.json({ error: 'Please tell us whether you would list guide services.' }, { status: 400 });
    }
    if (rolesSelected.has('organization') && !answer.organization_listing_intent) {
      return NextResponse.json({ error: 'Please tell us whether your organization would register.' }, { status: 400 });
    }

    await pool.query(
      `INSERT INTO platform_survey_responses (
        audience_roles, satisfaction_rating, desired_features, ride_intent,
        ride_types, guide_listing_intent, organization_listing_intent, other_feedback
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        answer.audience_roles,
        answer.satisfaction_rating,
        answer.desired_features,
        rolesSelected.has('rider') ? answer.ride_intent : null,
        rolesSelected.has('rider') ? answer.ride_types : [],
        rolesSelected.has('guide') ? answer.guide_listing_intent : null,
        rolesSelected.has('organization') ? answer.organization_listing_intent : null,
        answer.other_feedback || null,
      ]
    );

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error('Failed to save platform survey response:', error);
    return NextResponse.json({ error: 'Unable to save the survey right now.' }, { status: 500 });
  }
}
