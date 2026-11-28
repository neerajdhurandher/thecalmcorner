# Cloud deployment and free-tier capacity plan

**Status:** comparison and proposed rollout only; no accounts or resources provisioned.
**Pricing review date:** 28 November 2026.
**Scope:** services needed by this application, across AWS, Google Cloud, Azure and
Oracle Cloud, plus mixed-provider alternatives. This is not an inventory of every
product those providers sell.

## 1. Decision summary

- **Managed scaling with minimal application changes:** Google Cloud Run or Azure
  Container Apps, using the existing Docker image.
- **Best candidate for free-tier-heavy hosting of Indian traffic:** Azure Container
  Apps + Neon PostgreSQL + Cloudflare R2 + Brevo SMTP. This is conditional on measured
  usage, account eligibility and region availability, not a guaranteed free store.
- **Cloud Run remains a good scalable choice if small network charges are acceptable.**
  Its 2 million free requests do not make internet transfer free. The current pricing
  page describes only 1 GiB/month of free transfer **within North America**; do not
  budget that allowance for an Indian audience.
- **Best long-term all-native managed candidate:** AWS containers on ECS/Fargate,
  with RDS PostgreSQL, S3 and SES; or Lambda with a validated Next.js/Payload integration.
  New-account credits are temporary, and containers/RDS are not an indefinitely free
  full stack.
- **Azure-native email has a lifecycle blocker:** ACS Email is listed for retirement
  on 30 September 2028, with onboarding/expansion restrictions introduced during the
  transition. Do not select it for a new long-term deployment merely to keep every
  service in Azure. Microsoft 365 alternatives require separate licensing and are
  not an Azure-native free transactional-email replacement.
- **Most substantial ongoing all-native free infrastructure:** Oracle A1 VM running
  the app and PostgreSQL, with persistent volumes and OCI Email Delivery. This trades
  managed scaling and predictable availability for VM maintenance and reclamation risk.

For a customer-facing store, paying modestly for backups, availability and reliable
email is preferable to making the architecture fragile to preserve a zero bill.

## 2. Application constraints

The current application is one Next.js + Payload server, not a static website.

| Requirement | Existing implementation                                                                                                            | Deployment implication                                                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime     | [Dockerfile](../Dockerfile), standalone Next.js output                                                                             | Managed containers are the lowest-change option                                                                                               |
| Database    | PostgreSQL adapter in [Payload configuration](../src/payload.config.ts)                                                            | Requires PostgreSQL, migrations and `pg_trgm`; Firestore, DynamoDB, Azure SQL and Oracle Autonomous Database are not drop-in replacements     |
| Rendering   | Dynamic [storefront layout](<../src/app/(storefront)/layout.tsx>), database-backed [catalog](../src/storefront/catalog.ts)         | Visits consume database work; React request memoization is not a persistent CDN cache                                                         |
| Media       | [Media collection](../src/collections/Media.ts), S3 adapter                                                                        | Ephemeral container files cannot preserve uploads; S3/R2/OCI S3 compatibility must be tested; GCS/Blob need their appropriate storage adapter |
| Images      | Next.js Image in [home page](<../src/app/(storefront)/page.tsx>) and [product cards](../src/components/storefront/ProductCard.tsx) | Image processing, source reads and response bytes consume resources                                                                           |
| Email       | Nodemailer SMTP with required production TLS                                                                                       | Select a real SMTP endpoint; API-only email requires an adapter change                                                                        |
| Operations  | `/health`, `/ready`, committed migrations                                                                                          | Run migrations once before a release, not from every autoscaled instance                                                                      |

**Storage location is not delivery location.** Configuring R2/S3 alone does not prove
images bypass the app. Payload media routes or Next.js image optimization can proxy
bytes through the application. Direct object/CDN delivery needs explicit configuration,
appropriate public-media access rules, and verification of the actual image URLs.

The existing storefront is not yet a complete transactional store. Deployment does
not enable checkout, orders, customer authentication or other unimplemented features.

## 3. All services in one cloud

### 3.1 Native service map

