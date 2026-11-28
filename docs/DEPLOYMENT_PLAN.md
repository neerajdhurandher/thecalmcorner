# The Calm Corner — Initial Deployment Plan

Selected architecture for launch at about **2,000 visits/month**. It keeps operations simple and can scale without re-architecting. For the full multi-provider comparison and visit-capacity formulas, see [CLOUD_DEPLOYMENT_PLAN.md](./CLOUD_DEPLOYMENT_PLAN.md).

> Prices were checked on 28 Nov 2026 from official pricing pages and the Azure Retail Prices API (sources below). They are in USD and exclude taxes (for example, GST), the domain, and currency conversion. Usage figures are **assumptions to validate after launch**, not measurements.

## 1. Decision

| Layer                   | Choice                                                                     | Why                                                                                                                                                                      |
| ----------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App (Next.js + Payload) | **Azure Container Apps**, Consumption plan, **Southeast Asia (Singapore)** | Runs the existing [Dockerfile](../Dockerfile) unchanged. It scales out automatically and includes generally available custom domains with free managed TLS certificates. |
| Database                | **Neon Postgres, Launch plan**, AWS `ap-southeast-1` (Singapore)           | Managed PostgreSQL with TLS, multi-AZ storage, autoscaling, 7-day point-in-time restore and scheduled snapshots, with no monthly minimum.                                |
| Media (images)          | **Cloudflare R2**, served from `media.<domain>` through the Cloudflare CDN | No egress fees. Images are edge-cached near Indian shoppers, and the existing S3 storage adapter works.                                                                  |
| DNS / CDN               | **Cloudflare Free**                                                        | DNS, CDN caching for media and redirects. It is also required for an R2 custom domain.                                                                                   |
| Email                   | **Brevo Free** (SMTP relay, port 587 + STARTTLS)                           | Your choice. It allows 300 emails/day; WhatsApp Business can be added later for order updates.                                                                           |
| Image registry          | **Azure Container Registry Basic**                                         | The app pulls images through managed identity, without stored registry passwords.                                                                                        |
| CI/CD                   | **GitHub Actions** → ACR → Container Apps                                  | Uses this repository and signs in without stored keys through OpenID Connect federated credentials.                                                                      |

**Why Singapore, not Mumbai?** Neon has no Indian region; Singapore is the nearest. Keeping the app in the **same city as the database** matters more than keeping it near the shopper. A page makes several sequential database queries, and each one would otherwise cross India–Singapore. The shopper makes one Singapore round trip per page, roughly 60–80 ms from India, while images come from Cloudflare locations in India.

**Why not Google Cloud Run?** Cloud Run's request-based billing is cheaper at very low traffic, but a custom domain is a problem:

- Cloud Run domain mapping is Preview and Google says it is _not recommended for production_ because of latency issues.
- Google's recommended route is a global external Application Load Balancer, which has a fixed monthly charge.
- Firebase Hosting rewrites remove all cookies except `__session`, which would break Payload's `payload-token` admin login.
- Cloudflare's free plan cannot rewrite the `Host` header to put Cloudflare in front of `*.run.app`.

**Why not all-Azure?** Azure Database for PostgreSQL has a fixed monthly cost, and Azure Communication Services Email is scheduled for retirement. Neon and Brevo are cheaper and simpler. Each part can be replaced independently because the app uses only standard PostgreSQL, the S3 API and SMTP.

```text
Shopper (India)
   │ HTTPS
   ├── media.<domain> ──► Cloudflare CDN (edge cache, India) ──► R2 bucket (images)
   │
   └── www.<domain> (Cloudflare DNS only) ──► Container Apps, Singapore (1 warm replica, auto-scale)
                                               ├── TLS, pooled ──► Neon Postgres, Singapore (7-day PITR)
                                               └── SMTP 587 ─────► Brevo (account/order email)
```

## 2. App: Container Apps configuration

