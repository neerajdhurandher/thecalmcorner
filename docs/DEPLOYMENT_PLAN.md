# The Calm Corner — Azure Deployment Plan (India)

This is the final launch architecture. It is designed for **100% Indian shoppers** at about **1,000 visits/month**, and both the app and the database stay in India. For the multi-provider comparison and free-tier formulas, see [CLOUD_DEPLOYMENT_PLAN.md](./CLOUD_DEPLOYMENT_PLAN.md).

> Prices are USD list prices for **Central India**, checked on 29 Nov 2026 with the Azure Retail Prices API. They exclude **18% GST** and currency conversion. Usage figures are **assumptions to validate after launch**, not measurements.

## 1. Architecture

| Layer          | Service                                                                                    | Region                  |
| -------------- | ------------------------------------------------------------------------------------------ | ----------------------- |
| App            | **Azure Container Apps**: workload-profiles environment using only the Consumption profile | Central India (Pune)    |
| Database       | **Azure Database for PostgreSQL Flexible Server**, Burstable **B1ms**, PostgreSQL 16       | Central India           |
| Networking     | VNet with app and database subnets; the database has **private access only**               | Central India           |
| Image registry | **Azure Container Registry Basic**, pulled through managed identity                        | Central India           |
| Logs           | Log Analytics workspace with a daily cap                                                   | Central India           |
| Media          | **Cloudflare R2** + `media.<domain>` through the Cloudflare CDN                            | Edge locations in India |
| DNS            | **Cloudflare Free**                                                                        | —                       |
| Email          | **Brevo Free** SMTP relay (587 + STARTTLS); WhatsApp Business later                        | —                       |
| CI/CD          | **GitHub Actions** with OpenID Connect sign-in to Azure (no stored Azure keys)             | —                       |

```text
Shopper (India)
  ├─ media.<domain> ─► Cloudflare edge (India) ─► R2 bucket calm-media
  └─ www.<domain> (DNS only) ─► Container Apps, Central India (1 warm replica, up to 3)
                                  │  private VNet, TLS
                                  ├─► PostgreSQL Flexible Server B1ms (private access, 35-day PITR)
                                  └─► Brevo SMTP 587
Container Apps Jobs (same VNet): migrate on release · nightly pg_dump → R2 calm-backups
```

**Why this combination**

- The app and database are in the same Indian region, so a database query takes about 1 ms.
- This is the cheapest option that scales automatically. Container Apps provides a **free managed TLS certificate** for a custom domain, while AWS ECS and Google Cloud Run need a load balancer for that (about $17–22/month).
- The database is managed and has an SLA. It is backed up automatically, kept off the internet, and can be scaled by changing tiers without moving data.

## 2. Resource inventory

Use one resource group, `rg-calmcorner-prod`, in **Central India**.

| Resource                            | Name (suggested)                           | Key settings                                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Virtual network                     | `vnet-calm`                                | `10.20.0.0/16`; subnet `snet-apps` `/27`, delegated to `Microsoft.App/environments`; subnet `snet-db` `/28`, delegated to `Microsoft.DBforPostgreSQL/flexibleServers`                                                             |
| Private DNS zone                    | `calm.private.postgres.database.azure.com` | Linked to `vnet-calm`; created by the PostgreSQL wizard                                                                                                                                                                           |
| PostgreSQL Flexible Server          | `psql-calm-prod`                           | B1ms (1 vCore, 2 GiB); 32 GiB storage with **auto-grow on**; **private access (VNet integration)**; backup retention **35 days**; locally redundant backup; `azure.extensions = PG_TRGM`; TLS required (default)                  |
| Log Analytics workspace             | `log-calm`                                 | 30-day retention and a **daily cap of 0.15 GB**                                                                                                                                                                                   |
| Container Apps environment          | `cae-calm`                                 | Workload-profiles type using **only the Consumption profile**, VNet `snet-apps`, and Log Analytics `log-calm`. Do **not** add Dedicated profiles, private endpoints or planned maintenance; they add a $0.10/hour management fee. |
| Container registry                  | `acrcalmprod`                              | Basic SKU; admin user **disabled**; scheduled purge keeps the last 5 tags                                                                                                                                                         |
| Container app                       | `ca-calm-web`                              | Section 3                                                                                                                                                                                                                         |
| Container Apps Job (manual trigger) | `job-calm-migrate`                         | Uses the same image; command `node_modules/.bin/payload migrate`; `DATABASE_URL` is the `migrator` role                                                                                                                           |
| Container Apps Job (scheduled)      | `job-calm-backup`                          | Nightly at 02:00 IST, written as cron in UTC (`30 20 * * *`). Uses a small image with `postgres:16` client + `rclone`. Runs `pg_dump -Fc` and uploads to R2 `calm-backups/db/`                                                    |
| Budget                              | `budget-calm`                              | $40/month, with alerts at 50%, 80%, and 100% of actual spend and at 100% of forecast spend                                                                                                                                        |