| Layer                 | AWS                                                                                            | Google Cloud                                                                                                   | Azure                                                                                | Oracle Cloud                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| App runtime           | ECS/Fargate for existing container; Lambda with validated integration; EC2 for self-management | Cloud Run; Compute Engine for self-management                                                                  | Container Apps Consumption; Linux VM for self-management                             | A1 Compute VM; paid container/cluster architecture later                                                  |
| PostgreSQL            | RDS PostgreSQL; Aurora PostgreSQL if justified later                                           | Cloud SQL PostgreSQL; AlloyDB if justified later                                                               | Azure Database for PostgreSQL Flexible Server                                        | Self-hosted PostgreSQL on Compute for free option; OCI Database with PostgreSQL is a separate paid option |
| Media                 | S3                                                                                             | Cloud Storage, requiring GCS adapter                                                                           | Blob Storage, requiring Azure adapter                                                | Persistent block volume or Object Storage via tested S3-compatible endpoint                               |
| Transactional email   | SES SMTP                                                                                       | Native managed SMTP gap: reviewed GCP guidance recommends third-party providers or paid Google Workspace relay | ACS Email SMTP exists but retires 30 September 2028; not recommended for a new stack | OCI Email Delivery SMTP                                                                                   |
| Secrets               | Secrets Manager or Parameter Store, according to required features                             | Secret Manager                                                                                                 | Key Vault                                                                            | OCI Vault                                                                                                 |
| Image registry/builds | ECR + CodeBuild                                                                                | Artifact Registry + Cloud Build                                                                                | Container Registry + Azure DevOps/build tooling                                      | Build on VM initially; registry/DevOps usage must be separately budgeted                                  |
| Logs/metrics          | CloudWatch                                                                                     | Cloud Logging + Monitoring                                                                                     | Azure Monitor / Log Analytics                                                        | OCI Logging + Monitoring                                                                                  |
| DNS/TLS/edge          | Route 53 + ACM + optional CloudFront/load balancer                                             | Cloud DNS + managed HTTPS + optional load balancer/CDN                                                         | Azure DNS + managed HTTPS + optional Front Door                                      | OCI DNS + VM reverse proxy/TLS or load balancer                                                           |
| Recovery              | RDS backups + S3 policy                                                                        | Cloud SQL backups + storage policy                                                                             | PostgreSQL backups + Blob policy                                                     | PostgreSQL dumps + media backup, with OCI volume backups as an additional layer                           |

Optional edge, DNS, private networking, registries and secrets are **not assumed free**.
Use the provider-issued HTTPS URL during a preview if a custom-domain setup would add
cost. A custom domain itself is normally a separate purchase.

### 3.2 Free eligibility and paid baseline

| Native option    | Free or trial allowance relevant here                                                                                                                                                                            | What prevents an ongoing guaranteed $0 bill?                                                                                                                                                      | Scaling and ownership                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| AWS managed      | New-customer Free plan: $100 initial credits, up to $100 more earned, maximum 6 months or credit exhaustion. Lambda Event Functions have 1M requests + 400,000 GB-seconds/month                                  | RDS, container compute, storage, networking and supporting services; credit eligibility and Free-plan service restrictions                                                                        | Excellent managed growth; Lambda integration or ECS architecture needs validation             |
| GCP managed      | Cloud Run request billing: 2M requests, 180,000 vCPU-seconds, 360,000 GiB-seconds/month. Eligible new accounts: $300/90-day trial                                                                                | Cloud SQL has no ongoing free PostgreSQL allowance established by this review; email is not a complete GCP-native managed solution; Indian internet transfer can be billable from the first bytes | Excellent automatic container scaling; database sized separately                              |
| Azure managed    | Container Apps Consumption: 2M requests, 180,000 vCPU-seconds, 360,000 GiB-seconds/subscription/month. $200/30-day new-account trial; selected services have 12-month offers                                     | PostgreSQL/Blob/registry offer eligibility must be confirmed; introductory offers expire; ACS Email retirement makes a new long-term all-native email choice unsuitable                           | Excellent automatic container scaling; PostgreSQL upgrades independently; prefer hybrid email |
| OCI self-managed | Current A1 allowance: 1,500 OCPU-hours + 9,000 GB-hours/month, described as 2 OCPUs/12 GB for an Always Free tenancy; 200 GB combined boot/block storage; five volume backups; Email Delivery 3,000 emails/month | Free capacity may be unavailable; idle instances can be reclaimed; backup destinations, storage and service quotas still constrain usage                                                          | App and PostgreSQL share one VM; patches, recovery and scaling are our responsibility         |

Do not use older Oracle estimates of 4 OCPUs/24 GB: the current reviewed documentation
states **2 OCPUs/12 GB**. Confirm the actual tenancy allowance before provisioning.

For Azure, the public free-service catalogue did not expose a complete usable
PostgreSQL/Blob offer table during this review. Their allowances are deliberately
**not invented or treated as guaranteed**. Confirm them in the account before making
a native free-tier promise. The catalogue also says direct pay-as-you-go signups in
India and China do not currently receive the 12-month offer; eligible Azure Free
signups must move to pay-as-you-go within 30 days to retain those benefits.

### 3.3 Native storage, bandwidth and operational caveats

- **AWS:** S3 and SES fit existing adapters, but request grants for Lambda do not
  include RDS, CloudFront, NAT gateways, public IPs or every other charge. SES currently
  lists an Essentials tier at $0.16/1,000 emails for the first volume band, with
  attachment/data charges and other plans separately. Confirm the account's pricing
  plan and production sending approval.
- **GCP:** Cloud Storage free usage in eligible US regions includes 5 GB-months,
  5,000 Class A operations, 50,000 Class B operations and eligible 100 GB outbound
  transfer. This is **not** the Cloud Run networking allowance and does not apply
  automatically to a Mumbai bucket. Artifact Registry has only 0.5 GB free storage;
  check the built image and retained versions. Secret Manager includes six active
  versions and 10,000 accesses/month. More secrets/versions can add charges.
- **GCP email:** Google Workspace relay is Google-operated but not an all-GCP
  transactional-email service or free tier. A self-hosted mail server introduces
  deliverability, abuse and port restrictions; do not choose it merely to claim
  an all-native free stack. The managed GCP option remains incomplete under the
  strict all-services-in-GCP requirement until an acceptable email solution is chosen.
- **Azure:** General internet bandwidth pricing includes the first 100 GB/month.
  Confirm applicability to the chosen service/routing; Front Door/CDN and inter-region
  transfer have their own pricing. Consumption replicas that do not scale to zero can
  accrue idle charges. Key Vault, Log Analytics and registry retention need budgets.
- **Azure email:** The official ACS retirement guide, updated 20 November 2026,
  explicitly lists Email as retired after 30 September 2028. Onboarding/expansion
  restrictions began in October 2026 and may expand during the transition. Confirm
  new-account availability, but use a supported external SMTP provider for this
  proposed long-term deployment rather than relying on a retiring service.
- **OCI:** Always Free Object Storage includes a 20 GB combined allowance in the
  Always-Free-only account state and 50,000 API requests/month. Trial/paid storage
  allocations differ. Outbound transfer allowance is 10 TB/month. Volume backups
  are not a substitute for a tested PostgreSQL-consistent backup and restore process.

A free GCP `e2-micro` or small burstable VM is not automatically large enough for
Payload + Next.js + PostgreSQL, particularly during builds. OCI A1 is the stronger
free VM candidate, subject to availability. Build and test the correct ARM image;
the current Docker image has not been validated on an OCI VM in this planning task.

## 4. Mixed-provider free-tier options

| Option | App                              | PostgreSQL | Media       | Email                            | Assessment                                                                                             |
| ------ | -------------------------------- | ---------- | ----------- | -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| H1     | GCP Cloud Run                    | Neon Free  | R2 Standard | Brevo Free SMTP                  | Lowest-change managed path; allow for GCP internet-transfer charges, especially India                  |
| H2     | Azure Container Apps Consumption | Neon Free  | R2 Standard | Brevo Free SMTP                  | Stronger candidate for near-zero early Indian hosting because of the broader Azure bandwidth allowance |
| H3     | AWS Lambda                       | Neon Free  | R2 Standard | Brevo Free SMTP or SES           | Requires validated Next.js/Payload Lambda integration; supporting AWS charges remain                   |
| H4     | OCI A1 VM, app only              | Neon Free  | R2 Standard | OCI Email Delivery or Brevo      | More free runtime headroom, but no removal of OCI capacity/reclamation risk or Neon limits             |
| H5     | Render Free web service          | Neon Free  | R2 Standard | Validated email adapter/provider | Demo only: idle sleep, ephemeral disk, external-traffic suspension risk and common SMTP ports blocked  |
| H6     | Vercel Pro                       | Neon       | R2          | SMTP provider                    | Paid commercial Next.js alternative, not a free commercial-store plan                                  |

### Shared free allowances

| Service                 | Reviewed allowance                                                              | Non-visit limit / failure mode                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Neon Free               | 100 CU-hours/project, 1 GB database/project, 5 GB public transfer/project/month | Fixed five-minute idle suspension; Free cannot disable scale-to-zero. History is short; independent backups needed |
| R2 Standard             | 10 GB-month storage, 1M Class A + 10M Class B operations/month, free egress     | Paid overages; Infrequent Access does not receive this free allowance                                              |
| Brevo Free              | 300 email sends/day; unused daily allowance does not roll over                  | Sending approval, branding and daily delivery/queue limits; no implication that every visit sends email            |
| Render Free             | 750 instance-hours/workspace/month                                              | Sleeps after 15 minutes; free PostgreSQL expires after 30 days; free service cannot use SMTP ports 25/465/587      |
| Vercel Hobby            | 1M function invocations/month, plus independent CPU/memory/bandwidth limits     | Personal/non-commercial use only; do not use for this business storefront                                          |
| Cloudflare Workers Free | 100,000 requests/day, 10 ms CPU/invocation                                      | Not a drop-in Docker host; CPU or compatibility can fail before daily requests run out                             |

Cloudflare D1 and Vercel database marketplace integrations are not a native PostgreSQL
replacement for this app. Hyperdrive connects to a database; it does not remove the
database provider or its bill. Workers would need a separate compatibility exercise
for Payload, PostgreSQL, SMTP and image processing.

Mixed-provider trade-offs: more accounts and secrets, potential database latency,
outbound charges on the **sender's** cloud, multiple quota/reset policies, and more
places to coordinate incident recovery. R2's free egress does not cancel Cloud Run,
Azure or database transfer charges.

## 5. How many visits exceed the free limits?

### 5.1 Definitions and assumptions

A **visit** means one browsing session, not one unique user or one page request.
One person can make several visits. Requests alone cannot establish unique-user limits.

These are planning assumptions, **not measurements of the current app**:

| Variable                        | Baseline assumption                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| Month                           | 30 days                                                                                   |
| Browsing                        | 4 page views/visit                                                                        |
| Browser HTTP requests           | 32/visit: 8 dynamic HTML/API/RSC requests, 8 other app/static requests, 16 image requests |
| No-offload origin requests      | All 32 reach the app; do not assume a CDN hit ratio                                       |
| Direct-media variant            | 16 reach app, 16 go directly to R2; requires delivery changes/verification                |
| App resources                   | 1 vCPU, 2 GiB memory; provisional, must be load-tested                                    |
| App usage                       | 4 billable instance-seconds/visit, averaged across the fleet                              |
| App bytes, no offload           | 2 MB/visit                                                                                |
| App bytes, direct-media variant | 0.2 MB/visit; remaining 1.8 MB delivered outside the app                                  |
| Public DB transfer              | 100 KB/visit                                                                              |
| Object reads                    | 32 operations/visit: assumed one HEAD + one GET per image                                 |
| Neon compute                    | 0.25 CU when active, only if workload actually fits this size                             |
| Background activity             | Zero in headline arithmetic; reserve capacity separately                                  |

MB/KB here are decimal (1 MB = 1,000,000 bytes); GiB is binary
(1 GiB = 1,073,741,824 bytes). Provider byte definitions must be verified when
replacing these assumptions with metered usage.

Billable instance-seconds are **not actual CPU execution seconds or visit duration**.
They include billed allocation time such as applicable startup/shutdown work.
Concurrent requests share allocation time; sum actual billed time across all instances
and divide by visits. Azure's activity/idle billing must also be measured separately.
Do not multiply a wall-clock session length by requests to estimate compute.

### 5.2 Calculation

```text
available_quota = monthly_quota - other_usage
visits_within_limit = floor(available_quota / usage_per_visit)
first_visit_exceeding_limit = visits_within_limit + 1

CPU usage/visit = vCPUs * billable_instance_seconds_per_visit
Memory usage/visit = GiB * billable_instance_seconds_per_visit

overall capacity = minimum of applicable request, compute, transfer and operation limits
```

For time-based/database/storage limits, include the traffic schedule or persistent
footprint rather than forcing everything into a requests-per-visit formula.

### 5.3 Request-only thresholds

| Meter                                                                           | Visits within allowance | First visit exceeding it |
| ------------------------------------------------------------------------------- | ----------------------: | -----------------------: |
| Cloud Run / Container Apps: 2M / 32 origin requests                             |            62,500/month |                   62,501 |
| Same, after verified direct-media routing: 2M / 16                              |           125,000/month |                  125,001 |
| Lambda Event Functions: 1M / 8 dynamic invocations, static/media outside Lambda |           125,000/month |                  125,001 |
| Lambda if all 32 requests invoke it: 1M / 32                                    |            31,250/month |                   31,251 |
| Workers, assuming 8 dynamic invocations and direct static assets: 100,000 / 8   |              12,500/day |          12,501 that day |

Lambda/Workers rows are hypothetical architectures, **not validated deployments**.
The Workers 10 ms CPU cap may fail on the first invocation regardless of request quota.
Vercel Hobby's invocation arithmetic is irrelevant to commercial eligibility.

### 5.4 Compute changes the Cloud Run / Container Apps result

At 1 vCPU/2 GiB, both have the following allocation-based thresholds under the
assumed request/active billing model, excluding idle charges and unrelated usage:

| Billable seconds/visit |      CPU limit |   Memory limit | Request limit at 32/visit | First compute/request limit exceeded |
| ---------------------- | -------------: | -------------: | ------------------------: | -----------------------------------: |
| 1 second               | 180,000 visits | 180,000 visits |                    62,500 |                         Visit 62,501 |
| 4 seconds, baseline    |         45,000 |         45,000 |                    62,500 |                         Visit 45,001 |
| 12 seconds             |         15,000 |         15,000 |                    62,500 |                         Visit 15,001 |

The baseline is `180,000 / 4 = 45,000`, and
`360,000 / (2 * 4) = 45,000`. Memory or CPU sizing changes the answer.
Cloud Run free compute is a spending-based grant at Tier 1 prices; higher-priced
regions can exhaust the equivalent grant sooner. Confirm the selected region.

**Container Apps correction:** These per-visit seconds fit Cloud Run request-based
billing. Container Apps bills replicas above the minimum count at the active rate for
their whole lifetime, including the scale-down cooldown. With sparse traffic, a
scale-to-zero app can therefore use its grant well before 45,000 visits. Its cost then
depends on how long replicas stay running each day, not on seconds per visit. The selected
launch plan uses one warm replica instead; see [DEPLOYMENT_PLAN.md](./DEPLOYMENT_PLAN.md).

For a hypothetical Lambda using 2 GB and four total billed execution-seconds/visit,
400,000 GB-seconds / 8 = **50,000 visits**, before networking and other charges.
Lambda duration, Cloud Run allocation time and Workers CPU are different meters;
the same assumed four seconds is not evidence of equal real usage across platforms.

### 5.5 Transfer and object-operation thresholds

| Meter and assumption                                        | Visits within allowance | First visit exceeding it |
| ----------------------------------------------------------- | ----------------------: | -----------------------: |
| Cloud Run 1 GiB eligible North-America transfer, 2 MB/visit |               536/month |                      537 |
| Same, verified direct-media variant at 0.2 MB/app visit     |             5,368/month |                    5,369 |
| Azure general 100 GB internet allowance, 2 MB/visit         |            50,000/month |                   50,001 |
| Neon 5 GB public transfer, 100 KB/visit                     |            50,000/month |                   50,001 |
| R2 10M Class B operations, 32/visit                         |           312,500/month |                  312,501 |
| OCI Object Storage 50,000 API operations, 32/visit          |             1,562/month |                    1,563 |
| Eligible GCS 50,000 Class B operations, 32/visit            |             1,562/month |                    1,563 |
| OCI 10 TB outbound allowance, 2 MB/visit                    |         5,000,000/month |                5,000,001 |

**For Indian Cloud Run traffic, do not claim the 536 or 5,368 visits are free:**
the reviewed pricing page restricts its 1 GiB grant to transfer within North America.
The first billable outbound bytes can therefore create charges. The general GCP
free-tier guide phrases the networking allowance differently; this plan uses the
stricter product pricing wording until the selected route/SKU is confirmed.

OCI's five-million figure is **bandwidth arithmetic, not VM throughput capacity**.
Using local persistent media avoids the Object Storage API meter but introduces
disk/recovery constraints. OCI/GCS operation totals must also subtract uploads,
backups, listings and administrative requests. If delivery uses only GET rather
than HEAD + GET, the corresponding read-operation capacity doubles.

### 5.6 Neon: visit distribution can dominate

Neon bills compute while the database is awake, including the five-minute inactivity
window. Even a lightly loaded store may keep the DB awake all day if queries arrive
at intervals shorter than five minutes. Autoscaling above 0.25 CU consumes the grant
faster.

- **Grouped traffic:** if the database is active two hours/day including idle tails,
  at fixed 0.25 CU, usage is `2 * 30 * 0.25 = 15 CU-hours/month`. Compute fits the
  100 CU-hour grant, though transfer/storage may not.
- **Isolated visits:** if each visit's final query occurs after four seconds of DB
  activity and the next visit starts after suspension, awake time is 304 seconds.
  Usage is `0.25 * 304 / 3,600 CU-hours/visit`. Capacity is **4,736 such visits**;
  visit **4,737** exceeds 100 CU-hours.
- **Continuous activity:** `100 / 0.25 = 400 active hours`, or **16.67 days**.
  A continuously active 30-day month uses `720 * 0.25 = 180 CU-hours`, exceeding
  the grant regardless of whether request or transfer allowances are exhausted.

Database-backed readiness monitors, polling and background jobs count too.
Do not disable essential monitoring to manufacture free-tier numbers; budget for it.
Database size (1 GB), retained audit history and recovery requirements cannot be
translated to visits without a data-growth model.

### 5.7 Email is driven by actions, not page views

Browsing the current storefront does not imply an email per visit. For future commerce,
an illustrative 2% conversion rate and two transactional emails/order means
`0.02 * 2 = 0.04 emails/visit`.

- Brevo: `300 / 0.04 = 7,500 visits/day` under that hypothetical conversion pattern.
  Visit 7,501 exceeds the **expected-value model**, not a guaranteed real boundary:
  actual orders/emails are discrete and vary. Signups, resets, campaigns and retries
  reduce headroom.
- OCI Email Delivery: `3,000 / 0.04 = 75,000 visits/month` on the same expected-value
  basis, with service sending limits/approval checked separately.
- Azure Communication Services and SES: budget metered email independently; free
  app requests do not establish free email eligibility.

### 5.8 Combined interpretation

| Architecture                                | First likely constraint under stated assumptions                                                                                                                                         |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All-native AWS managed                      | Credit burn/expiry and paid infrastructure; no universal free-visit boundary. Lambda request/duration thresholds describe only one meter                                                 |
| All-native GCP managed                      | Cloud SQL can incur costs at zero visits; email gap; Indian app internet transfer can be billable immediately                                                                            |
| All-native Azure managed                    | PostgreSQL/storage can incur costs before app grants are exceeded; verify introductory offers; ACS Email is not a recommended long-term service because of retirement                    |
| OCI A1 + local PostgreSQL/media + OCI Email | No app request-count ceiling established here; disk, capacity, operations and recovery constrain it. Object Storage variant has the illustrative 1,562-visit API boundary                |
| H1: Cloud Run + Neon + R2 + Brevo           | Indian transfer can be paid immediately; eligible NA no-offload scenario exceeds transfer at visit 537, long before 45,001 compute boundary                                              |
| H2: Container Apps + Neon + R2 + Brevo      | Grouped two-hour/day DB schedule: baseline compute exceeds at visit 45,001, before 50,001 transfer boundaries. Isolated schedule: Neon compute exceeds at visit 4,737                    |
| H3: Lambda hybrid                           | Architecture-dependent: hypothetical 50,001 duration boundary with eight dynamic invocations, but 31,251 request boundary if all 32 invoke Lambda; Neon and AWS supporting meters remain |

These tables are **quota exhaustion estimates**, not a promise of zero total cost,
guaranteed application throughput, or an automatic service shutdown. Paid cloud/R2
overages can charge; Free services can limit or suspend usage according to their
policies. Do not extrapolate monthly free grants into a guaranteed production SLA.

## 6. Cost model and operating headroom

Native monthly cost:

```text
app compute + database compute/storage/backups + object storage/operations
+ network transfer + email + registry/builds + secrets/logs + DNS/edge
- applicable free grants - eligible remaining credits
```

For credits, use measured dollar burn, not visit count:
`usable duration = min(credit expiry, remaining credit / monthly eligible burn)`.
For example, **hypothetical** $40/month eligible AWS usage consumes $100 in about
2.5 months, or earned $200 in five months, subject to the six-month account limit.
This is not a quote for the app.

An illustrative Cloud Run Tier 1 US compute/request calculation at 100,000 baseline
visits, no unrelated usage, 32 requests/visit, 1 vCPU/2 GiB and four billable
seconds/visit:

```text
CPU:      (400,000 - 180,000) * $0.000024 = $5.28
Memory:   (800,000 - 360,000) * $0.0000025 = $1.10
Requests: (3,200,000 - 2,000,000) / 1,000,000 * $0.40 = $0.48
Compute/request subtotal: $6.86/month
```

This excludes networking (200 GB at 2 MB/visit), database, storage, SMTP, monitoring,
builds, taxes and all other charges. It is not the total bill or a Mumbai-region
quote. Azure pricing pages returned unresolved dynamic price fields during review;
obtain selected-region rates from the calculator instead of substituting guesses.

For planning, reserve at least 20% of each grant for admin traffic, bots, probes,
releases and unexpected usage. Baseline compute capacity with that reserve becomes
**36,000 visits/month**, not 45,000. Eligible NA Cloud Run transfer at 2 MB/visit
becomes **429 visits**, not 536. These remain assumptions until measured.

Configure budget alerts and provider quotas. **Budget alerts are not spending caps**;
maximum instances are not monetary hard caps. Include abuse protection without
blindly caching admin, authentication, inventory or future checkout responses.

## 7. Proposed deployment and verification sequence

1. **Choose native versus hybrid and an actual region.** Prioritize Indian latency,
   account eligibility and recovery needs over US-only free storage grants.
2. **Confirm offers before provisioning.** Record the account's grants, expiry,
   overage behavior and selected regional rates. Quote the complete stack, not app
   compute alone. No provisioning is authorized by this plan.
3. **Prepare a preview.** Start with scale-to-zero, a conservative instance cap and
   the provisional 1 vCPU/2 GiB configuration. Keep database and app geographically
   close. Validate memory, image processing, cold starts and SMTP before retaining
   these settings.
4. **Wire durable storage and secrets.** Use provider secret stores; configure TLS,
   least-privilege bucket credentials and PostgreSQL TLS. Native GCS/Blob requires
   adapter changes. Test uploads after restart/redeployment and across instances.
5. **Validate PostgreSQL compatibility.** Confirm `pg_trgm`, pooling/transaction
   behavior and connection limits. Apply migrations once with a suitable migration
   connection. Bound app pool size against the maximum fleet size.
6. **Bootstrap staff before public access.** Follow the existing first-owner warning
   in [README](../README.md). Do not run the local-only sample seed against production.
7. **Measure the exact browsing journey.** Home -> collection -> product -> search,
   on mobile, cold and warm browser caches. Export request counts and transferred
   bytes; include prefetch/RSC, lazy-loaded images and PIN checks.
8. **Run bounded staging load tests.** Separate grouped traffic, sparse visits and
   bursts; measure billed allocation time/visit, peak memory, DB active CU-hours,
   query transfer, pool connections, object operations and email delivery. Do not
   load-test production or consume uncontrolled paid resources.
9. **Recalculate each table using metered values.** Subtract admin/monitor/bot/build
   usage. Configure alerts at 50%, 75% and 90% of each relevant allowance and track
   database storage growth separately.
10. **Prove recovery and release safety.** Restore a PostgreSQL backup and media
    into a separate environment, test rollback with backward-compatible migrations,
    and check `/health` and `/ready` before exposing a release.
11. **Upgrade before reliability suffers.** Budget paid DB recovery/compute and
    reliable transactional email before orders go live. Add warm instances when
    cold-start latency matters, and raise app limits only after DB capacity is tested.

**Acceptance gate:** a deployment is not ready merely because it builds or falls
within request grants. Require a working admin/storefront, durable media, verified
SMTP, migration readiness, tested recovery, measured performance and a reviewed
whole-stack cost estimate.

## 8. Official sources

Sources reviewed in this session; recheck before account creation. No cloud resource
or live benchmark was created for this document.

### AWS

- [Free Tier and new-account plans](https://aws.amazon.com/free/)
- [Lambda pricing and Event Functions grant](https://aws.amazon.com/lambda/pricing/)
- [SES plans, SMTP and pricing](https://aws.amazon.com/ses/pricing/)

### Google Cloud

- [Cloud Run pricing, regional grants and networking](https://cloud.google.com/run/pricing)
- [Free cloud features, credits and supporting service allowances](https://cloud.google.com/free/docs/free-cloud-features)
- [Cloud Run autoscaling](https://docs.cloud.google.com/run/docs/about-instance-autoscaling)
- [Email options and port restrictions](https://docs.cloud.google.com/compute/docs/tutorials/sending-mail)

### Azure

- [Container Apps Consumption pricing](https://azure.microsoft.com/en-us/pricing/details/container-apps/)
- [Azure account offers](https://azure.microsoft.com/en-us/free/)
- [Free services and India/China eligibility footnote](https://azure.microsoft.com/en-us/pricing/free-services/)
- [PostgreSQL Flexible Server pricing](https://azure.microsoft.com/en-us/pricing/details/postgresql/flexible-server/)
- [Communication Services pricing](https://azure.microsoft.com/en-us/pricing/details/communication-services/)
- [Communication Services SMTP authentication](https://learn.microsoft.com/en-us/azure/communication-services/quickstarts/email/send-email-smtp/smtp-authentication)
- [ACS retirement guide, including Email retirement](https://learn.microsoft.com/en-us/azure/communication-services/acs-retirement-and-breaking-changes-guide)
- [Bandwidth pricing](https://azure.microsoft.com/en-us/pricing/details/bandwidth/)

### Oracle Cloud

- [Free Tier account terms](https://www.oracle.com/cloud/free/)
- [Always Free compute, storage, reclamation, email and transfer](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

### Mixed-provider alternatives

- [Neon pricing](https://neon.com/pricing)
- [Neon scale-to-zero and inactivity window](https://neon.com/docs/introduction/scale-to-zero)
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Brevo Free limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan)
- [Render Free limitations](https://render.com/docs/free)
- [Vercel Hobby allowance](https://vercel.com/docs/plans/hobby)
- [Vercel commercial-use restriction](https://vercel.com/legal/terms)
