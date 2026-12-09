# Organization Subscriptions

Organization subscriptions are free during the current pilot. Verified, active organizations can
publish up to three active services and one monthly promotion for a ride, event, or service. Paid
subscriptions and payment submission are paused. Marketplace listings, fundraising campaigns, and
organization ride programs remain behind the paid-feature gate for a future launch.

## Admin Flow

Admins can still view the historical payment setup from the Admin Operations panel, but payment
intake is disabled in application code during the free pilot.

- Upload or replace the payment QR.
- Edit the payment note shown to organizations.
- Enable or pause subscription payment submissions.
- Review submitted payment proofs.
- Approve payments to activate or extend the organization subscription.
- Reject payments with a required admin note so the organization knows what to fix.

Payment settings are stored in `platform_subscription_settings` and served by
`/api/organization-subscription-settings`. The public `GET` response lets the organization payment
page show the current QR, note, and payment availability. The admin-only `PATCH` route updates the
QR, note, enabled state, and updater.

## Organization Flow

Organization owners and admins visit `/organizations/me/subscription` for the free-pilot feature
summary.

- Verified, active organizations can publish up to three active service listings.
- Verified, active organizations can publish one event or service promotion per month.
- The API rejects subscription payment submissions while the free pilot is active.

## Access Rules

An organization can use revenue features only when all of these are true:

- The organization is active.
- The organization is verified.
- The subscription status is `trialing` or `active`.
- The subscription expiry is empty or in the future.

The shared entitlement helper is `src/lib/organization-access.ts`.

Server-side gates currently protect:

- Marketplace listing creation and activation.
- Organization cycling service creation and activation.
- Fundraising campaign creation and public activation.
- Monthly organization promotions.
- Organization ride-program creation and activation.

These checks live in the API/data layer. UI controls may hide unavailable actions for convenience,
but the API remains the source of truth.

## Database

Subscription schema lives in:

- `database/migrations/067_add_organization_subscriptions.sql`
- `database/migrations/068_create_organization_subscription_payments.sql`
- `database/migrations/069_create_organization_promotions.sql`
- `database/migrations/070_create_platform_subscription_settings.sql`

Relevant tables and columns:

- `organizations.subscription_status`
- `organizations.subscription_plan`
- `organizations.subscription_expires_at`
- `organization_subscription_payments`
- `organization_promotions`
- `platform_subscription_settings`

## Testing Checklist

1. Confirm the public plan page and organization dashboard state that subscriptions are free.
2. Confirm the payment page does not expose a QR code and the payment submission API rejects new
   proofs.
3. As a verified organization, create three active services and confirm a fourth is rejected.
4. Pause one service and confirm another service can then be published.
5. Publish one promotion in a month and confirm a second active promotion in that month is
   rejected.
6. Confirm unverified or inactive organizations cannot publish services or promotions.
7. Confirm marketplace listings, campaigns, and organization ride programs remain gated.