**Decide at creation:** Geo-redundant backup can be chosen only when the server is created. A VNet-integrated server also cannot later move to another VNet or subnet. This plan uses **private access** and **locally redundant** backup; the nightly `pg_dump` to Cloudflare provides the off-site copy.

## 3. App configuration (`ca-calm-web`)

| Setting       | Value                                                                 | Reason                                                                                       |
| ------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Image         | `acrcalmprod.azurecr.io/calm-web:<git-sha>`, `linux/amd64`            | Uses the existing [Dockerfile](../Dockerfile) unchanged                                      |
| CPU / memory  | **0.5 vCPU / 1 GiB**                                                  | Raise to 1 vCPU / 2 GiB if memory stays above 75% or image uploads (`sharp`) fail            |
| Replicas      | **min 1 / max 3**                                                     | The warm replica prevents cold starts, and the maximum limits runaway cost                   |
| Scale rule    | HTTP, 30 concurrent requests per replica                              | Tune after the load test                                                                     |
| Ingress       | External, target port `3000`, insecure connections **disabled**       | The Dockerfile listens on 3000                                                               |
| Probes        | Liveness, readiness, and startup all use HTTP `/health`               | Do not use `/ready` for probes. It queries the database; run it manually after each release. |
| Revision mode | **Multiple**                                                          | Supports zero-downtime traffic switching and rollback in seconds                             |
| Identity      | System-assigned managed identity with `AcrPull` on `acrcalmprod` only | No registry passwords                                                                        |
| Custom domain | `www.<domain>` with a managed certificate                             | Section 6                                                                                    |

**Environment variables and secrets**

| Variable                                                                   | Value / source                                                                                              |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `SERVER_URL`                                                               | `https://www.<domain>`                                                                                      |
| `PAYLOAD_SECRET`                                                           | Secret; generate with `openssl rand -hex 32`                                                                |
| `DATABASE_URL`                                                             | Secret: `postgresql://app_rw:<pw>@psql-calm-prod.postgres.database.azure.com:5432/calm?sslmode=verify-full` |
| `DATABASE_POOL_MAX`                                                        | `5`; new setting (section 4)                                                                                |
| `S3_BUCKET=calm-media`, `S3_REGION=auto`, `S3_ENDPOINT`                    | Plain values; the endpoint is the R2 S3 API URL                                                             |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`                                 | Secret: an R2 token with **Object Read & Write on `calm-media` only**                                       |
| `S3_PUBLIC_URL`                                                            | `https://media.<domain>`; new, used by `generateFileURL` (section 5)                                        |
| `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_REQUIRE_TLS=true` | Plain values                                                                                                |
| `SMTP_USER`, `SMTP_PASSWORD`                                               | Secret: Brevo SMTP login and **SMTP key**                                                                   |
| `SMTP_FROM_ADDRESS`, `EMAIL_FROM_NAME`                                     | Sender on your own domain, verified in Brevo with SPF, DKIM, and DMARC                                      |

Secrets are stored as Container Apps secrets, which are encrypted at rest. Move them to Key Vault references when more people need access.

## 4. Database: secure, reliable, scalable, backed up

