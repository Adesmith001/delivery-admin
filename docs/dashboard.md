# Company dashboard

This repository contains the operations dashboard and the shared Supabase backend. The customer and rider apps are separate repositories and release independently.

## Local dashboard

Use Node.js 22 or later. Run `npm ci`, copy `.env.example` to `.env.local`, set the Supabase project URL and public anonymous key, then run `npm run dev`. Vite opens the workspace at the address printed in the terminal. Read the backend setup instructions before connecting the UI to a new project.

Staff sign in with email and password. Set STAFF_INVITE_REDIRECT to the dashboard URL so invited staff and riders can set their password on first arrival. Riders then use those credentials in the separate rider app. A manager account is required for catalog, delivery-zone, team, and financial administration. Dispatchers can manage orders and view rider positions and audit history. Account permissions are enforced by the backend as well as the interface.

## Operations

- Products, categories, modifiers, and delivery zones support create, edit, archive, and restore. Product prices and delivery fees are entered in integer kobo. Available units represent saleable stock after reservations. Referenced records are retained for historical orders.
- Product image uploads accept JPEG, PNG, and WebP files up to 5 MB in the `catalog` storage bucket.
- Orders can move through preparation and ready-for-pickup. Open an order to assign a rider, cancel before pickup, resolve exceptions, request a refund, record manual reimbursement, or reconcile a cash collection. The backend enforces each operation's eligibility.
- Rider positions update automatically. Select View on map to open an embedded OpenStreetMap centered on the latest received coordinates. A position older than two minutes is marked stale. Maps require internet access.
- Lists load 100 records at a time. Use Load more to reach older records. Orders, offers, and audit entries load newest first with a stable ID ordering. Filters and operational counts apply to the records currently loaded, and the loaded count is shown. Order detail loads its own basket and payment records. The dashboard refreshes all loaded pages every 15 seconds and also subscribes to database changes where realtime publication is enabled.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:backend`, and `npm run test:ui`. The browser check starts its own Vite server, uses mocked Supabase transport, and checks sign-in, an order transition, product creation, rider map selection, and desktop/mobile rendering. It does not verify a hosted Supabase deployment or Bachs account. Browser screenshots are saved in ignored `test-results/`.

## Hosting

Import this repository into Vercel with the Vite preset, build command `npm run build`, and output directory `dist`. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the intended environment. `vercel.json` handles SPA navigation. These browser keys identify the public project and never contain service-role credentials. Backend and Bachs secrets belong in Supabase's function environment.

Deploy compatible database changes and functions before releasing dashboard or mobile consumers. Verify operator permissions and order workflows against staging before directing the dashboard at production.


