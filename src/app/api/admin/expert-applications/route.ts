import { NextRequest, NextResponse } from 'next/server';
import { revalidatePublicTrailPages } from '@/lib/revalidate-public-trail-pages';
import bcrypt from 'bcryptjs';
import pool from '@/lib/db';
import { createTempPassword, getAuthFromRequest } from '@/lib/auth';
import type { UserRole } from '@/types';
import { sendEmailSafe } from '@/lib/email';
import { buildBrandedEmail, getAppUrl } from '@/lib/email-templates';

type ExpertApplicationStatus = 'pending' | 'approved' | 'rejected';

export async function GET(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status') as ExpertApplicationStatus | null;

    const params: any[] = [];
    let whereClause = '';

    if (status) {
      whereClause = 'WHERE status = $1';
      params.push(status);
    }

    const query = `
      SELECT
        ea.id,
        ea.name,
        ea.email,
        ea.city,
        ea.sports,
        ea.credentials,
        COALESCE(ea.verification_years_experience, u.verification_years_experience) AS verification_years_experience,
        COALESCE(ea.verification_certifications, u.verification_certifications) AS verification_certifications,
        COALESCE(ea.verification_guiding_history, u.verification_guiding_history) AS verification_guiding_history,
        COALESCE(ea.verification_safety_training, u.verification_safety_training) AS verification_safety_training,
        COALESCE(ea.verification_achievements, u.verification_achievements) AS verification_achievements,
        COALESCE(ea.verification_strava_url, u.verification_strava_url) AS verification_strava_url,
        COALESCE(ea.verification_links, u.verification_links) AS verification_links,
        ea.status,
        ea.created_at,
        ea.reviewed_at
      FROM expert_applications ea
      LEFT JOIN users u ON u.email = ea.email
      ${whereClause}
      ORDER BY ea.created_at DESC
    `;

    const result = await pool.query(query, params);
    return NextResponse.json({ applications: result.rows }, { status: 200 });
  } catch (error) {
    console.error('Error fetching expert applications:', error);
    return NextResponse.json(
      { error: 'Failed to fetch expert applications' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { id, status } = body as {
      id?: string;
      status?: ExpertApplicationStatus;
    };

    if (!id || !status) {
      return NextResponse.json(
        { error: 'Missing required fields: id, status' },
        { status: 400 }
      );
    }

    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status value' },
        { status: 400 }
      );
    }

    const client = await pool.connect();
    let tempPassword: string | null = null;
    let expertUserId: string | null = null;

    try {
      await client.query('BEGIN');

      const updatedApp = await client.query(
        `
        UPDATE expert_applications
        SET status = $1,
            reviewed_at = NOW(),
            reviewed_by_admin_id = $3
        WHERE id = $2
        RETURNING id, name, email, city, sports, credentials,
                  verification_years_experience, verification_certifications, verification_guiding_history, verification_safety_training, verification_achievements, verification_strava_url, verification_links,
                  status, reviewed_at, phone, phone_verified_at
      `,
        [status, id, auth.sub]
      );

      const application = updatedApp.rows[0];
      if (!application) {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { error: 'Application not found' },
          { status: 404 }
        );
      }

      if (status === 'approved') {
        const existingUser = await client.query(
          'SELECT id, role FROM users WHERE email = $1 LIMIT 1',
          [application.email]
        );

        if (application.phone) {
          const phoneOwner = await client.query(
            'SELECT id FROM users WHERE phone = $1 LIMIT 1',
            [application.phone]
          );
          const currentUserId = existingUser.rows[0]?.id as string | undefined;
          if (
            phoneOwner.rows.length > 0 &&
            (!currentUserId || phoneOwner.rows[0].id !== currentUserId)
          ) {
            await client.query('ROLLBACK');
            return NextResponse.json(
              { error: 'Phone number is already in use by another account.' },
              { status: 409 }
            );
          }
        }

        if (existingUser.rows.length === 0) {
          tempPassword = createTempPassword();
          const passwordHash = await bcrypt.hash(tempPassword, 10);
          const sportsJson = Array.isArray(application.sports)
            ? JSON.stringify(application.sports)
            : null;

          const createdUser = await client.query(
            `
            INSERT INTO users (
              name, email, password_hash, role, bio, city, sports, is_verified_expert, phone, phone_verified_at,
              verification_years_experience, verification_certifications, verification_guiding_history, verification_safety_training, verification_achievements, verification_strava_url, verification_links
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, TRUE, $8, $9, $10, $11, $12, $13, $14, $15, $16)
            RETURNING id
          `,
            [
              application.name,
              application.email,
              passwordHash,
              'expert' as UserRole,
              application.credentials,
              application.city,
              sportsJson,
              application.phone || null,
              application.phone_verified_at || null,
              application.verification_years_experience || null,
              application.verification_certifications || null,
              application.verification_guiding_history || null,
              application.verification_safety_training || null,
              application.verification_achievements || null,
              application.verification_strava_url || null,
              application.verification_links || null,
            ]
          );
          expertUserId = createdUser.rows[0]?.id ?? null;
        } else {
          await client.query(
            `
            UPDATE users
            SET role = 'expert',
                is_verified_expert = TRUE,
                city = COALESCE($2, city),
                sports = COALESCE($3::jsonb, sports),
                phone = COALESCE($4, phone),
                phone_verified_at = COALESCE($5, phone_verified_at),
                verification_years_experience = COALESCE($6, verification_years_experience),
                verification_certifications = COALESCE($7, verification_certifications),
                verification_guiding_history = COALESCE($8, verification_guiding_history),
                verification_safety_training = COALESCE($9, verification_safety_training),
                verification_achievements = COALESCE($10, verification_achievements),
                verification_strava_url = COALESCE($11, verification_strava_url),
                verification_links = COALESCE($12, verification_links)
            WHERE id = $1
          `,
            [
              existingUser.rows[0].id,
              application.city,
              Array.isArray(application.sports)
                ? JSON.stringify(application.sports)
                : null,
              application.phone || null,
              application.phone_verified_at || null,
              application.verification_years_experience || null,
              application.verification_certifications || null,
              application.verification_guiding_history || null,
              application.verification_safety_training || null,
              application.verification_achievements || null,
              application.verification_strava_url || null,
              application.verification_links || null,
            ]
          );
          expertUserId = existingUser.rows[0].id;
        }

        if (expertUserId) {
          await client.query(
            `
            UPDATE trails
            SET is_hidden = FALSE
            WHERE submitted_by_user_id = $1 AND is_hidden = TRUE
          `,
            [expertUserId]
          );
        }
      }

      await client.query('COMMIT');
      revalidatePublicTrailPages();

      if (status === 'approved') {
        const passwordNote = tempPassword
          ? `Your temporary password is: ${tempPassword}`
          : 'Your existing account has been upgraded to expert access.';
        const approvalEmail = buildBrandedEmail({
          subject: 'Your expert application is approved',
          appUrl: getAppUrl(),
          headline: 'Expert application approved',
          subhead: application.name || application.email,
          greetingName: application.name,
          bodyHtml: `Your expert application has been approved.<br/>${passwordNote}`,
          bodyText: `Your expert application has been approved. ${passwordNote}`,
          profilePath: '/experts/me',
          ctas: [
            { label: 'View expert profile', href: `${getAppUrl()}/experts/me`, variant: 'primary' },
            { label: 'Create an event', href: `${getAppUrl()}/events/create`, variant: 'secondary' },
            { label: 'Create a trail', href: `${getAppUrl()}/upload`, variant: 'secondary' },
          ],
        });
        await sendEmailSafe({
          to: application.email,
          ...approvalEmail,
          dedupeKey: `expert-application:approved:${application.id}:${application.email}`,
        });
      }

      if (status === 'rejected') {
        const rejectedEmail = buildBrandedEmail({
          subject: 'Your expert application was reviewed',
          appUrl: getAppUrl(),
          headline: 'Expert application update',
          subhead: application.name || application.email,
          greetingName: application.name,
          bodyHtml:
            'Your expert application is currently not approved. You can submit updated credentials and apply again.',
          bodyText:
            'Your expert application is currently not approved. You can submit updated credentials and apply again.',
          ctas: [
            { label: 'Reapply as expert', href: `${getAppUrl()}/experts/join`, variant: 'primary' },
            { label: 'Browse trails', href: `${getAppUrl()}/trails`, variant: 'secondary' },
          ],
        });
        await sendEmailSafe({
          to: application.email,
          ...rejectedEmail,
          dedupeKey: `expert-application:rejected:${application.id}:${application.email}`,
        });
      }

      return NextResponse.json(
        {
          application: {
            id: application.id,
            name: application.name,
            email: application.email,
            status: application.status,
            reviewed_at: application.reviewed_at,
          },
          tempPassword,
        },
        { status: 200 }
      );
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error updating expert application:', error);
    return NextResponse.json(
      { error: 'Failed to update application' },
      { status: 500 }
    );
  }
}