| Need        | How it is met                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Secure      | **No public endpoint**; it is reachable only from the VNet. TLS is enforced, and `sslmode=verify-full` also checks the certificate. Roles are separated: `app_rw` for the app, `migrator` for schema changes and `backup_ro` for dumps. The server admin login is used only for setup. Data is encrypted at rest by default. Staff login already locks after 5 failed attempts.                                                                                                                |
| Reliable    | Managed patching and automatic restart. The Burstable tier has an availability SLA but **no zone-redundant high availability**; that requires General Purpose (section 8).                                                                                                                                                                                                                                                                                                                     |
| Backups     | (1) **Automatic backups with point-in-time restore for 35 days**. Backup storage is free up to 100% of provisioned storage. (2) **Nightly `pg_dump`** to Cloudflare R2 `calm-backups/db/`, which is private and deletes files after 30 days, giving an off-provider copy. (3) Before a risky migration, **start `job-calm-backup` manually**. Burstable does not support on-demand server backups.                                                                                             |
| Scalable    | Change the compute tier, for example B1ms → B2s → General Purpose, with a short restart. Storage auto-grows without downtime. Read replicas are available on General Purpose.                                                                                                                                                                                                                                                                                                                  |
| Connections | B1ms allows only **35 user connections**. The `pg` default pool is 10 per replica, which could exceed this with 3 replicas, an overlapping new revision, and jobs. **Code change:** cap the Payload pool with a new `DATABASE_POOL_MAX=5` setting, and cap the [readiness route](../src/app/ready/route.ts) pool at `max: 1`. Example: 4 replicas × 6 + migration 5 + backup 1 = 30 ≤ 35. The built-in PgBouncer is **not available on Burstable**; enable it after moving to General Purpose. |
| Extensions  | Allow-list `PG_TRGM` in the `azure.extensions` server parameter, then run `CREATE EXTENSION pg_trgm;` before the first migration.                                                                                                                                                                                                                                                                                                                                                              |

**Developer access:** The database has no public IP. For ad-hoc SQL, run a one-off Container Apps Job with `psql`, or use `az containerapp exec` into the backup job. Do not open a public firewall rule.

**Restore drill (before go-live):**

1. Restore the server to one hour earlier as a **new** server, `psql-calm-restore`.
2. Check products and content, then delete the restored server, which is billed hourly.
3. Restore last night's `pg_dump` into a local PostgreSQL 16 database once.

## 5. Media: fast image loading

1. **R2 bucket `calm-media`**, public only through the custom domain `media.<domain>`, which is proxied by Cloudflare. Do not use the `r2.dev` URL in production.
2. **Cloudflare Cache Rule** for `media.<domain>/*`: cache everything, with a 30-day edge TTL and 7-day browser TTL. Treat uploads as immutable; replace an image by uploading a new file.
3. **Serve images directly, not through the app.** In [payload.config.ts](../src/payload.config.ts), set `disablePayloadAccessControl: true` and `generateFileURL` → `${S3_PUBLIC_URL}/${filename}` for `media`. Add `S3_PUBLIC_URL` to `.env.example` and production validation. Both options exist in `@payloadcms/storage-s3` 3.94.1. Media is already publicly readable in [Media.ts](../src/collections/Media.ts).
4. **Create WebP variants at upload.** In [Media.ts](../src/collections/Media.ts), add `imageSizes`, for example `thumb` 400 px, `card` 800 px and `hero` 1600 px, with WebP quality 80. Output `srcSet` from these variants in [ProductCard.tsx](../src/components/storefront/ProductCard.tsx), the home page and the product page. Those pages currently use a single `src`.
5. Lazy-load images below the first screen. Load the first hero or product image eagerly with `fetchPriority="high"`.
6. Resize originals to about 2,400 px on the long side before upload.

Result: instead of 3–5 MB originals, phones download about **60–150 KB WebP** images from Cloudflare edge locations in India. The app spends no CPU or bandwidth on images.

**Media backup:** Run a weekly GitHub Actions `rclone sync` from `calm-media` to `calm-backups/media/`.

## 6. Domain, DNS and email (Cloudflare)

| Record                    | Type / target                                                     | Proxy                                                                 |
| ------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| `www`                     | CNAME → `ca-calm-web.<env-id>.centralindia.azurecontainerapps.io` | **DNS only (grey cloud)**; required for the Azure managed certificate |
| `asuid.www`               | TXT → the app's custom-domain verification ID                     | —                                                                     |
| `@` (apex)                | Redirect Rule → `https://www.<domain>`                            | Proxied                                                               |
| `media`                   | R2 custom domain                                                  | Proxied, added automatically by R2                                    |
| SPF / DKIM / DMARC        | TXT/CNAME values from Brevo                                       | —                                                                     |
| CAA (only if you use CAA) | Allow `digicert.com`                                              | Required for Azure managed certificate renewal                        |

## 7. Release pipeline (GitHub Actions)

1. **Sign-in:** Use an Entra app registration with a **federated credential** for `repo:neerajdhurandher/thecalmcorner:ref:refs/heads/main`. Grant `AcrPush` on the registry and `Contributor` on `rg-calmcorner-prod` only.
2. **CI** on every push: lint, type-check, and test (existing).
3. **Build** on `main`: build the image, then push `calm-web:<sha>` to ACR.
4. **Migrate:** Update `job-calm-migrate` to `<sha>`, start it and wait. **If it fails, stop**; the current revision keeps serving traffic.
5. **Deploy:** Create a new revision with **0% traffic**, then smoke-test `/health`, `/ready`, the home page and a product page through the revision label URL.
6. **Promote:** Send 100% of traffic to the new revision. To **roll back**, send traffic back to the previous revision. Schema changes must stay backward compatible: expand, deploy, then contract.

Test `docker run ... calm-web node_modules/.bin/payload migrate` locally against a scratch database before the first cloud release.

## 8. Monthly cost

Traffic model: 1,000 visits/month, 4 page views and 16 app requests per visit after images move to R2, 4 active seconds per visit, 30 hours/month of admin activity, and about 0.5 MB of app egress per visit.

| Item                                           | Basis (Central India list price)                                                                                                              | USD/month          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| PostgreSQL B1ms compute                        | $0.0245/hour × 730                                                                                                                            | **17.89**          |
| PostgreSQL storage                             | 32 GiB × $0.131                                                                                                                               | **4.19**           |
| PostgreSQL backup storage                      | Free up to 32 GiB; extra $0.095/GB                                                                                                            | 0.00               |
| Container Apps, 1 warm replica                 | 0.5 vCPU / 1 GiB, 30 days. Idle $0.000003 and active $0.000024 per vCPU-second; memory $0.000003 per GiB-second; after the monthly free grant | **10.04–11.22**    |
| Container Apps requests                        | About 16,000 of the 2M free                                                                                                                   | 0.00               |
| Container Apps Jobs (migrate, backup)          | A few minutes/day; within the free grant                                                                                                      | 0.00               |
| Container Registry Basic                       | $0.1666/day                                                                                                                                   | **5.07**           |
| Private DNS zone                               | 1 zone                                                                                                                                        | ≈ 0.50             |
| Log Analytics                                  | Under the 5 GB/month free ingestion; daily cap set                                                                                            | 0.00               |
| Internet egress                                | About 0.5 GB; the first 100 GB/month is free                                                                                                  | 0.00               |
| VNet, managed certificate                      | No charge                                                                                                                                     | 0.00               |
| Cloudflare R2, CDN, DNS; Brevo; GitHub Actions | Free tiers                                                                                                                                    | 0.00               |
| **Total**                                      |                                                                                                                                               | **≈ $37.70–38.90** |
| **Total incl. 18% GST**                        |                                                                                                                                               | **≈ $44.50–45.90** |

**Ways to reduce cost if needed**

| Change                                              | Saves                 | Trade-off                                                                               |
| --------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------- |
| Minimum replicas `0` instead of `1`                 | ≈ $9–10               | The first visitor after an idle period waits several seconds for a cold start           |
| Use GitHub Container Registry (GHCR) instead of ACR | ≈ $5                  | Needs a long-lived GitHub token stored as a registry secret instead of managed identity |
| Stop the database when not needed (staging only)    | Compute while stopped | Never for production; Azure also restarts stopped servers automatically after 7 days    |

Azure's 12-month free offer for PostgreSQL does not apply to direct pay-as-you-go sign-ups from India, so this plan uses full list prices. A new account may still receive short-term trial credit. Budgets send alerts but **do not cap spending**; the real limits are `max replicas = 3` and the fixed database tier.

## 9. Growth path (no re-architecture)

