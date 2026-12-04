# The Calm Corner

Single Next.js + Payload application. Phases 1 (foundations) and 2 (admin: catalog, inventory,
coupons, PIN codes, search) are built. The storefront now supports catalog browsing, product
details, delivery checks, published editorial content, a shopping bag and a development-only
checkout. Customer accounts and live payments are not yet available. All seeded products, PIN codes
and the sample coupon are synthetic and not for sale.

## Local setup

Requirements: Node.js 24.22.3 (or another version supported by `package.json`), Corepack, Docker
Desktop/Engine and Docker Compose. Ports 3000, 5432, 1025 and 8025 must be available.

```sh
corepack enable
cp .env.example .env
# Replace PAYLOAD_SECRET in .env with the output of: openssl rand -hex 32
docker compose up -d --wait
pnpm install --frozen-lockfile
pnpm migrate
pnpm seed
pnpm dev
```

Open `http://localhost:3000/admin` to create the first staff user, who becomes the owner. Do this
before exposing a new installation to anyone else: Payload's first-user registration is available
while no staff accounts exist. Use a unique password of at least 12 characters. Alternatively,
set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `.env` before running the seed; the seed never
changes an existing user. The seed is local-only and idempotent: it imports
`data/seed/*.sample.csv` (sample catalog and PIN codes, products left as drafts) and a `WELCOME10`
coupon.

`data/seed/calm-eight.sample.csv` is a separate, manually imported sample catalog with two live
plants, two artificial plants, two candles and two live-plant-and-candle duo packs. The eight
selling prices total ₹2,000; each SKU has 199 units of opening stock. Import it through the catalog
CSV panel; `pnpm seed` does not load this file. These products are drafts for review, not approved
launch inventory.

The CSV importer does not configure bundle components. Before publishing the duos, open each
product's **Bundle Config**, select **Percent off components**, set **Discount Value** to `0`, and
add one of each component variant below. Keep the existing Bengaluru live-plant shipping class
and publish the component products as well.

| Duo SKU               | Component SKUs (quantity 1 each)       | Duo price |
| --------------------- | -------------------------------------- | --------: |
| `CALM-DUO-SPIDER-LAV` | `CALM-SPIDER-S`, `CALM-CANDLE-LAV-100` |      ₹350 |
| `CALM-DUO-FERN-VAN`   | `CALM-FERN-S`, `CALM-CANDLE-VAN-150`   |      ₹450 |

Checkout reserves stock from the component SKUs, not the duo's imported stock row. The listed
duo price must match the sum of the component prices after the bundle discount.

To test from phones or other devices on the same Wi-Fi, find the Mac's LAN IP
(`ipconfig getifaddr en0`) and start the dev server bound to all interfaces, using that IP in
place of `192.168.1.10`:

```sh
SERVER_URL=http://192.168.1.10:3000 ALLOWED_DEV_ORIGINS=192.168.1.10 pnpm dev -H 0.0.0.0
```

Then open `http://192.168.1.10:3000` on the other device. `ALLOWED_DEV_ORIGINS` (comma-separated
hostnames) lets Next.js serve dev assets to that host; it has no effect in production builds.

Mailpit captures local mail at `http://localhost:8025`. Local uploads live in `media/`; the
PostgreSQL Compose volume persists until deliberately removed. `docker compose stop` stops the
services without deleting data.

To preview the cart and order-placed layouts, add a published item with stock to `/cart`, proceed
to checkout, and choose **Simulate successful payment**. The cart uses the configured free-delivery
threshold from **Admin → Store Settings** and the gift-note add-on from **Admin → Sales → Gift
Note** (default ₹50). Turning on the free offer, optionally until a set date and time, shows the
price struck through with **Free** in the cart, checkout and order confirmation. The private order
confirmation shows a tracking link only
when a courier URL has been entered in the order record.

Checkout shows field-specific errors for invalid delivery details and keeps the entered values
while you correct them. Apartment or suite details are optional.

## Admin: catalog, inventory, coupons and PIN codes (Phase 2)

Everything is managed in `/admin`, grouped in the sidebar. Money is stored as **integer paise**
(₹1 = 100 paise) and prices are final selling prices; no GST is calculated. CSV files use rupees.

| Area      | What staff can do                                                                                                                                                                                                                                                                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog   | Products (draft → published → archived; use Archived rather than deleting), variants (SKU, size, finish, scent, price, MRP, weight), collections, care/scent attributes, SEO. Publishing needs a description, an image and an active variant. Shipping class is required and must match the type (live plants: `live_plant_bengaluru`; artificial plants: `standard`; candles: `candle_protective`). |
| Inventory | Quantities change only through **Stock adjustments** (append-only, with a reason; a note is required for loss, correction and other). Stock levels show on-hand, reserved, available and a low-stock flag; edit the threshold there. Adjustments are row-locked so concurrent changes can't oversell.                                                                                                |
| Coupons   | Percent or fixed, optional cap, minimum order, validity dates, total and per-customer limits, eligible products/collections, and an active switch (new coupons start inactive). `usedCount` is maintained by checkout (a later phase).                                                                                                                                                               |
| PIN codes | Serviceable live-plant PIN codes (area, ETA, enabled). Other products ship PAN India.                                                                                                                                                                                                                                                                                                                |

Roles: **owner** and **manager** manage catalog, coupons, PIN codes and imports; **fulfilment**
can also adjust stock; **support** can read stock, coupons and customers; **content** edits pages,
journal, care guides and media. Only owners manage staff and read the audit log. This matrix is an
assumption pending the Phase 0 role specification; adjust `src/access/roles.ts` if it differs.

**CSV import** (owner/manager): the Products and Serviceable PIN codes lists have an import panel
with a template download. _Validate only_ runs every real rule and saves nothing; _Import_ saves all
rows or none. Catalog CSVs are one row per variant (columns in the template); imported products are
created as drafts and re-importing updates by slug/SKU. Opening stock is applied once per variant.

**Search and filters**: Postgres full-text search (title > keywords > description) with a typo-tolerant
fallback, plus filters for type, fulfilment, light, pet-safe, aroma, finish, price and collection:
`GET /api/products/search?q=lavender&type=candle&sort=price_asc`. It returns published products
only. The same logic is available to server code as `findProducts` in `src/search/products.ts`.

**Coupon rules** live in `src/commerce/coupons` (`applyCoupon`): validity, limits, eligibility,
minimum on the eligible subtotal, percent rounded down, never above the eligible subtotal, with the
discount allocated per line.

The migration adds database CHECK constraints (non-negative whole-number money and stock, coupon and
PIN code formats) and the search indexes. It needs the `pg_trgm` extension, so the database user
must be allowed to run `CREATE EXTENSION` (or have it pre-installed). Replace the sample PIN codes
with the reviewed Bengaluru list via the import panel before launch. There is no catalog launch
data in this repository: import the real catalog the same way.

## Storefront (Phase 3)

The home, catalog, search, product, story, journal, care guide and CMS page routes read published
Payload records on the server. Product options display their own prices; the PIN checker uses enabled
serviceable PIN codes for live-plant shipping and validates six-digit Indian PIN codes for other
shipping classes. Catalog prices are entered as rupees in filters and converted to paise internally.
Pages are rendered dynamically, so published CMS changes appear on the next request without cache
invalidation. The sitemap includes published content only.

On the home page, featured-product View links open the corresponding product details.

The supplied brand logo appears in the shared header and footer and as the browser icon.

Site images (logo, home-page collection cards, philosophy banner) follow one layout:

- `assets/images/<area>/` holds the source originals (not served). `assets/images/products/` holds
  reference product shots to upload through Payload Media.
- `public/images/<area>/` holds the optimized files served at `/images/...`, named
  `<role>-<subject>` in kebab-case (for example `home/collection-green-edit.webp`). Each mirrors its
  original's name in `assets/images/`.
- Components use paths from `src/shared/images.ts` rather than writing paths directly.

Product photos belong in Payload Media (`media/` locally, S3 in production), not in the repository.

The four supplied lifestyle images are used on the home-page collection cards. This is not yet the
complete Phase 3 exit gate: the approved launch catalog, remaining photography and self-hosted font
files still need to be supplied and reviewed. Editorial graphic placeholders and system font
fallbacks remain elsewhere. CMS draft preview, offer structured data, full visual and accessibility
sign-off, gift notes, cart, checkout, customer authentication, orders and wishlist remain to be
completed; the corresponding shopping/account controls explicitly state they are unavailable. The
mock payment provider and transactional commerce belong to Phase 4. Do not use the sample PIN codes
as the production serviceability list.

## Verification

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
pnpm audit --prod --audit-level high
```

Integration tests run only with `TEST_DATABASE_URL` set to a **dedicated disposable database**
already migrated with `pnpm migrate`. They create synthetic users and products and leave their
audit history in that database. Never point them at staging or production. CI provisions a fresh
PostgreSQL database, runs migrations and the integration tests, checks generated files, builds the
app and smoke-tests the Docker image.

`/health` is a liveness check; `/ready` checks PostgreSQL connectivity and that all committed
migrations are applied. Both return non-cacheable responses. Payload uses structured logging;
Sentry is disabled until the optional DSNs in `.env.example` are configured. The browser DSN is
embedded at build time; rebuild with `docker build --build-arg NEXT_PUBLIC_SENTRY_DSN=<dsn> ...`
after changing it.

## Schema and deployment

See the [initial deployment plan](docs/DEPLOYMENT_PLAN.md) for the selected launch
architecture (Azure Container Apps + Azure Database for PostgreSQL in Central India,
Cloudflare R2 + Brevo), and the
[cloud deployment plan](docs/CLOUD_DEPLOYMENT_PLAN.md) for native and
mixed-provider options, free-tier limits, visit-capacity estimates and rollout gates.
The estimates use explicit assumptions, not measured traffic or a guaranteed zero bill.

After changing Payload schemas, run `pnpm payload migrate:create <name>`, review and commit the
generated migration and snapshot, then run `pnpm migrate`. Regenerate and commit types and the
admin import map with `pnpm generate:types` and `pnpm generate:importmap`. Automatic schema push is
disabled. Apply migrations **before** starting a new app version, and use backward-compatible
expand/migrate/contract changes for deployments.

```sh
docker build -t the-calm-corner .
# Run migrations separately against the target database, then start:
docker run --env-file .env -p 3000:3000 the-calm-corner
```

Inside Docker, `localhost` refers to the container, not the host. Configure `DATABASE_URL` and SMTP
with reachable service addresses, and set `SERVER_URL` to the externally accessible
origin. Local HTTP container testing additionally requires `ALLOW_INSECURE_LOCAL=true`; this
exception accepts only localhost or 127.0.0.1. Real deployments require HTTPS, a unique secret,
SMTP host/from address and TLS (`SMTP_SECURE=true` or `SMTP_REQUIRE_TLS=true`); configure SMTP
credentials if your provider requires them. Use a persistent volume for local media or configure
S3-compatible storage using the `S3_*` variables. Do not rely on container-local files in
production. Set up domain/TLS, secrets, backups, uptime checks and a hosting provider separately.

Staff access is restricted by role: owners manage staff and read the audit log; managers manage
catalog and content; content editors manage content and media. Fulfilment and support are reserved
roles with no catalog write access yet. Audit entries record actor, operation, resource and ID,
not document contents or credentials. Admin 2FA, centralized log retention and production access
hardening remain launch prerequisites; the foundation alone is not ready to accept real orders.
Configure GitHub branch protection and required CI checks in repository settings; a workflow cannot
enforce those settings by itself.