| Setting            | Launch value                                                                  | Notes                                                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment        | Consumption only, no VNet, no private endpoint, no planned maintenance        | Dedicated workload profiles, private endpoints, and planned maintenance add a management fee of $0.10/hour, about $73/month. Do not enable them now.                 |
| CPU / memory       | **0.5 vCPU / 1 GiB**                                                          | Increase to 1 vCPU / 2 GiB if memory stays above 75% or image uploads (`sharp`) fail.                                                                                |
| Min / max replicas | **1 / 3**                                                                     | See the warm-replica decision below. A maximum of 3 limits runaway cost.                                                                                             |
| Scale rule         | HTTP, 30 concurrent requests per replica                                      | Tune after a load test.                                                                                                                                              |
| Ingress            | External, target port `3000`, HTTPS only (`allowInsecure: false`)             | The Dockerfile sets `PORT=3000`.                                                                                                                                     |
| Probes             | Liveness and readiness use HTTP `/health`                                     | Never use `/ready` for probes or uptime monitoring. It queries the database and would keep Neon awake, increasing cost. Run `/ready` manually after each deployment. |
| Revisions          | Multiple-revision mode                                                        | Enables zero-downtime releases and rollback in seconds (section 5).                                                                                                  |
| Identity           | System-assigned managed identity with `AcrPull` on the registry only          | Do not use admin credentials for the registry.                                                                                                                       |
| Secrets            | Container Apps secrets, referenced by environment variables                   | Secrets are encrypted at rest and never stored in the image or repository. Use Key Vault references later if more people need secret access.                         |
| Logs               | Log Analytics workspace with a daily ingestion cap (for example, 0.15 GB/day) | Prevents surprise logging bills. Check the current free ingestion allowance on the Azure Monitor pricing page.                                                       |

**Warm-replica decision: keep one replica running.** Container Apps bills a replica above the minimum count at the **active** rate for its entire lifetime, including the scale-down cooldown period. At about 67 visits/day, scale-to-zero would leave a replica running about 8–9 hours/day anyway. That costs about $12/month at 0.5 vCPU / 1 GiB and adds a cold start, often several seconds, for the first visitor after each idle period. One warm replica is billed mostly at the lower **idle** rate, costs about $13–15/month and removes cold starts. That is the better user-experience trade-off.

**Custom domain:**

1. In Cloudflare DNS, add `www` as a **CNAME pointing directly to the app's `*.azurecontainerapps.io` hostname**. Keep the proxy **off** (grey cloud), as Azure requires for free managed certificates.
2. Add the `asuid.www` TXT verification record.
3. Bind the domain in Container Apps with a managed certificate.
4. Redirect the apex domain to `www` with a Cloudflare Redirect Rule.

**Optional later:** Use Cloudflare proxying for `www` to add WAF rules and cache `/_next/static` at the edge. This requires uploading a Cloudflare Origin CA certificate to Container Apps and using SSL mode **Full (strict)**.

**Environment variables and secrets**

| Variable                                                                   | Value / source                                                                       |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `NODE_ENV`                                                                 | `production`, set in the image                                                       |
| `SERVER_URL`                                                               | `https://www.<domain>`                                                               |
| `PAYLOAD_SECRET`                                                           | Secret, generated with `openssl rand -hex 32`                                        |
| `DATABASE_URL`                                                             | Secret: Neon **pooled** (`-pooler`) URL, role `app_rw`, `sslmode=require`            |
| `S3_BUCKET=calm-media`, `S3_REGION=auto`, `S3_ENDPOINT`                    | Plain values; the endpoint is the R2 S3 API URL                                      |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`                                 | Secret: R2 API token limited to **Object Read & Write on `calm-media` only**         |
| `S3_PUBLIC_URL`                                                            | `https://media.<domain>`; this new variable is used by `generateFileURL` (section 4) |
| `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_REQUIRE_TLS=true` | Plain values                                                                         |
| `SMTP_USER`, `SMTP_PASSWORD`                                               | Secret: Brevo SMTP login and **SMTP key**, not the account password                  |
| `SMTP_FROM_ADDRESS`, `EMAIL_FROM_NAME`                                     | Sender on your own domain, verified in Brevo with SPF, DKIM, and DMARC               |

## 3. Database: secure, reliable, scalable, with backups

| Need        | How it is met                                                                                                                                                                                                                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Secure      | TLS is required (`sslmode=require`). Use separate roles: `app_rw` for runtime and `migrator` for schema changes, used only by the migration job. Store connection strings only as secrets. Admin login already has lockout after 5 failed attempts. Neon IP allow rules are Scale-only, so rely on strong generated passwords and TLS. |
| Reliable    | Neon storage is multi-AZ and compute restarts automatically. The Launch plan has **no uptime SLA**; that requires Scale, which is not justified at launch.                                                                                                                                                                             |
| Backups     | Use three layers: (1) **instant restore** to any second in the last **7 days**; (2) **daily scheduled snapshots**; and (3) an **independent nightly `pg_dump`** from GitHub Actions to a private R2 bucket `calm-backups` with 30-day lifecycle deletion. The third layer protects against account or provider failure.                |
| Scalable    | Autoscaling starts at 0.25 → 1 CU. You can raise the maximum to 16 CU on Launch without downtime. Storage grows automatically, and read replicas are available later.                                                                                                                                                                  |
| Connections | The app uses the **pooled** endpoint, which supports up to 10,000 pooled connections per compute. Migrations and `pg_dump` use the **direct** endpoint.                                                                                                                                                                                |
| Extensions  | Run `CREATE EXTENSION IF NOT EXISTS pg_trgm;` as the owner before the first migration.                                                                                                                                                                                                                                                 |

Why Launch and not Free: Free keeps only **6 hours** of history and has no scheduled snapshots, which does not meet the backup requirement. Scale-to-zero stays enabled. With no background jobs and probes on `/health`, Neon suspends after 5 idle minutes even though one app replica stays warm. Waking it adds a short delay, usually well under a second, to the first query.

**Restore drill (required before go-live):**

1. Create a Neon branch restored to one hour earlier.
2. Run the app locally against that branch.
3. Check products and content, then delete the branch.
4. Restore last night's `pg_dump` into a temporary database once.

## 4. Media: fast image loading

Goal: product images come from a Cloudflare location in India, use modern formats and the right size, and never pass through the app.

1. **R2 bucket `calm-media`**, public **only through the custom domain** `media.<domain>`. Do not enable the `r2.dev` URL in production.
2. **Cloudflare Cache Rule** for `media.<domain>/*`: cache everything, with a 30-day edge TTL and a 7-day browser TTL. Treat uploaded files as immutable. To replace an image, upload a new file instead of overwriting the old one.
3. **Direct URLs with no app proxy.** In [payload.config.ts](../src/payload.config.ts), set `disablePayloadAccessControl: true` and `generateFileURL` → `${S3_PUBLIC_URL}/${filename}` for the `media` collection. Include `prefix` only if you configure one later. Both options exist in the installed `@payloadcms/storage-s3` 3.94.1 package. Media is already publicly readable in [Media.ts](../src/collections/Media.ts), so access control does not change. Also add `S3_PUBLIC_URL` to `.env.example` and production validation.
4. **Responsive WebP variants created at upload.** In [Media.ts](../src/collections/Media.ts), add `imageSizes` such as `thumb` 400 px, `card` 800 px and `hero` 1600 px, with `formatOptions: { format: 'webp', options: { quality: 80 } }`. Payload creates them once with `sharp`. Today [ProductCard.tsx](../src/components/storefront/ProductCard.tsx) renders absolute URLs with `unoptimized` and one `src`. Change it and the product and home pages to output `srcSet` from these variants so phones download the smallest suitable file.
5. Use `loading="lazy"` for images below the first screen. Load the first hero or product image eagerly with `fetchPriority="high"` because it is usually the Largest Contentful Paint (LCP) element.
6. Resize originals to about 2,400 px on the long edge before upload. This keeps R2 storage and upload memory low.

Expected effect: instead of a 3–5 MB original photo, phones download about 60–150 KB WebP variants from Cloudflare's edge. The app spends no CPU or bandwidth on images, and no paid image-optimization service is needed.

**Media backup:** Run a weekly GitHub Actions `rclone sync` from `calm-media` to the private `calm-backups/media/` folder. Keep original photos offline as well.

## 5. Release pipeline (GitHub Actions)

1. **CI on every push:** lint, type-check and test (existing workflow).
2. **Build:** On `main`, build the `linux/amd64` image and push it to ACR, tagged with the commit SHA. Add an ACR purge task, or a scheduled `az acr run --cmd "acr purge ..."`, to keep the last 5 tags.
3. **Migrate:** Start a **Container Apps Job** that uses the same image and runs `node_modules/.bin/payload migrate`. It uses the same environment as the app, except that `DATABASE_URL` is the **direct `migrator`** URL. If the job fails, stop; the current revision continues serving traffic. Test this command locally with `docker run ... the-calm-corner node_modules/.bin/payload migrate` before the first cloud deployment.
4. **Deploy:** Create a new revision with **0% traffic**. Smoke-test `/health`, `/ready`, the home page and one product page through its revision label URL.
5. **Promote:** Move 100% of traffic to the new revision. **Rollback** means moving traffic back to the previous revision, which takes seconds. Schema changes must stay backward compatible: expand, deploy, then contract.

Scheduled workflows: nightly `pg_dump` → `calm-backups/db/`, and weekly media sync. Use OpenID Connect federated credentials for Azure, and an R2 token limited to `calm-backups` for backups.

## 6. Monthly cost at 2,000 visits

Assumptions, using the same model as the comparison plan:

- 4 page views and 16 app requests per visit, after images move to R2.
- 4 seconds of active processing per visit and 30 hours/month of admin activity.
- About 0.5 MB of app egress per visit.
- Neon is awake about 8.7 hours/day, which is a conservative estimate based on visits spread over 14 hours plus 5-minute idle tails.

| Item                                      | Usage at 2,000 visits                                                 | USD/month                             |
| ----------------------------------------- | --------------------------------------------------------------------- | ------------------------------------- |
| Container Apps requests                   | About 32,000, or 1.6% of the 2M free requests                         | $0                                    |
| Container Apps warm replica (0.5 / 1 GiB) | 30 days; active about 116,000 s, otherwise idle; after the free grant | **≈ $13.40–15.10**                    |
| Azure internet egress                     | About 1 GB; the first 100 GB/month is free                            | $0                                    |
| Azure Container Registry Basic            | $0.1666/day                                                           | **≈ $5.00**                           |
| Log Analytics                             | Small volume with a daily cap                                         | ≈ $0, depending on the free allowance |
| Neon Launch compute                       | About 65 CU-hours (8.7 h/day × 30 × 0.25 CU × $0.106)                 | **≈ $6.90**                           |
| Neon storage, restore history, snapshots  | Less than 1 GB at $0.35, $0.20 and $0.09/GB-month                     | ≈ $0.30–0.60                          |
| R2 storage and reads                      | Less than 10 GB; cache hits do not reach R2                           | $0 (free tier)                        |
| Cloudflare, Brevo, GitHub Actions         | Free tiers                                                            | $0                                    |
| **Total**                                 |                                                                       | **≈ $26–28/month**                    |

**Budget variant (about $18–20/month):** Use Neon Free with the nightly `pg_dump`. This saves about $7, but recovery is limited to last night's dump or the last 6 hours, with no 7-day point-in-time restore. Upgrade to Launch before taking real orders.

Set an **Azure budget** with alerts at $20 and $35, plus Neon spending notifications. Budgets notify; they **do not cap** spending. The practical limits are `max replicas = 3` and Neon's autoscaling maximum.

## 7. Growth: what changes and when

| Threshold, using the model above                                        | What happens / action                                                                                                                                                                                                        |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Each extra 1,000 visits on the warm replica                             | Costs about **+$0.06** (4 s × 0.5 vCPU × the active–idle price difference). Growth on one replica is very cheap.                                                                                                             |
| One replica is saturated (CPU above 70% or p95 response time above 1 s) | Container Apps adds replicas automatically, up to `max`. Each extra 0.5 vCPU / 1 GiB replica costs about **$0.076/hour** while running. First raise the replica size to 1 vCPU / 2 GiB, which costs about $29–32/month warm. |
| About **125,000 visits/month**                                          | The 2M free requests run out, after which requests cost $0.40/M.                                                                                                                                                             |
| About **200,000 visits/month**                                          | The 100 GB free Azure egress runs out.                                                                                                                                                                                       |
| Neon is awake most of the day                                           | Compute reaches about **$19/month** at 0.25 CU always on. Raise maximum CU when CPU stays at the limit, and disable scale-to-zero on Launch if wake-ups are noticeable.                                                      |
| About **625,000 visits/month** with no cache hits                       | R2 reaches its 10M free reads. Realistically this happens much later because Cloudflare serves cached images.                                                                                                                |
| About 3,000 images, or 10 GB in R2                                      | R2 storage starts costing $0.015/GB-month. Resizing before upload delays this point.                                                                                                                                         |
| More than 250 emails/day sustained                                      | Upgrade Brevo or move order updates to WhatsApp Business. Brevo allows 300/day; at 2% conversion and 2 emails/order, that is about 7,500 visits/day.                                                                         |
| Pages are slow because every request is rendered dynamically            | Cache storefront pages with `revalidate`, using Payload `afterChange` hooks to revalidate. Then proxy `www` through Cloudflare (section 2) to cache pages at the edge.                                                       |
| Large mostly-Indian traffic                                             | Re-evaluate moving the app and database together to Central India or Mumbai, for example Container Apps Central India + Azure PostgreSQL, or AWS `ap-south-1`.                                                               |

## 8. Implementation checklist

**Code changes before the first deployment**

- [ ] Configure the S3 plugin with `disablePayloadAccessControl`, `generateFileURL`, and `S3_PUBLIC_URL`, including `.env.example` and production validation.
- [ ] Add Media `imageSizes` for WebP variants, and output `srcSet` in `ProductCard`, the home page, and the product page.
- [ ] Add GitHub Actions workflows: build and deploy, migration job, nightly `pg_dump`, and weekly media sync.

**Accounts and infrastructure**

- [ ] Put the domain on Cloudflare DNS and verify the Brevo sender domain with SPF, DKIM, and DMARC.
- [ ] Create the Azure subscription, a resource group in Southeast Asia, budget alerts, ACR Basic, a Container Apps environment (Consumption only), the app, the migration job, managed identity with `AcrPull`, and an OpenID Connect federated credential for GitHub.
- [ ] Create a Neon Launch project in `aws-ap-southeast-1` with `pg_trgm`, roles `app_rw` and `migrator`, 7-day history, and daily snapshots.
- [ ] Create R2 buckets: `calm-media` with a custom domain and Cache Rule, and private `calm-backups` with 30-day lifecycle deletion. Create separate, narrowly scoped tokens for each bucket.

**Go-live gates**

- [ ] Migrations are applied. Create the first owner through `/admin` **before** public DNS cutover, and never run the local seed against production.
- [ ] Upload an image and confirm that variants appear in R2 and that `media.<domain>` returns `cf-cache-status: HIT` on the second request.
- [ ] Brevo test email (password reset / contact) delivered, not in spam.
- [ ] Restore drill (Neon branch + `pg_dump`) completed.
- [ ] Lighthouse mobile results for the home and product pages are recorded, with LCP under 2.5 s.
- [ ] Budget alerts, the Log Analytics cap, and an uptime check on `/health` are configured.

Checkout, orders, and customer accounts are not complete in the app yet. Deploying this plan does not enable them. WhatsApp order updates can be added once orders exist.

## 9. Sources

- Container Apps billing (free grant, idle vs active, management fee conditions): https://learn.microsoft.com/en-us/azure/container-apps/billing
- Container Apps custom domains with free managed certificates: https://learn.microsoft.com/en-us/azure/container-apps/custom-domains-managed-certificates
- Southeast Asia meter prices (Container Apps, Container Registry): https://prices.azure.com/api/retail/prices
- Container Apps pricing page: https://azure.microsoft.com/en-us/pricing/details/container-apps/
- Neon pricing (Launch $0.106/CU-hour, storage $0.35/GB-month, restore $0.20/GB-month, snapshots $0.09/GB-month, Free 6-hour history, no SLA on Launch): https://neon.com/pricing
- Neon regions: https://neon.com/docs/introduction/regions
- Cloud Run custom domains (domain mapping preview / not production-recommended): https://cloud.google.com/run/docs/mapping-custom-domains
- Firebase Hosting with Cloud Run (60 s timeout): https://firebase.google.com/docs/hosting/cloud-run
- Firebase Hosting cookie stripping (only `__session` passes through): https://firebase.google.com/docs/hosting/manage-cache
- Cloudflare Origin Rules (Host header override is Enterprise only): https://developers.cloudflare.com/rules/origin-rules/
- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Brevo free plan limits: https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan
