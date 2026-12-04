# MandiKart

A mobile-first vegetable delivery PWA for a single-store business in Ghaziabad. It runs three separate platforms on one server, all sharing one Supabase project:

| Platform | URL | Entry | Purpose |
| --- | --- | --- | --- |
| Customer storefront | `/` | `index.html` | Shop, checkout, orders, addresses, account |
| MandiKart Partner | `/admin` | `admin.html` | Owner console for orders, stock, mandi, riders, payments, reports |
| MandiKart Rider | `/delivery` | `delivery.html` | Delivery app for assigned jobs, live location, handoff OTP, earnings |

Each platform has its own login, shell, branding and role guard. The storefront and rider app are installable PWAs; the owner console is browser-only. A customer account cannot open the owner console or rider app, and staff accounts cannot shop as customers. The shared Supabase project keeps orders, users, and stock in sync.

The UI is React, TypeScript, Vite, Tailwind CSS, React Router and `vite-plugin-pwa`. Supabase provides email/password authentication, Postgres data, RLS access control, and server-side checkout/delivery RPCs.

## Prerequisites

- Node.js 20 or newer
- A Supabase project
- The Supabase CLI for migrations, Edge Functions, and database tests (recommended)

## 1. Create the database

For local Supabase, `supabase db reset` applies every migration and then runs `supabase/seed.sql`:

```bash
supabase start
supabase db reset
```

For a hosted project, link it and push the migrations, then run `supabase/seed.sql` once in the SQL editor (or with `psql` against the project database URL):

```bash
supabase link --project-ref your-project-ref
supabase db push
```

Alternatively, in a fresh hosted project, run these files in the Supabase SQL editor in order:

1. `supabase/migrations/202610220001_schema.sql`
2. `supabase/migrations/202610220002_order_rpcs.sql`
3. `supabase/migrations/202610220003_admin_rpcs.sql`
4. `supabase/migrations/202610220004_rls.sql`
5. `supabase/migrations/202610250001_catalog_stock_costing.sql`
6. `supabase/migrations/202610250002_stock_movement_types.sql`
7. `supabase/migrations/202610250003_catalog_stock_rpcs.sql`
8. `supabase/migrations/202611160001_three_categories.sql`
9. `supabase/migrations/202611220001_vegetables_only.sql`
10. `supabase/migrations/202611260001_payment_method_razorpay.sql`
11. `supabase/migrations/202611260002_gateway_maps_otp.sql`
12. `supabase/migrations/202611300001_preassign_delivery_partner.sql`
13. `supabase/migrations/202612030001_realtime_workspace.sql`
14. `supabase/seed.sql`
15. `supabase/storage.sql`

`supabase/seed.sql` creates the store settings, the Vegetables category, and 22 sample vegetables. It is safe to run again.

`202611260002_gateway_maps_otp.sql` is additive. Until it is applied, the app keeps working with cash on delivery, address text, and the legacy delivery OTP. Apply it to enable Razorpay capture, map pins, rider live location, and the hardened OTP flow.

`202611300001_preassign_delivery_partner.sql` is additive. It lets the owner assign a delivery partner as soon as an order is placed or confirmed, before packing. Until it is applied, assignment still works from the packed stage onward; the app shows a clear migration hint if someone tries to pre-assign earlier.

`202612030001_realtime_workspace.sql` adds the workspace tables to the `supabase_realtime` publication so expenses, signups, stock and orders broadcast changes. Without it the app still works, but screens only refresh after an action or a page reload.

The app also works if the latest migrations are missing: optional columns, tables, and RPCs fall back to the previous behaviour instead of crashing.

`supabase/storage.sql` creates the public `products` bucket for product images (5 MB limit, JPEG/PNG/WebP/AVIF/GIF). Everyone can read files; only active admins can upload, replace, or delete them. Files are stored under `products/<product-slug>/<file>` and are served from `https://<project-ref>.supabase.co/storage/v1/object/public/products/...`.

## 2. Configure authentication

In **Authentication > Providers > Email**, keep Email enabled. For local testing you can turn
**Confirm email** off so new accounts can sign in immediately; for production keep it on and use the
branded templates below.

Public signup always creates a `customer`. Rider and admin roles are assigned only through the
protected Edge Functions or the service-role seed script.

Riders sign in with a **mobile number and password** assigned by the owner. Supabase still uses its
email/password provider internally, with a private address derived from the mobile number
(`9000000002@rider.mandikart.app`). The rider never sees or needs an email address. Phone auth does
not need to be enabled.

### Brand the confirmation and reset emails

The branded templates live in `supabase/templates/`. Local Supabase picks them up from
`supabase/config.toml`. To apply them to the hosted project, create a personal access token at
<https://supabase.com/dashboard/account/tokens>, then run:

```bash
# .env.seed: SUPABASE_ACCESS_TOKEN=sbp_... and optionally SITE_URL=https://your-store.example
npm run auth:email
```

This sets the MandiKart sender name, subjects and email bodies. To send from your own domain rather
than Supabase's shared mailer, also add these to `.env.seed` before running the command:

```dotenv
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_ADMIN_EMAIL=hello@your-domain.com
```

## 3. Deploy the Edge Functions

```bash
supabase functions deploy admin-employee
supabase functions deploy admin-set-role
supabase functions deploy login --no-verify-jwt
supabase functions deploy razorpay-create
supabase functions deploy razorpay-verify
supabase functions deploy razorpay-webhook --no-verify-jwt
```

Or deploy all six at once with `npm run functions:deploy` after `npx supabase login`.

`login` lets a customer sign in with a mobile number. It resolves the number to the
account on the server, verifies the password through Supabase Auth, and returns only the
session tokens, so account emails are never exposed to the browser. Deploy it with
`--no-verify-jwt` so an expired token left in the browser cannot block a fresh sign-in; the
function still verifies the password and applies its own attempt throttle.

These functions verify the caller's `admin` profile with the service-role key. Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions automatically. Never put the service-role key in the browser or a `VITE_` variable.

If `admin-employee` is not deployed, **Add rider** and rider password changes fail with
`Requested function was not found`. Deploy it again after pulling changes to
`supabase/functions/admin-employee/`.

The Razorpay functions stay inactive until these secrets are set with `supabase secrets set`:

```dotenv
RAZORPAY_KEY_ID=rzp_live_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=your-key-secret
RAZORPAY_WEBHOOK_SECRET=your-webhook-secret
```

Point the Razorpay dashboard webhook at `https://<project-ref>.supabase.co/functions/v1/razorpay-webhook` for `payment.captured`, `payment.failed`, and `order.paid`. The webhook verifies the raw-body HMAC signature and is idempotent.

## 4. Add environment variables

Copy `.env.example` to `.env` and fill in:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Online payments are optional. Set `VITE_RAZORPAY_KEY_ID` to the same public key as the Edge Functions to show the online option at checkout; when it is blank the option is hidden and cash on delivery remains available. Maps use Leaflet with OpenStreetMap tiles and Photon search by default, with no API key; set `VITE_MAP_TILE_URL` only to use a different tile provider.

Start the app:

```bash
npm install
npm run dev
```

If either browser variable is missing, the app shows a setup screen instead of the storefront.

## 5. Seed test users and orders (optional)

Put server-only values in `.env.seed` (ignored by git):

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Run `supabase/seed.sql` first, then:

```bash
npm run seed
```

These development accounts exist only after seeding. Real customer accounts are created through the
storefront, and real rider accounts through **Delivery employees** in the owner console.

| Workspace | Login | Password |
| --- | --- | --- |
| Customer | `asha@demo.sabzi.test` or mobile `9876543210` | `demo123` |
| Owner | `owner@demo.sabzi.test` | `admin123` |
| Delivery | mobile `9000000002` | `rider123` |

The seed script creates the Auth users and profiles, two customer addresses, an on-duty rider, an assigned COD order, a delivered UPI order, and a new placed order. It does not delete existing orders. Sign in with the credentials above.

Customers sign in with either the email address or the mobile number saved on their account. Riders sign in with the mobile number and password assigned in **Delivery employees**. The owner can set or reset a rider password there. Customers update their own name and email from **Account > Profile**.

Supabase keeps each platform's auth token in local storage (`sabzi-auth-customer`, `sabzi-auth-admin`, `sabzi-auth-delivery`), and the app mirrors the resolved profile next to it. A customer or rider stays signed in across visits, offline reloads and app restarts until they sign out; a failed profile request never forces a fresh login.

If a project already has riders created with an email address, run the one-time migration after
deploying the updated `admin-employee` function:

```bash
npm run riders:migrate
```

## Main flows

- Customers browse products, manage a cart, save addresses, choose cash on delivery or (when configured) Razorpay, place an order, track status, and see the six-digit handoff OTP for their own order.
- At checkout the customer can pin the exact delivery spot on a map, search an address, or use their current location. The rider's live position appears on the tracking map while the order is out for delivery. If maps are unavailable, the saved address text and a Google Maps link are shown instead.
- Online payments create the Razorpay order from the Edge Function and verify the signature before the order is marked paid. Cancelling or failing the gateway leaves the order pending with a **Pay now** retry; COD is unchanged.
- The storefront currently sells vegetables only. The soya and meat categories remain in the database as inactive shelves, and their sample products are archived; `202611220001_vegetables_only.sql` applies this to existing projects.
- The storefront and rider app are installable PWAs. The install card only appears when the browser
  has offered a real install prompt, so its button opens the native install flow instead of a dead
  fallback. On iOS, where no install API exists, the card explains Safari's Share > Add to Home
  Screen flow. The owner console is intentionally not installable.
- Orders, stock, mandi purchases, expenses, signups and store settings sync live through Supabase Realtime. A change made on one device appears on every open owner, rider or customer screen without reloading.
- **Signups** lists every new customer with name, email, mobile number, join date and order history. The owner can search by date, copy the email or mobile list, export a CSV, or open a prefilled WhatsApp/email offer for that customer.
- The owner manages products, stock, mandi purchases, orders, rider assignment, delivery employees, customers, payment verification, expenses, reports, and store/delivery settings. Product photos can be uploaded from the product form (drag and drop) to the public `products` bucket, or chosen from the bundled sample photos.
- Packing an order auto-assigns the least busy on-duty rider. The owner can also auto-assign every packed order from the delivery board, pick a rider manually, or change the rider until the rider confirms pickup. Riders whose duty toggle is off never receive automatic assignments.
- A delivery partner can be pre-assigned before the order is confirmed or packed. The rider is stored on the order, the customer-facing status stays unchanged, and the order becomes `assigned` when it is packed.
- Riders see assigned jobs, confirm pickup, start delivery, share live GPS, complete a handoff with the customer OTP, review history, and see calculated earnings. The OTP is issued at delivery start, expires after two hours, and locks for ten minutes after five wrong attempts. Owners can reset it from the order screen.
- Checkout prices, delivery fees, stock, order totals, OTPs, and payment state are calculated in Postgres. The browser sends only address, product quantities, payment method, and notes.
- Legacy UPI orders stay pending until the owner verifies them; manual UPI is no longer offered at checkout. Razorpay is marked paid by the verified callback or webhook. COD is marked paid only when the rider confirms cash collected and completes delivery.
- Riders cannot read their own pay fields from `delivery_employees`; compensation is stored in a separate table visible only to the rider and admins.

## Security model

- RLS is enabled on every operational table and table privileges are revoked before narrow grants are added.
- Customers can read and update only their own profile, addresses, and orders. Riders can read only their assignments, their own compensation, and assigned customer contact details.
- OTP hashes live in `order_otp_secrets`, which has no client grants or policies. The plaintext six-digit code is in `order_otps`, readable only by that order's customer.
- Role and account-status changes are blocked by a profile trigger. Admins use `admin-set-role`; `admin_set_profile_active` uses a transaction-local service-side flag.
- Direct writes to orders, stock, payments, expenses, and settings are not granted to clients. Authorized RPCs perform the mutations.
- The browser only receives the Supabase anon key. The service-role key is used by the seed script and Edge Functions.

## Scripts

```bash
npm run dev        # Start Vite
npm run typecheck  # TypeScript project check
npm run lint       # ESLint
npm run build      # Production build + service worker
npm run preview    # Preview the production build
npm run test       # Vitest business-rule tests
npm run test:db    # Live database stock/costing invariants (uses the seeded test accounts)
npm run verify:schema  # Read-only check that the live database has every required table, column, enum value and RPC
npm run test:e2e   # Full customer -> owner -> rider -> delivered browser flow
npm run seed       # Seed development Auth users and orders with .env.seed
npm run riders:migrate  # Move existing riders to mobile-number logins
npm run auth:email      # Apply MandiKart email templates/sender to hosted Auth
npm run smoke      # Browser smoke test; requires a build, configured Supabase and seeded data
```

`npm run verify:schema` reads the PostgREST schema with the service-role key and exits non-zero when the live database is missing a table, column, enum value, RPC or the public `products` storage bucket. Run it after applying migrations, or before a release, to catch a half-applied SQL script:

```bash
npm run verify:schema
```

`npm run test:db` exercises the live Supabase project through the same RPCs the app uses: weighted-average costing, atomic/idempotent mandi purchases, stock reservation, and order cost snapshots. It creates a throwaway invariant product and removes it (with its purchases, movements and test order) when `.env.seed` provides the service-role key; otherwise it archives the product.

`npm run test:e2e` starts its own Vite server on port `4174` (set `E2E_BASE_URL` to reuse a running server) and drives Playwright through the real database: customer checkout, owner confirm/pre-assign rider/pack (the pre-assigned rider is kept), rider pickup/start/wrong-OTP rejection/completion, reports, product create/edit/restock/archive, a mandi purchase that updates weighted-average cost, expenses, address create/edit/delete, and store/delivery settings. Test orders carry the delivery note `E2E flow test`; active leftovers are cancelled at the start of the next run. Throwaway products, purchases, expenses and addresses are cleaned up automatically.

`npm run smoke` starts the production preview on port `4173` and checks public, customer, admin, and delivery routes with Playwright. It uses an installed Chrome/Edge, or a browser specified with `CHROME_PATH`.

```bash
npm run build
npm run seed
npm run smoke
```

## Running the three platforms

For separate apps and separate sessions, run each platform on its own port/origin:

```bash
npm run dev:customer   # http://localhost:5173/
npm run dev:admin      # http://localhost:5174/admin
npm run dev:rider      # http://localhost:5175/delivery
```

| Platform | URL | Login |
| --- | --- | --- |
| Customer storefront | `http://localhost:5173/` | `/login` |
| MandiKart Partner (owner) | `http://localhost:5174/admin` | `/admin/login` |
| MandiKart Rider (delivery) | `http://localhost:5175/delivery` | `/delivery/login` |

`npm run dev` still serves all three paths on `http://localhost:5173` if you only need one server.

Because the storefront and rider app run on their own origins, the browser installs each as a separate app. All three platforms keep their own Supabase auth session (`sabzi-auth-customer`, `sabzi-auth-admin`, `sabzi-auth-delivery`). Signing into the owner console never signs the same browser into the customer storefront or rider app.

The storefront and rider app have their own install manifests (`manifest.webmanifest`, `manifest-rider.webmanifest`) and service workers. The owner console has no manifest or service worker and runs as a normal browser workspace.

The build emits three entries: `dist/index.html`, `dist/admin.html`, and `dist/delivery.html`. If you deploy all three on one origin instead of separate ports/subdomains, add these rewrites so deep links boot the right app:

- `/admin` and `/admin/*` → `/admin.html`
- `/delivery` and `/delivery/*` → `/delivery.html`
- everything else → `/index.html`

For production, the recommended setup is one host per platform, for example `mandikart.example.com`, `partner.example.com`, and `rider.example.com`. The app recognises the `admin.`/`partner.` and `rider.`/`delivery.` subdomains automatically. The dedicated builds below also select the platform with `vite --mode`, so any hostname works.

## Deploying to Netlify

The repository deploys to three Netlify sites that share one Supabase project. Each site builds a different entry, so keep the paths (`/admin/...`, `/delivery/...`) as they are; only the origin changes.

### 1. Push the repository

`node_modules`, `dist`, and `.env*` are ignored. Never commit `.env.seed` or the service-role key; only the public `VITE_SUPABASE_*` values belong in Netlify.

### 2. Create three sites

Create all three sites from the same repository. For each site set:

| Site | Build command | Publish directory |
| --- | --- | --- |
| Customer | `npm run build:customer` | `dist` |
| Owner console | `npm run build:admin` | `dist` |
| Rider app | `npm run build:rider` | `dist` |

Leave the base directory at the repository root. `netlify.toml` fixes the publish directory, Node version and service-worker caching; the build command is set per site.

Alternatively, use `npm run build:netlify` as the build command on all three sites and set `APP_PLATFORM` to `customer`, `admin`, or `delivery` in each site's environment variables. The explicit `build:*` commands above are easier to verify.

Add these environment variables to **all three** sites:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

`VITE_RAZORPAY_KEY_ID` is only needed on the customer site when online payments are enabled. Do not add `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, or `RAZORPAY_WEBHOOK_SECRET` to Netlify; those live in Supabase Edge Function secrets.

### 3. Redirects and PWA start URLs

Each `build:*` command writes `dist/_redirects` after Vite finishes:

- customer: `/*` → `/index.html`
- owner: `/*` → `/admin.html`
- rider: `/*` → `/delivery.html`

Netlify serves real files first and applies the fallback only to app routes, so deep links such as `/admin/orders/<id>`, `/delivery/orders/<id>`, and the manifest start URLs work after a refresh. Do not add a second SPA redirect in the Netlify UI.

### 4. Domains

Assign a domain to each site, for example:

| Site | Suggested domain | Where it opens |
| --- | --- | --- |
| Customer | `shop.example.com` | `/` |
| Owner console | `partner.example.com` | `/admin` |
| Rider app | `rider.example.com` | `/delivery/orders` |

Netlify provisions HTTPS automatically. The owner and rider apps keep their `/admin` and `/delivery` prefixes on their own domains (for example `partner.example.com/admin/orders`); that is intentional, so the same route guards and links work in every environment.

### 5. Supabase auth URLs

If email confirmation or password recovery is enabled in Supabase, set **Authentication > URL Configuration > Site URL** to the customer site and add the owner and rider origins to **Redirect URLs**. Local development uses confirmation off, so this is not required for password sign-in.

### 6. Install the customer and rider apps

Open the customer site and the rider site on the phone and install each from the browser menu. They install as two separate apps with their own name, manifest, service worker, start URL and Supabase session. The owner console is used in the browser and is not installable.

### One-site alternative

To host everything on one domain instead, use one Netlify site with the default build command `npm run build` (or `npm run build:combined`) and publish directory `dist`. The storefront is at `/`, the owner console at `/admin`, and the rider app at `/delivery`. `public/_redirects` already contains the path rules. Three sites are still recommended for separate origins, sessions and independent deploys; only the customer and rider sites are installable.

### Netlify CLI

```bash
npm run build:admin
npx netlify-cli deploy --prod --dir=dist
```

Run the matching `build:*` command before each deploy, and link each site to its own Netlify project.

## Database tests

With the Supabase CLI and Docker available:

```bash
supabase test db
```

The pgTAP suite in `supabase/tests/access_control.test.sql` checks customer, rider, admin, and anonymous access boundaries, including OTP secrecy and direct role-update denial.

## Project structure

```text
index.html        customer entry
admin.html        owner console entry
delivery.html     rider app entry
netlify.toml      Netlify publish/Node/cache settings
src/
  App.tsx         customer routes
  AdminApp.tsx    owner console routes
  DeliveryApp.tsx rider app routes
  main.tsx        customer entry
  main-admin.tsx  owner console entry
  main-delivery.tsx rider app entry
  components/     shared UI, customer, and delivery components
  context/        auth, data, and cart providers
  hooks/          page title, scroll, connection, install helpers
  layouts/        customer, auth, admin, and delivery shells
  lib/            business rules, calculations, CSV, validation, storage
  pages/          customer, admin, delivery, and 404 screens
  services/       Supabase repository boundary
  types/          shared domain types
public/
  _redirects      one-site SPA fallback (per-app builds rewrite it)
  manifest*.webmanifest, *-sw.js, icons
supabase/
  functions/    admin-employee, admin-set-role, login and Razorpay Edge Functions
  migrations/   schema, RPCs, and RLS
  storage.sql   products bucket and storage policies
  tests/        pgTAP access-control tests
  seed.sql      store settings and catalog
scripts/
  build-netlify.mjs
  seed-supabase.mjs
  smoke-routes.mjs
  test-catalog-invariants.mjs
  test-e2e-flow.mjs
  verify-schema.mjs
```

## Limitations

- Online card/UPI payments use Razorpay and stay hidden until `VITE_RAZORPAY_KEY_ID` and the server secrets are configured; cash on delivery always works.
- Live rider tracking needs the browser to share its location; the map falls back to the delivery address and a text address when no coordinates are available.
- No SMS or push notifications, distance calculation, or turn-by-turn navigation.
- Legacy UPI references remain visible for owner reconciliation.
- Pincode serviceability is a simple allow-list check, not geocoding.
- The bundled product photos in `public/images` are sample photography; admins can replace them with uploads stored in Supabase Storage.
- The seeded products start with no recorded purchase cost, so reports flag COGS as estimated until the owner records a mandi purchase. Costing then uses the weighted-average landed cost for new orders; historical order items keep the cost snapshot they were placed with.
- Realtime subscriptions are not used; data refreshes after mutations and on page load.
