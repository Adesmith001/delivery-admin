# Backend setup and operations

The dashboard repository owns the Supabase schema and v1 contracts. Customer and rider repositories copy contracts/api.ts and contracts/database.types.ts from the same release. Generate database types with node scripts/generate-types.mjs. This reads PostgreSQL catalogs after applying migrations to PGlite. Run npm run test:backend to exercise SQL transactions and row access policies. These tests supply an Auth shim and omit Supabase Storage, so hosted Auth, Storage, Realtime, Edge Functions and provider connectivity require staging verification.

## Local and staging setup

Install Docker and run npx supabase start, then npx supabase db reset. Use separate Supabase projects for staging and production. Link the intended project with npx supabase link --project-ref YOUR_PROJECT_REF, review migrations and apply with npx supabase db push. Seed sample data only in development. Seed zone circles and pickup address are illustrative and must be verified by the business before accepting live orders.

Create the first manager through Supabase Auth, then use the SQL editor as project owner to update public.profiles set role='manager' where id='YOUR_AUTH_USER_ID'. Subsequent staff invitations and roles are controlled by the manager dashboard.

Deploy staff-invite, bachs-checkout, bachs-webhook, bachs-refund and jobs using npx supabase functions deploy FUNCTION_NAME. Supabase supplies SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Configure server secrets with npx supabase secrets set --env-file PATH_TO_PRIVATE_ENV and never commit that file.

Required secrets are BACHS_API_KEY, BACHS_WEBHOOK_SECRET, CUSTOMER_PAYMENT_RETURN_URL, CUSTOMER_PAYMENT_CANCEL_URL, STAFF_INVITE_REDIRECT and a random JOBS_SECRET. Payment return/cancel URLs must be HTTPS pages that open the customer tracking screen. Use EXPO_ACCESS_TOKEN when enhanced push security is enabled. Use sandbox Bachs keys until pilot payment acceptance passes.

Configure Bachs to POST checkout, collection and refund events to /functions/v1/bachs-webhook. The endpoint verifies V2 HMAC signatures and five-minute timestamp freshness. An unmatched payment returns an error so Bachs retries after checkout reconciliation. Monitor failed webhook deliveries in Bachs and replay after repair. Refund state is finalized by refund webhooks. Unsupported refunds are marked for a manager to reimburse manually and record the transfer reference.

Schedule an HTTPS POST to /functions/v1/jobs every minute with Authorization: Bearer JOBS_SECRET, through Supabase Cron/pg_net or your hosting scheduler. It expires unpaid reservations, offers ready deliveries and sends pending push messages. Offers expire after 60 seconds. Dispatch uses pickup coordinates in settings, the nearest available rider with a location fresher than two minutes and accuracy within 100 metres, and a single active delivery per rider. Disable settings.auto_dispatch for manual assignment. Rejected and expired offers exclude that rider for that order. Staff can assign when candidates are exhausted.

## Release and recovery

Deploy additive backend migrations before app updates. Keep old RPC argument defaults compatible with installed apps. Keep a database backup before production migrations and rehearse restore in a separate project. Supabase project backups/PITR must be configured in the account before pilot. Dashboard exception queues surface expired offers, stale locations, payment exceptions, pending reimbursements and unreconciled cash. Failed delivery returns do not automatically restock food. Staff inspect returned goods and adjust stock explicitly.

The notification outbox uses two-minute leases, bounded retries and Expo ticket validation. Push remains best effort. Real-device acceptance must validate OS background limits, receipt delivery, account access, lost-network recovery and tracking ending at delivery. Actual Bachs sandbox payment/refund checks require merchant credentials. Automatic dispatch concurrency must additionally be tested with independent connections against staging PostgreSQL because PGlite's single connection verifies state invariants rather than real lock contention.

For Supabase Cron provisioning, create Vault secrets named delivery_project_url (project HTTPS URL) and delivery_jobs_secret (matching JOBS_SECRET), then run scripts/provision-jobs.sql in the SQL editor. Inspect cron.job_run_details and net._http_response after provisioning. The Supabase connector can apply these changes when CLI login is unavailable.

## Hosted verification

The schema and six Edge Functions have been deployed to project xknjwjqrhbeeziniyzkl. Run scripts/hosted-smoke.sql through the Supabase SQL editor or connector to verify transactional fixtures. It rolls back every fixture, including Auth users. Verified checks cover customer isolation, quotes, idempotent checkout, automatic dispatch, PIN privacy, cash delivery/reconciliation, payment deduplication, late payments, refund response races, aggregate variant stock restoration, and push-token reassignment.

Hosted advisors revealed project defaults directly granting function execution to API roles. The hardening migration explicitly revokes these grants, whitelists intended customer/staff RPCs, and limits payment/dispatch internals to service_role. Security advisor notices for intentionally callable authenticated SECURITY DEFINER RPCs remain expected because those functions enforce their own ownership or role checks. Private order_secrets, payment_events and notification_outbox intentionally have RLS with no client policies.

A real Bachs sandbox checkout request returned HTTP 201 with a hosted checkout URL. Collection and refund of sandbox funds still require an actual payment rehearsal. Payment-return redirects with HTTP 302 to the installed customer's delivery-customer scheme. Shared Supabase domains rewrite HTML as plain text, so the function uses a redirect. Configure both payment return/cancel URL secrets to the payment-return endpoint. Physical device acceptance must check that the installed app opens and re-fetches authoritative payment state.