| Signal                                                            | Action                                                                                                                                        | Cost effect                                                              |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Each extra 1,000 visits/month                                     | No action required                                                                                                                            | ≈ +$0.04 (4 s × 0.5 vCPU × active–idle difference)                       |
| App CPU above 70% or p95 response above 1 s                       | Replicas scale out automatically up to max. If needed, raise the replica size to 1 vCPU / 2 GiB, then raise max.                              | +$0.054/hour per extra 0.5/1 replica; 1 vCPU / 2 GiB warm ≈ $22–24/month |
| Database CPU credits regularly exhausted, or CPU above 80%        | B1ms → **B2s** (2 vCores, 4 GiB)                                                                                                              | $17.89 → $71.54                                                          |
| Need zone-redundant high availability, PgBouncer or read replicas | Move to General Purpose and enable high availability                                                                                          | Check the calculator before upgrading                                    |
| About 125,000 visits/month                                        | The 2M free requests run out                                                                                                                  | $0.40 per extra 1M requests                                              |
| About 200,000 visits/month                                        | The 100 GB free egress runs out                                                                                                               | About $0.06–0.11/GB                                                      |
| More than 10 GB of images                                         | R2 storage starts to be billed                                                                                                                | $0.015/GB-month                                                          |
| More than 250 emails/day sustained                                | Upgrade Brevo or move order updates to WhatsApp Business                                                                                      | Plan dependent                                                           |
| Pages slow because of dynamic rendering                           | Cache storefront pages (`revalidate` + Payload `afterChange` revalidation), then proxy `www` through Cloudflare with an Origin CA certificate | $0                                                                       |

## 10. Implementation checklist

**Code changes before the first deployment**

- [ ] S3 plugin: `disablePayloadAccessControl`, `generateFileURL`, and `S3_PUBLIC_URL`, including `.env.example` and production validation.
- [ ] Media `imageSizes` (WebP) and `srcSet` in `ProductCard`, the home page and the product page.
- [ ] Database pool cap: `DATABASE_POOL_MAX` in [payload.config.ts](../src/payload.config.ts), with production default 5, and `max: 1` in the readiness route.
- [ ] Backup job image (`postgres:16` client + `rclone`) and its script.
- [ ] GitHub Actions: build, migrate, deploy and promote; weekly media sync.

**Infrastructure, in this order**

- [ ] Azure subscription; resource group in Central India; budget alerts.
- [ ] VNet and subnets → PostgreSQL Flexible Server with private access, B1ms, 35-day retention, auto-grow, `PG_TRGM` allow-listed → database `calm`, roles `app_rw`, `migrator` and `backup_ro`, and `CREATE EXTENSION pg_trgm`.
- [ ] Log Analytics with cap → Container Apps environment in the VNet → ACR Basic → app with managed identity and `AcrPull` → migration and backup jobs.
- [ ] Cloudflare: domain, R2 buckets `calm-media` with a custom domain and Cache Rule, plus `calm-backups` with 30-day lifecycle; scoped tokens; DNS records in section 6.
- [ ] Brevo: verify sender domain and create an SMTP key.
- [ ] GitHub: federated credential and repository variables. Store no Azure secrets.

**Go-live gates**

- [ ] Migrations applied. Create the first owner through `/admin` **before** public DNS cutover, and never run the local seed against production.
- [ ] Upload an image: variants should appear in R2, and `media.<domain>` should show `cf-cache-status: HIT` on the second request.
- [ ] Brevo test email delivered, not in spam.
- [ ] Restore drill: point-in-time restore plus `pg_dump` restore completed.
- [ ] Nightly backup job succeeded and a file exists in `calm-backups/db/`.
- [ ] Lighthouse mobile results for the home and product pages are recorded, with LCP under 2.5 s.
- [ ] Budget alerts, Log Analytics cap and an uptime check on `/health` are configured.

The commerce MVP is implemented, but production checkout remains disabled until a real payment gateway is selected and verified. Apply the commerce migrations and verify scheduled reservation expiry and SMTP delivery before enabling live orders. Customer accounts remain deferred.

## 11. Sources

- Azure Retail Prices API (Central India: PostgreSQL B1ms, B2s, storage and backup; Container Apps; Container Registry; Log Analytics; bandwidth): https://prices.azure.com/api/retail/prices
- Container Apps billing (free grant, active vs idle, management fee): https://learn.microsoft.com/en-us/azure/container-apps/billing
- Container Apps custom domains with free managed certificates: https://learn.microsoft.com/en-us/azure/container-apps/custom-domains-managed-certificates
- PostgreSQL Flexible Server pricing: https://azure.microsoft.com/en-us/pricing/details/postgresql/flexible-server/
- PostgreSQL Flexible Server backup and restore: https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-backup-restore
- PostgreSQL Flexible Server private networking: https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-networking-private
- PostgreSQL extensions (`azure.extensions`): https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-extensions
- PgBouncer on Flexible Server: https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-pgbouncer
- Azure free account offers: https://azure.microsoft.com/en-us/free/
- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Brevo free plan limits: https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan
