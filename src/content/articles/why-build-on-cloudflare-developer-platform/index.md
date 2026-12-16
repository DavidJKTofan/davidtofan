---
title: "Why Building on Cloudflare's Developer Platform Makes Sense"
date: 2026-12-06
description: "Why teams that ship fast should build on Cloudflare Workers: no servers to run, usage-based pricing vs. Lambda and Cloud Run – and when it's not a fit."
tags: ["developers", "cloudflare"]
type: "article"
draft: true
---

Most teams do not lose time writing features. They lose it on everything around them: picking regions, sizing VMs, running a reverse proxy and a load balancer, writing autoscaling policies, locking down origin firewalls, patching servers – and paying for all of it at 3 AM when nobody is using it.

[Cloudflare's Developer Platform](https://workers.cloudflare.com/) removes most of that list. You deploy code, and it runs in [330+ cities](https://www.cloudflare.com/network/). There is one region, and it is [Earth](https://developers.cloudflare.com/reference-architecture/diagrams/serverless/serverless-global-apis/).

This post is for startups and product teams that want to move fast – whether you are building a **new application** or a **new feature on top of one you already self-host** – and it is honest about where the platform does *not* fit.

> **Must read:** [Architecting on Cloudflare](https://architectingoncloudflare.com/) by Jamie Lord, an independent book on decisions, trade-offs and patterns for the Developer Platform. More [below](#a-shoutout-architecting-on-cloudflare).

---

## What You Stop Managing

| **TRADITIONAL STACK** | **ON THE DEVELOPER PLATFORM** |
| --- | --- |
| VMs or containers, OS and runtime patching | Deploy code. Cloudflare runs the runtime and ships V8 security fixes [within a day](https://developers.cloudflare.com/workers/reference/security-model/#v8-bugs-and-the-patch-gap). |
| Reverse proxy and TLS certificates | [Built in](https://developers.cloudflare.com/fundamentals/concepts/how-cloudflare-works/). A [Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) creates the DNS record and certificate for you. |
| Load balancers, autoscaling, capacity plans | None. Workers [scale automatically](https://developers.cloudflare.com/workers/platform/limits/#daily-requests), with no general requests-per-second limit. |
| Multi-region deployment and failover | Every Worker runs everywhere. [Placement](https://developers.cloudflare.com/workers/configuration/placement/) moves it next to a distant backend when that is faster. |
| NAT gateways, origin firewalls and security groups | Workers have outbound Internet access, and a new app has no origin to expose. Existing private services stay private behind [Workers VPC](https://developers.cloudflare.com/workers-vpc/) and an outbound-only [Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/). |
| A separate DDoS, WAF and bot vendor | Same network. DDoS mitigation is automatic; bot, WAF and rate limiting rules are a simple configuration – see [below](#automatic-vs-what-you-turn-on). |
| Credentials in `.env` files and vaults | [Bindings](#bindings-capabilities-instead-of-credentials) instead of keys; secrets via `cf workers secrets update` (`wrangler secret put` in Wrangler) or [Secrets Store](https://developers.cloudflare.com/secrets-store/). |
| Cron boxes, job runners, brokers, log shippers | [Event Subscriptions](https://developers.cloudflare.com/workers/ci-cd/builds/event-subscriptions/), [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [Queues](https://developers.cloudflare.com/queues/), [Workflows](https://developers.cloudflare.com/workflows/), [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) and [Logpush](https://developers.cloudflare.com/logs/logpush/). |
| Blue/green deployment tooling | [Gradual deployments](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/) and [rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) to any of the last 100 versions. |

That reverse proxy is not a theoretical burden. When [nginx2root](https://blog.cloudflare.com/nginx2root/) – five memory-corruption bugs in nginx that can let an unauthenticated attacker run code – was disclosed on 18 November 2026, every team running nginx had to patch immediately. Origins reachable through Cloudflare's proxy were shielded from the HTTP/2 and HTTP/3 variants while their owners patched, and an application built on Workers had no nginx of its own to patch at all.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 466" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Comparison of request paths. Traditional single-region stack: users, a load balancer with a separate security vendor, a reverse proxy, app servers, a database and a NAT gateway, all operated by you. Developer Platform: users reach Cloudflare's network, where edge security, your Worker and its storage bindings are operated by Cloudflare, with an optional existing origin reached through an outbound-only Tunnel.">
<title>What you operate: a traditional stack compared with the Developer Platform</title>
<style>.dp-t{fill:currentColor;font-size:14px;font-weight:600}.dp-s{fill:currentColor;font-size:12px;opacity:.7}.dp-k{fill:currentColor;font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.55}.dp-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.dp-e{fill:currentColor;font-size:11.5px;opacity:.75}.dp-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.dp-cf{fill:#f6821f;fill-opacity:.08;stroke:#f6821f;stroke-width:1.5}.dp-grp{fill:none;stroke:currentColor;stroke-opacity:.35;stroke-width:1;stroke-dasharray:4 4}.dp-cfgrp{fill:#f6821f;fill-opacity:.03;stroke:#f6821f;stroke-opacity:.65;stroke-width:1.2;stroke-dasharray:6 4}.dp-ln{fill:none;stroke:currentColor;stroke-opacity:.6;stroke-width:1.3}.dp-lc{fill:none;stroke:#f6821f;stroke-width:1.6}.dp-x{fill:none;stroke:currentColor;stroke-opacity:.45;stroke-width:1.2;stroke-dasharray:4 3}</style>
<defs><marker id="dp1a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.6"/></marker><marker id="dp1c" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="#f6821f"/></marker></defs>
<rect x="8" y="30" width="362" height="406" rx="10" class="dp-grp"/>
<text x="24" y="52" class="dp-k">TRADITIONAL STACK · ONE REGION</text>
<rect x="30" y="66" width="318" height="46" rx="6" class="dp-box"/>
<text x="189" y="85" text-anchor="middle" class="dp-t">Users</text>
<text x="189" y="102" text-anchor="middle" class="dp-s">worldwide, routed to one region</text>
<rect x="30" y="138" width="318" height="46" rx="6" class="dp-box"/>
<text x="189" y="157" text-anchor="middle" class="dp-t">Load balancer + security vendor</text>
<text x="189" y="174" text-anchor="middle" class="dp-s">health checks, plus WAF and DDoS contracts</text>
<rect x="30" y="210" width="318" height="46" rx="6" class="dp-box"/>
<text x="189" y="229" text-anchor="middle" class="dp-t">Reverse proxy</text>
<text x="189" y="246" text-anchor="middle" class="dp-s">nginx config, TLS certificates to renew</text>
<rect x="30" y="282" width="318" height="46" rx="6" class="dp-box"/>
<text x="189" y="301" text-anchor="middle" class="dp-t">App servers</text>
<text x="189" y="318" text-anchor="middle" class="dp-s">VMs or containers, autoscaling, OS patching</text>
<rect x="30" y="354" width="152" height="46" rx="6" class="dp-box"/>
<text x="106" y="373" text-anchor="middle" class="dp-t">Database</text>
<text x="106" y="390" text-anchor="middle" class="dp-s">sized for peak</text>
<rect x="196" y="354" width="152" height="46" rx="6" class="dp-box"/>
<text x="272" y="373" text-anchor="middle" class="dp-t">NAT gateway</text>
<text x="272" y="390" text-anchor="middle" class="dp-s">for outbound calls</text>
<path d="M189,112 V136" class="dp-ln" marker-end="url(#dp1a)"/>
<path d="M189,184 V208" class="dp-ln" marker-end="url(#dp1a)"/>
<path d="M189,256 V280" class="dp-ln" marker-end="url(#dp1a)"/>
<path d="M160,328 L118,352" class="dp-ln" marker-end="url(#dp1a)"/>
<path d="M218,328 L260,352" class="dp-ln" marker-end="url(#dp1a)"/>
<text x="189" y="424" text-anchor="middle" class="dp-e">every box is yours to size, patch and pay for</text>
<rect x="390" y="30" width="362" height="406" rx="10" class="dp-grp"/>
<text x="406" y="52" class="dp-k">DEVELOPER PLATFORM · 330+ CITIES</text>
<rect x="412" y="66" width="318" height="46" rx="6" class="dp-box"/>
<text x="571" y="85" text-anchor="middle" class="dp-t">Users</text>
<text x="571" y="102" text-anchor="middle" class="dp-s">served from the nearest location</text>
<rect x="400" y="130" width="342" height="228" rx="8" class="dp-cfgrp"/>
<text x="730" y="150" text-anchor="end" class="dp-kc">CLOUDFLARE RUNS THIS</text>
<rect x="412" y="160" width="318" height="46" rx="6" class="dp-cf"/>
<text x="571" y="179" text-anchor="middle" class="dp-t">Edge security</text>
<text x="571" y="196" text-anchor="middle" class="dp-s">DDoS and TLS automatic, WAF rules configured</text>
<rect x="412" y="228" width="318" height="46" rx="6" class="dp-cf"/>
<text x="571" y="247" text-anchor="middle" class="dp-t">Your Worker</text>
<text x="571" y="264" text-anchor="middle" class="dp-s">runs in every location, scales on its own</text>
<rect x="412" y="298" width="318" height="46" rx="6" class="dp-cf"/>
<text x="571" y="317" text-anchor="middle" class="dp-t">Bindings</text>
<text x="571" y="334" text-anchor="middle" class="dp-s">D1 · R2 · KV · Durable Objects · Queues · AI</text>
<path d="M571,112 V158" class="dp-lc" marker-end="url(#dp1c)"/>
<path d="M571,206 V226" class="dp-lc" marker-end="url(#dp1c)"/>
<path d="M571,274 V296" class="dp-lc" marker-end="url(#dp1c)"/>
<text x="579" y="290" class="dp-e">no keys in code</text>
<path d="M571,358 V374" class="dp-x" marker-end="url(#dp1a)"/>
<rect x="412" y="376" width="318" height="46" rx="6" class="dp-box" stroke-dasharray="4 3"/>
<text x="571" y="395" text-anchor="middle" class="dp-t">Existing origin (optional)</text>
<text x="571" y="412" text-anchor="middle" class="dp-s">reached through an outbound-only Tunnel</text>
<rect x="246" y="447" width="14" height="10" rx="2" class="dp-cf"/>
<text x="266" y="456" class="dp-e">operated by Cloudflare</text>
<rect x="420" y="447" width="14" height="10" rx="2" class="dp-box"/>
<text x="440" y="456" class="dp-e">operated by you</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">Left: everything you size, patch and pay for in a single-region stack. Right: the same request on the Developer Platform – the orange layers are run by Cloudflare, and your code reaches storage through bindings instead of credentials.</figcaption>
</figure>

### Automatic vs. What You Turn On

The book's [strategic assessment chapter](https://architectingoncloudflare.com/chapter-02) makes a point worth taking on board early: knowing what you get automatically, and what you have to enable explicitly, shapes both your evaluation and your architecture.

| **CAPABILITY** | **AUTOMATIC?** |
| --- | --- |
| DDoS mitigation, TLS termination and renewal, Anycast routing, global deployment, no bandwidth charges | **Yes** – a consequence of serving traffic through Cloudflare's network. |
| WAF | **Partly** – Free plans get the [Free Managed Ruleset](https://developers.cloudflare.com/waf/managed-rules/) by default. The full Managed Ruleset, custom rules and rate limiting rules are yours to deploy. |
| Bot protection | **No** – Bot Fight Mode or Bot Management needs to be turned on and tuned for your clients. |
| Identity-aware access | **No** – add [Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) for internal tools, admin routes and preview URLs. |
| Logs and traces | **No** – enable [observability](https://developers.cloudflare.com/workers/observability/) in your Worker configuration. |
| Spend guardrails | **No** – set CPU limits, rate limits, [spending limits and budget alerts](#keep-spend-visible-and-capped). |

---

## Pay for Work, Not for Idle Capacity

A classic origin has a floor: VMs, load balancers, NAT gateways and spare capacity sized for your peak, billed by the hour whether anyone visits or not – plus egress. The bill tracks what you **provisioned**. On Workers, it tracks what you **used**. From the [pricing page](https://developers.cloudflare.com/workers/platform/pricing/) (as of December 3rd, 2026):

| | **WORKERS FREE** | **WORKERS PAID** |
| --- | --- | --- |
| **Base** | $0 | $5 per month, per account |
| **Requests** | 100,000 per day | 10 million per month included, then $0.30 per million |
| **CPU time** | 10 ms per invocation | 30 million CPU-ms per month included, then $0.02 per million |
| **Duration** (waiting on I/O) | Not billed | Not billed |
| **Static asset requests** | Free, unlimited | Free, unlimited |
| **Egress** | Not billed | Not billed |

Cloudflare's own examples: **15 million requests** a month at 7 ms CPU each cost **$8.00** in total; **100 million** cost **$45.40**. If 80% of those 15 million are static assets, you pay only the **$5.00** base. This website is served entirely from [Static Assets](https://developers.cloudflare.com/workers/static-assets/) and never invokes a Worker.

- **CPU, not wall-clock.** A Worker waiting on a database or an LLM API is not billed for the wait. As a practical example: _microagi_ moved [more than a petabyte](https://www.microagi.ai/articles/delivery-platform) through streaming Workers for about $500 for exactly this reason: a Worker that streams bytes spends almost all of its time waiting on the network.
- **Durable Objects hibernate.** They are [billed for duration](https://developers.cloudflare.com/durable-objects/platform/pricing/) only while active. With the [WebSocket Hibernation API](https://developers.cloudflare.com/durable-objects/best-practices/websockets/), idle connections stay open at no duration cost.
- **No egress or request tax on architecture.** R2, D1, KV and Queues do not charge for data transfer, and calls over a [Service Binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) add no request fees.

All rates are on one page: [cloudflare.com/rates](https://www.cloudflare.com/rates/).

### How It Differs from Hyperscaler Serverless

AWS Lambda and Google Cloud Run are also pay-per-use, so the difference is not *whether* you pay for usage but *which* usage you pay for. Pay-as-you-go list prices, as published on [AWS](https://aws.amazon.com/lambda/pricing/) (US East, N. Virginia, `us-east-1`) and [Google Cloud](https://cloud.google.com/run/pricing) (South Carolina, `us-east1`):

| | **AWS LAMBDA** | **GOOGLE CLOUD RUN** (request-based billing) | **CLOUDFLARE WORKERS** |
| --- | --- | --- | --- |
| **Compute is billed on** | Memory × duration (GB-seconds), wall-clock, rounded up to 1 ms, including initialization code | Instance time (vCPU-seconds + GiB-seconds) while handling requests, rounded up to 100 ms; concurrent requests share an instance | CPU time used only; waiting is free |
| **Compute price** | $0.0000166667 per GB-s (x86), $0.0000133334 (Arm) | $0.000024 per vCPU-s + $0.0000025 per GiB-s | $0.02 per million CPU-ms |
| **Requests** | $0.20 per million | $0.40 per million | $0.30 per million |
| **Monthly free allowance** | 1M requests, 400,000 GB-s | 2M requests, 180,000 vCPU-s, 360,000 GiB-s | 10M requests, 30M CPU-ms (Paid plan) |
| **Public HTTPS front door** | Separate: [API Gateway](https://aws.amazon.com/api-gateway/pricing/) HTTP API at $1.00 per million requests is a common choice | Built-in `run.app` URL; custom domains and multi-region usually add a load balancer | Built in `workers.dev`; custom domain |
| **Internet egress** | [$0.09 per GB](https://aws.amazon.com/ec2/pricing/on-demand/) after 100 GB free per month | [$0.12 per GiB](https://cloud.google.com/vpc/network-pricing) (Premium Tier, to North America) after 1 GiB | Not billed |
| **Deployment scope** | One region per deployment | One region per service | Every location |

Two structural differences explain most of the gap. Hyperscalers bill **wall-clock time** – your function is billed while it waits on a database or an API – and they bill the **front door and egress** as separate line items. And as the book's [Workers chapter](https://architectingoncloudflare.com/chapter-03) points out, multi-region is extra design work on Lambda, while on Workers global is simply the default.

### A Practical Example: a Global JSON API

A startup's API serves **30 million requests a month**. Each request validates a token, runs two database queries and calls one third-party API: about **300 ms** of wall-clock time, of which about **10 ms** is CPU. Responses average **20 KB**, so about **600 GB** leaves for the Internet each month. Lambda uses 512 MB (x86) behind an API Gateway HTTP API; Cloud Run uses its default 1 vCPU and 512 MiB with request-based billing.

| **MONTHLY, LIST PRICE** | **AWS LAMBDA + API GATEWAY** | **GOOGLE CLOUD RUN** | **CLOUDFLARE WORKERS** |
| --- | --- | --- | --- |
| Requests | $5.80 | $11.20 | $6.00 |
| Compute | $68.33 | $61 – $222 | $5.40 |
| HTTPS front door | $30.00 | Included | Included |
| Internet egress | $45.00 | $66.94 | $0.00 |
| Platform subscription | – | – | $5.00 |
| **Total** | **≈ $149** | **≈ $139 – $300** | **≈ $16** |
| **Served from** | 1 region | 1 region | 330+ cities |

<details>
<summary>How the numbers are calculated</summary>

- **Workers**: $5 base + (30M − 10M) × $0.30/M = $6.00 + (300M CPU-ms − 30M) × $0.02/M = $5.40.
- **Lambda**: (30M − 1M) × $0.20/M = $5.80 requests; 30M × 0.3 s × 0.5 GB = 4.5M GB-s, minus 400,000 free = 4.1M × $0.0000166667 = $68.33 (Arm: $54.67); API Gateway 30M × $1.00/M = $30.00; egress (600 − 100 free) GB × $0.09 = $45.00.
- **Cloud Run**: (30M − 2M) × $0.40/M = $11.20 requests; 600 GB is about 559 GiB, so egress is (559 − 1 free) GiB × $0.12 = $66.94. Compute depends on how many requests share an instance. With no overlap, that's 9M vCPU-s and 4.5M GiB-s; after the free tier, ($0.000024 × 8.82M) + ($0.0000025 × 4.14M) = $211.68 + $10.35 ≈ $222. This traffic averages about 3.4 requests in flight. Packed onto one instance that is busy for all 730 hours of the month, it is 2.63M vCPU-s and 1.31M GiB-s, which comes to $58.75 + $2.39 ≈ $61. `us-east1` is a Tier 1 region, so its prices match `us-central1`, which Cloud Run bases its free tier on.
- Not included on any platform: the database, logs and monitoring, taxes, new-account credits, and commitment discounts (Savings Plans, committed use discounts).

</details>

What moves the result:

- **Waiting time.** If an LLM call stretched each request to 3 seconds, Lambda's compute line alone would grow to about **$743**, while the Workers line would not change. Cloud Run's concurrency softens this, because waiting requests can share an instance.
- **Global users.** All hyperscaler figures above are for **one region**. Serving users worldwide at low latency means deploying to more regions, replicating data and adding global routing – more line items and more operational work. On Workers, it is the default.
- **VPCs.** Lambda functions inside a VPC that call the Internet need a [NAT gateway](https://aws.amazon.com/vpc/pricing/): $0.045 per hour per Availability Zone (about $33 per month each) plus $0.045 per GB processed, before the first request.
- **Where hyperscalers win.** Compute-heavy, steady workloads, large memory footprints, and existing commitments or credits can tip the balance the other way.

For a whole small-SaaS bill rather than one API – DNS, CDN and downloads, a workflow engine, secrets, admin VPN access and a NAT gateway, priced line by line against AWS – see the [side-by-side bill](https://shaynemeyer.github.io/books/cloudflare-for-aws-people/#a-whole-bill-side-by-side) in *Cloudflare for AWS People*, a cost-first guide for teams that already build on AWS.

> **Illustrative only.** Public pay-as-you-go list prices published on aws.amazon.com and cloud.google.com, last checked in December 2026, for a single region, before taxes, credits, commitments or negotiated discounts. Prices vary by region and change over time. Model your own workload with the [AWS Pricing Calculator](https://calculator.aws/#/), the [Google Cloud Pricing Calculator](https://cloud.google.com/products/calculator), and Cloudflare's [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).

### Keep Spend Visible and Capped

Usage-based billing only feels safe if you can see it. For Pay-as-you-go (self-serve) accounts, Cloudflare provides:

| **TOOL** | **WHAT IT DOES** |
| --- | --- |
| [Spending limits](https://developers.cloudflare.com/billing/manage/spend-management/) (Spend Management) | Pauses Workers or Durable Objects when the billing period's spend reaches a limit you set, with email alerts at thresholds before that. Static assets keep serving. |
| [Billable usage dashboard](https://developers.cloudflare.com/billing/manage/billable-usage/) | Daily, per-product usage costs from the same data that generates your invoice. |
| [Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/) | Emails you when account-wide usage spend crosses a dollar amount you set. |
| [Usage-based billing notifications](https://developers.cloudflare.com/billing/understand/usage-based-billing/#usage-based-billing-notifications) | Per-product thresholds on a metric such as requests or bytes (Professional plan or higher). |
| [Billable Usage API](https://blog.cloudflare.com/billable-usage-api/) | One endpoint returning cost and usage per product, in FOCUS-style columns, for FinOps tools such as Vantage – or for your own agent. |
| [Threshold billing](https://developers.cloudflare.com/billing/threshold-billing/) | Not an alert, but worth knowing: once combined usage charges reach a Cloudflare-set threshold, a mid-cycle invoice is charged, once per account, and never double-billed. |

```bash
# Billable usage for the current billing period (needs Billing Read)
cf billing usage get-v1

# The same through the REST API
curl "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/billable-usage" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"
```

Spending limits work from the dashboard, the API or `cf`:

```bash
# Block Workers usage once this billing period's Workers spend reaches $100
cf billing spend-policies create --name "Workers cap" --product-id workers \
  --action usage_block --threshold-cents 10000 --enabled
```

These are self-serve (pay-as-you-go) features today; [Spend Management](https://blog.cloudflare.com/spend-management/) covers Workers and Durable Objects first, with more products to follow. For the Billable Usage API, Cloudflare says an equivalent for Enterprise contracts is in the works. Enterprise accounts and startup program participants are normally not subject to threshold billing.

> **Alerts inform; limits stop.** Budget alerts never pause anything; a spending limit does. Once it triggers, new paid invocations – including Cron Triggers and Queue consumers – are rejected until you raise the limit or the next billing period starts. That turns a runaway bill into an outage: the right trade for a side project, and one to weigh carefully for anything that earns money, as *Cloudflare for AWS People* [points out](https://shaynemeyer.github.io/books/cloudflare-for-aws-people/#spending-limits-on-workers-paid). Enforcement runs on usage data that is up to about 10 minutes old, so keep a [CPU time limit](https://developers.cloudflare.com/workers/platform/limits/#cpu-time) per Worker (`limits.cpuMs` in `cloudflare.config.ts`) and the [Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) as the first line against runaway code and denial-of-wallet attacks. For AI calls, [AI Gateway policies](https://developers.cloudflare.com/ai-gateway/features/policies/) cap spend per user, team or model. Also remember that Workers run [before the zone cache](https://developers.cloudflare.com/workers/reference/how-the-cache-works/), so a request that invokes a Worker is billed even when the Worker's own `fetch()` is answered from cache. [Workers Cache](#close-to-your-users-and-to-your-database), which sits in front of the Worker, bills every request at the request rate but skips CPU time on hits. The [cost-modelling chapter](https://architectingoncloudflare.com/chapter-20) of *Architecting on Cloudflare* goes deeper.

On the Workers Free plan there is no bill to cap. After [100,000 requests in a day](https://developers.cloudflare.com/workers/platform/limits/#daily-requests), a Worker returns Error 1027 until midnight UTC, or is skipped on routes set to fail open. KV, D1 and other products with daily free limits start returning errors too. That is fine for a prototype but not for a launched product: *Cloudflare for AWS People* [lists how each free tier fails](https://shaynemeyer.github.io/books/cloudflare-for-aws-people/#how-free-tiers-fail) and recommends Workers Paid before launch.

---

## Fast, Global, and Secure by Default

### Isolates Instead of VMs

Workers do not boot a container per function. [Each Worker runs in a V8 isolate](https://developers.cloudflare.com/workers/reference/how-workers-works/) inside an already-running runtime – about a hundred times faster to start than a Node process in a container, with an order of magnitude less memory. That removes VM cold starts and makes running *every* Worker in *every* location economical. The average Worker uses about [2.2 ms of CPU](https://developers.cloudflare.com/workers/platform/limits/#cpu-time) per request.

Write them in [JavaScript, TypeScript, Python or Rust](https://developers.cloudflare.com/workers/languages/) (or anything that compiles to WebAssembly), against web-standard [runtime APIs](https://developers.cloudflare.com/workers/runtime-apis/) plus a [subset of Node.js](https://developers.cloudflare.com/workers/runtime-apis/nodejs/), over [HTTP, WebSockets, TCP and email](https://developers.cloudflare.com/workers/reference/protocols/) – with inbound TCP in public beta.

Fan-out got easier, too. Cloudflare [relaxed the simultaneous connection limit](https://developers.cloudflare.com/changelog/post/2026-04-09-relaxed-connection-limiting/): the six-connection cap per invocation now applies only while a connection waits for its response headers, so a Worker can stream many responses at once. The runtime also no longer cancels connections that look idle during brief internal pauses – such as gzip decompression – which removes spurious `Response closed due to connection limit` errors and improves throughput. It is the behavior _microagi_'s [petabyte-scale transfers](https://www.microagi.ai/articles/delivery-platform) rely on.

### A Security Model You Did Not Have to Build

The [security model](https://developers.cloudflare.com/workers/reference/security-model/) was designed for multi-tenancy from day one:

- **Memory isolation per isolate**, and **cordons by trust level** – a Free-plan Worker never shares a process with an Enterprise customer's.
- **A second sandbox around each process**: Linux namespaces and `seccomp` block all filesystem and network access. Outbound traffic leaves only through a proxy that checks the destination.
- **No TLS keys in the runtime.** An inbound proxy terminates TLS before your code runs.
- **Spectre mitigations by design**: code cannot time itself (`Date.now()` is frozen during execution) and has no threads to build timers from.

That separates you from other Cloudflare customers. It does not isolate *your* tenants from each other, and it does not secure your own application – see [shared responsibility](#shared-responsibility-what-the-platform-will-not-do-for-you).

### Bindings: Capabilities Instead of Credentials

A [binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/) is, in Cloudflare's words, _"a permission and an API in one piece"_. Declare it in config, and the resource appears on `env` – no access keys or connection strings in the code to leak. If you come from AWS, *Cloudflare for AWS People* [compares this](https://shaynemeyer.github.io/books/cloudflare-for-aws-people/#bindings-replace-iam) with the execution role, policies and SDK clients a Lambda needs to read S3 and write to DynamoDB.

```ts
// cloudflare.config.ts
import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "uploads-api",
    entrypoint,
    compatibilityDate: "2026-12-01",
    env: {
      UPLOADS: bindings.r2({ name: "user-uploads" }),
      DB: bindings.d1({ name: "app" }),
      EMAIL: bindings.sendEmail(),
    },
  },
});
```

```ts
export default {
  async fetch(request, env): Promise<Response> {
    const key = new URL(request.url).pathname.slice(1);
    // R2 and D1, with no credentials anywhere in the code
    await env.UPLOADS.put(key, request.body);
    await env.DB.prepare("INSERT INTO uploads (key) VALUES (?)").bind(key).run();
    return new Response("Stored", { status: 201 });
  },
} satisfies ExportedHandler<Env>;
```

`cf dev` and `cf build` generate `Env` from the config into `.cloudflare/types/` (or run `cf workers types`), so your editor and your coding agent know exactly which resources exist. `cf deploy` can also create missing resources for bindings that leave out resource identifiers. In a Wrangler project, the same bindings live in `wrangler.jsonc` and `wrangler types` generates `Env`. Run `cf migrate` to convert it before you use `cf dev` or `cf deploy`. The [storage options guide](https://developers.cloudflare.com/workers/platform/storage-options/) helps you choose between them.

| **YOU NEED** | **BINDING** |
| --- | --- |
| Files and uploads | [R2](https://developers.cloudflare.com/r2/) (S3-compatible, no egress fees) |
| Relational data | [D1](https://developers.cloudflare.com/d1/), or [Hyperdrive](https://developers.cloudflare.com/hyperdrive/) for your existing Postgres or MySQL |
| Config, flags, sessions | [KV](https://developers.cloudflare.com/kv/) |
| Real-time and per-entity state | [Durable Objects](https://developers.cloudflare.com/durable-objects/) |
| Background and multi-step jobs | [Queues](https://developers.cloudflare.com/queues/), [Workflows](https://developers.cloudflare.com/workflows/) |
| Event streams with replay | [K2](https://developers.cloudflare.com/k2/) |
| Git repos per project, user, session or agent task | [Artifacts](https://developers.cloudflare.com/artifacts/) |
| Images, email, a headless browser | [Images](https://developers.cloudflare.com/images/optimization/binding/), [Email Service](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/), [Browser Run](https://developers.cloudflare.com/browser-run/) |
| AI inference and search | [Workers AI](https://developers.cloudflare.com/workers-ai/) ([zero data retention](https://developers.cloudflare.com/workers-ai/platform/data-usage/) for inference), [AI Search](https://developers.cloudflare.com/ai-search/), [Vectorize](https://developers.cloudflare.com/vectorize/) |
| Rate limiting in code | [Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) |
| Untrusted or AI-generated code | [Dynamic Workers](https://developers.cloudflare.com/dynamic-workers/), [Durable Object Facets](https://developers.cloudflare.com/dynamic-workers/usage/durable-object-facets/), [Sandboxes](https://developers.cloudflare.com/sandbox/) |
| A full Linux environment | [Containers](https://developers.cloudflare.com/containers/) |

---

## Durable Objects: State Without a State Tier

Each Durable Object has a **globally unique ID**, runs **single-threaded**, and owns **strongly consistent, transactional SQLite storage** that only it can touch. Address it by name from anywhere, and every request reaches the same instance:

```ts
// Same tenant name → same object → same storage, wherever the request lands
const tenant = env.TENANTS.get(env.TENANTS.idFromName(tenantId));
return tenant.fetch(request);
```

That one property replaces whole layers of infrastructure:

- **Tenant isolation by design** – one object (or D1 database) per customer, so a forgotten `WHERE tenant_id = ?` cannot return another tenant's rows. Your code still decides which tenant a request is allowed to reach. See [Tenant-Aware Security for SaaS and Platform Providers](/articles/cloudflare-multitenancy-security/).
- **WebSockets without a socket fleet** – up to 32,768 hibernatable connections per object, with no sticky sessions or pub/sub cluster.
- **Per-entity consistency** – counters, inventory and booking slots without distributed locks.
- **Stateful AI agents** – the [Agents SDK](https://developers.cloudflare.com/agents/) is built on them.
- **Less to operate than it used to be** – calls now [retry automatically](https://developers.cloudflare.com/durable-objects/best-practices/automatic-retries/) on transient failures before they reach the object, and a deploy [lets an active object finish its work](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/) for up to five minutes before it switches code, keeping hibernated WebSockets connected.

If your *customers* run *their* code, [Workers for Platforms](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/how-workers-for-platforms-works/) adds dispatch namespaces with unlimited Workers, untrusted-mode isolation, per-customer limits and egress control – see the [programmable platforms](https://developers.cloudflare.com/reference-architecture/diagrams/serverless/programmable-platforms/) reference architecture.

---

## Close to Your Users, and to Your Database

A common objection to edge compute is that _"the edge is far from your database"_. It is half right: a Worker that runs next to the user and then makes five sequential queries to a database in one cloud region pays the long round trip five times. But the network that puts Cloudflare [within about 50 ms of roughly 95% of Internet users](https://blog.cloudflare.com/tricky-internet-measurement/#visualization-and-representation) also [sits](https://cdncloudmap.com/) close to every major cloud region – the point Cloudflare made when it [launched Smart Placement](https://blog.cloudflare.com/announcing-workers-smart-placement/). Being close to your users means being close to your backends too. You decide, per Worker, which one matters.

| **OPTION** | **USE IT WHEN** | **CONFIGURATION** (`worker` in `cloudflare.config.ts`) |
| --- | --- | --- |
| Default | The work needs only the request, a cache or globally replicated data: authentication, redirects, personalization, cached reads | None |
| [Smart Placement](https://developers.cloudflare.com/workers/configuration/placement/) | The Worker calls several back ends, or you do not know where they are | `placement: { mode: "smart" }` |
| Placement hint: cloud region | One back end in a known AWS, Google Cloud or Azure region | `placement: { region: "aws:us-east-1" }` |
| Placement hint: host (experimental) | One back end outside the big clouds | `placement: { host: "db.example.com:5432" }`, or `hostname` for an HTTP API |

Cloudflare's docs put the gain at 20–30 ms per query from a distant region down to 1–3 ms when placed nearby, and that saving compounds with every sequential query.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 270" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Request flow with placement and Workers Cache. A user reaches a front Worker near them, which calls the back end through a service binding. Workers Cache answers hits from the lower tier near the user or from the upper tier. Only a full miss reaches the back-end Worker, placed near the database, where each query takes 1 to 3 milliseconds. Without placement, each query crosses the full distance, 20 to 30 milliseconds per query from a distant region.">
<title>Placement and Workers Cache: close to the user and close to the database</title>
<style>.dp-t{fill:currentColor;font-size:14px;font-weight:600}.dp-s{fill:currentColor;font-size:12px;opacity:.7}.dp-k{fill:currentColor;font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.55}.dp-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.dp-e{fill:currentColor;font-size:11.5px;opacity:.75}.dp-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.dp-cf{fill:#f6821f;fill-opacity:.08;stroke:#f6821f;stroke-width:1.5}.dp-grp{fill:none;stroke:currentColor;stroke-opacity:.35;stroke-width:1;stroke-dasharray:4 4}.dp-cfgrp{fill:#f6821f;fill-opacity:.03;stroke:#f6821f;stroke-opacity:.65;stroke-width:1.2;stroke-dasharray:6 4}.dp-ln{fill:none;stroke:currentColor;stroke-opacity:.6;stroke-width:1.3}.dp-lc{fill:none;stroke:#f6821f;stroke-width:1.6}.dp-x{fill:none;stroke:currentColor;stroke-opacity:.45;stroke-width:1.2;stroke-dasharray:4 3}</style>
<defs><marker id="dp2a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.6"/></marker><marker id="dp2c" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="#f6821f"/></marker></defs>
<path d="M202,96 V40 H710 V176" class="dp-x" marker-end="url(#dp2a)"/>
<text x="440" y="32" text-anchor="middle" class="dp-e">without placement: 20–30 ms per query from a distant region</text>
<rect x="6" y="96" width="84" height="48" rx="6" class="dp-box"/>
<text x="48" y="116" text-anchor="middle" class="dp-t">User</text>
<text x="48" y="133" text-anchor="middle" class="dp-s">anywhere</text>
<rect x="104" y="60" width="190" height="196" rx="8" class="dp-cfgrp"/>
<text x="116" y="80" class="dp-kc">NEAR THE USER</text>
<rect x="116" y="96" width="172" height="48" rx="6" class="dp-cf"/>
<text x="202" y="116" text-anchor="middle" class="dp-t">① Front Worker</text>
<text x="202" y="133" text-anchor="middle" class="dp-s">auth, routing, assets</text>
<rect x="116" y="180" width="172" height="48" rx="6" class="dp-cf"/>
<text x="202" y="200" text-anchor="middle" class="dp-t">② Cache, lower tier</text>
<text x="202" y="217" text-anchor="middle" class="dp-s">a hit is answered here</text>
<path d="M90,120 H114" class="dp-ln" marker-end="url(#dp2a)"/>
<path d="M202,144 V178" class="dp-lc" marker-end="url(#dp2c)"/>
<text x="196" y="166" text-anchor="end" class="dp-e">via binding</text>
<path d="M116,212 H48 V146" class="dp-x" marker-end="url(#dp2a)"/>
<text x="82" y="206" text-anchor="middle" class="dp-e">hit</text>
<rect x="332" y="180" width="118" height="48" rx="6" class="dp-cf"/>
<text x="391" y="200" text-anchor="middle" class="dp-t">③ Upper tier</text>
<text x="391" y="217" text-anchor="middle" class="dp-s">one fill for all</text>
<path d="M288,204 H330" class="dp-lc" marker-end="url(#dp2c)"/>
<text x="313" y="198" text-anchor="middle" class="dp-e">miss</text>
<rect x="474" y="60" width="176" height="196" rx="8" class="dp-cfgrp"/>
<text x="486" y="80" class="dp-kc">NEAR YOUR DATABASE</text>
<text x="561" y="112" text-anchor="middle" class="dp-e">Smart Placement</text>
<text x="561" y="128" text-anchor="middle" class="dp-e">or a placement hint</text>
<rect x="484" y="180" width="154" height="48" rx="6" class="dp-cf"/>
<text x="561" y="200" text-anchor="middle" class="dp-t">④ Back-end Worker</text>
<text x="561" y="217" text-anchor="middle" class="dp-s">queries run close by</text>
<path d="M450,204 H482" class="dp-lc" marker-end="url(#dp2c)"/>
<rect x="664" y="180" width="92" height="48" rx="6" class="dp-box"/>
<text x="710" y="200" text-anchor="middle" class="dp-t">Database</text>
<text x="710" y="217" text-anchor="middle" class="dp-s">one region</text>
<path d="M638,198 H662" class="dp-ln" marker-end="url(#dp2a)"/>
<path d="M664,212 H640" class="dp-ln" marker-end="url(#dp2a)"/>
<text x="561" y="248" text-anchor="middle" class="dp-e">1–3 ms per query</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">① A front Worker near the user handles authentication and routing. ② and ③ Workers Cache answers repeat requests from the lower or upper tier without running the back end. ④ Only a full miss reaches the back-end Worker, placed next to the database so its sequential queries stay short.</figcaption>
</figure>

**Split the request in two.** Keep a front Worker without placement near the user for authentication, routing and cached responses, and give the database-heavy Worker a placement setting. Connect them with a service binding, as in the [placement docs](https://developers.cloudflare.com/workers/configuration/placement/#multiple-workers). Static assets are always served from the location nearest the user, with or without placement.

> **Check how you call the placed Worker.** Placement applies to `fetch` handlers, and the docs list RPC methods and named entrypoints as unaffected. Route the back-end call through `fetch()` on the binding, and confirm the effect in the Worker's [request-duration analytics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/#request-duration), where 1% of requests stay unplaced as a baseline. Smart Placement also needs steady traffic from several locations before it makes a decision.

**Put a cache in front.** [Workers Cache](https://developers.cloudflare.com/workers/cache/) adds a tiered cache in front of a Worker, configured by the `Cache-Control` headers it returns, on any plan. The cache is consulted *before* placement: a hit in the lower tier near the user, or in the upper tier, never runs the Worker. Only a full miss travels to the placed Worker near your database, and its response then fills both tiers. Concurrent misses for the same key collapse into one invocation per data center. Two things to know:

- **Today the upper tier and the placement target are chosen independently**, so a full miss can cross the wide area twice. Cloudflare says it is working on co-locating them.
- **Caching changes the bill.** With caching enabled, every request to that Worker is billed at the request rate – including static asset and service binding requests that are otherwise free – but cache hits use no CPU time. See the [caching pricing example](https://developers.cloudflare.com/workers/platform/pricing/#example-5-worker-with-caching).

**Or move the data instead.** For read-heavy data, bring the data to the users: KV caches values across the network ([KV Instant](https://blog.cloudflare.com/workers-kv-instant/) for flags and config), D1 [read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/) serves reads from replicas, and location hints place [Durable Objects](https://developers.cloudflare.com/durable-objects/reference/data-location/#provide-a-location-hint), [D1](https://developers.cloudflare.com/d1/configuration/data-location/#provide-a-location-hint) and [R2](https://developers.cloudflare.com/r2/reference/data-location/#location-hints) near where most access comes from.

**Containers follow their own placement rules.** A [Container](https://developers.cloudflare.com/containers/) instance starts at the nearest location that already has its image, and [requests keep going there](https://developers.cloudflare.com/containers/concepts/architecture/#requests-to-running-containers) while it runs; after a restart it may start somewhere else. Each instance is driven by a Durable Object, and the two are [not guaranteed to run in the same location](https://developers.cloudflare.com/containers/concepts/architecture/#starting-a-container). When location matters – for latency to a backend or for compliance – set [placement constraints](https://developers.cloudflare.com/containers/concepts/placement/): `regions` such as `WEUR` and `EEUR`, a `jurisdiction`, or both.

That is the real point: a system on Cloudflare is not a choice between _"edge"_ and _"cloud"_. Each component runs where it makes the most sense – near the user, near the data, or behind a cache – and, when regulation requires it, the platform can also [restrict where the data lives](#shared-responsibility-what-the-platform-will-not-do-for-you).

---

## Small Services, Faster Patches

Attackers use AI now, too. Cloudflare's [post on adaptive application security](https://blog.cloudflare.com/ai-era-framework/) describes an incident in which AI agents discovered previously unknown vulnerabilities, reused exposed credentials and moved between cloud environments, reaching admin-level access across multiple clusters in under 13 hours. Its conclusion: patching faster remains important, but patching alone cannot close the gap. And when Cloudflare [tested its own WAF with frontier models](https://blog.cloudflare.com/adaptive-ai-waf-testing/), what the models did best was iterate and mutate attack payloads faster than any human could. The tooling is spreading fast: in November 2026, Cloudflare reported [more than 50 families of AI penetration-testing frameworks](https://blog.cloudflare.com/adapting-to-ai-penetration-testing-orchestrators/) scanning its customers, and recommended a layered model of WAF and rate limits, bot defense, identity-gated access and schema validation.

> Learn how to [defend against Agentic AI Attacks with Cloudflare](/articles/defending-against-agentic-ai-attacks-cloudflare/).

An architecture of small Workers helps on both sides of that race – limiting what an attacker can reach, and shortening the time from finding a bug to shipping the fix:

- **Smaller units are easier to review.** A Worker that does one job is small enough for a person – or an AI reviewer – to reason about end to end, so a reported flaw is quicker to locate, fix and test.
- **Patch one service, not the monolith.** Each Worker has its own versions: ship the fix to the affected Worker with a [gradual deployment](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/), watch its error rate, and [roll back](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) in one command if needed. Nothing else is rebuilt or redeployed.
- **Least privilege by construction.** Each Worker gets only the bindings it needs, so a flaw in the search Worker cannot read the billing database: it has no binding to it. Internal services reached only through [service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) need no public URL at all.
- **Contain while you fix.** WAF managed rules can block an exploit at the edge before your patch ships. For ruby2shell, a flaw disclosed in November 2026 that lets attackers corrupt memory in default Rails and Sinatra apps without logging in, Cloudflare's WAF [blocks the attack for every customer](https://blog.cloudflare.com/ruby2shell-waf-protection/), including Free plans; for earlier React Server Components vulnerabilities, the rules were likewise [on by default](https://developers.cloudflare.com/changelog/post/2026-05-06-react-nextjs-vulnerabilities/).
- **The runtime is not your backlog.** Cloudflare usually ships V8 security fixes within a day; you patch your code, not the platform under it.
- **Close the loop with agents.** [Issues](https://developers.cloudflare.com/workers/observability/issues/) groups production errors and can hand them – with stack traces, logs and the Worker version – to a coding agent. In a small service, the fix it proposes touches one Worker.
- **Splitting costs nothing extra.** Calls over service bindings add no request fees and do not cross the public Internet.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 346" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Microservices on Workers. Requests from users and agents pass WAF rules, which can block an exploit while you fix it, then a router Worker that handles authentication and routing and holds no data bindings. The router calls four service Workers over service bindings: Accounts with a D1 users database, Billing with a D1 billing database and a secret, Search with a Vectorize index, and Uploads with an R2 bucket. Each is versioned on its own: the Search Worker is being patched from version 18 to 19 with a gradual rollout while the others stay unchanged.">
<title>Small services, own bindings, independent patches</title>
<style>.dp-t{fill:currentColor;font-size:14px;font-weight:600}.dp-s{fill:currentColor;font-size:12px;opacity:.7}.dp-k{fill:currentColor;font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.55}.dp-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.dp-e{fill:currentColor;font-size:11.5px;opacity:.75}.dp-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.dp-cf{fill:#f6821f;fill-opacity:.08;stroke:#f6821f;stroke-width:1.5}.dp-grp{fill:none;stroke:currentColor;stroke-opacity:.35;stroke-width:1;stroke-dasharray:4 4}.dp-cfgrp{fill:#f6821f;fill-opacity:.03;stroke:#f6821f;stroke-opacity:.65;stroke-width:1.2;stroke-dasharray:6 4}.dp-ln{fill:none;stroke:currentColor;stroke-opacity:.6;stroke-width:1.3}.dp-lc{fill:none;stroke:#f6821f;stroke-width:1.6}.dp-x{fill:none;stroke:currentColor;stroke-opacity:.45;stroke-width:1.2;stroke-dasharray:4 3}</style>
<defs><marker id="dp5a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.6"/></marker><marker id="dp5c" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="#f6821f"/></marker></defs>
<rect x="6" y="150" width="96" height="48" rx="6" class="dp-box"/>
<text x="54" y="170" text-anchor="middle" class="dp-t">Requests</text>
<text x="54" y="187" text-anchor="middle" class="dp-s">users, agents</text>
<rect x="116" y="24" width="638" height="312" rx="10" class="dp-cfgrp"/>
<text x="132" y="44" class="dp-kc">CLOUDFLARE NETWORK</text>
<rect x="130" y="150" width="134" height="48" rx="6" class="dp-cf"/>
<text x="197" y="170" text-anchor="middle" class="dp-t">WAF rules</text>
<text x="197" y="187" text-anchor="middle" class="dp-s">block while you fix</text>
<rect x="282" y="140" width="134" height="68" rx="6" class="dp-cf"/>
<text x="349" y="160" text-anchor="middle" class="dp-t">Router Worker</text>
<text x="349" y="177" text-anchor="middle" class="dp-s">auth, routing</text>
<text x="349" y="193" text-anchor="middle" class="dp-s">no data bindings</text>
<path d="M102,174 H128" class="dp-ln" marker-end="url(#dp5a)"/>
<path d="M264,174 H280" class="dp-lc" marker-end="url(#dp5c)"/>
<text x="538" y="44" text-anchor="middle" class="dp-k">SERVICE BINDINGS</text>
<rect x="458" y="50" width="160" height="48" rx="6" class="dp-cf"/>
<text x="538" y="70" text-anchor="middle" class="dp-t">Accounts Worker</text>
<text x="538" y="87" text-anchor="middle" class="dp-s">D1: users</text>
<rect x="458" y="118" width="160" height="48" rx="6" class="dp-cf"/>
<text x="538" y="138" text-anchor="middle" class="dp-t">Billing Worker</text>
<text x="538" y="155" text-anchor="middle" class="dp-s">D1: billing, secret</text>
<rect x="458" y="186" width="160" height="48" rx="6" class="dp-cf" stroke-width="2.4"/>
<text x="538" y="206" text-anchor="middle" class="dp-t">Search Worker</text>
<text x="538" y="223" text-anchor="middle" class="dp-s">Vectorize index</text>
<rect x="458" y="254" width="160" height="48" rx="6" class="dp-cf"/>
<text x="538" y="274" text-anchor="middle" class="dp-t">Uploads Worker</text>
<text x="538" y="291" text-anchor="middle" class="dp-s">R2 bucket</text>
<path d="M416,160 L456,74" class="dp-lc" marker-end="url(#dp5c)"/>
<path d="M416,168 L456,142" class="dp-lc" marker-end="url(#dp5c)"/>
<path d="M416,180 L456,210" class="dp-lc" marker-end="url(#dp5c)"/>
<path d="M416,188 L456,278" class="dp-lc" marker-end="url(#dp5c)"/>
<text x="691" y="44" text-anchor="middle" class="dp-k">OWN VERSION</text>
<rect x="636" y="50" width="110" height="48" rx="6" class="dp-box"/>
<text x="691" y="70" text-anchor="middle" class="dp-t">v12</text>
<text x="691" y="87" text-anchor="middle" class="dp-s">unchanged</text>
<rect x="636" y="118" width="110" height="48" rx="6" class="dp-box"/>
<text x="691" y="138" text-anchor="middle" class="dp-t">v31</text>
<text x="691" y="155" text-anchor="middle" class="dp-s">unchanged</text>
<rect x="636" y="186" width="110" height="48" rx="6" class="dp-cf" stroke-width="2.4"/>
<text x="691" y="206" text-anchor="middle" class="dp-t">v18 → v19</text>
<text x="691" y="223" text-anchor="middle" class="dp-s">gradual rollout</text>
<rect x="636" y="254" width="110" height="48" rx="6" class="dp-box"/>
<text x="691" y="274" text-anchor="middle" class="dp-t">v7</text>
<text x="691" y="291" text-anchor="middle" class="dp-s">unchanged</text>
<path d="M618,74 H634" class="dp-x"/>
<path d="M618,142 H634" class="dp-x"/>
<path d="M618,210 H634" class="dp-x"/>
<path d="M618,278 H634" class="dp-x"/>
<text x="435" y="324" text-anchor="middle" class="dp-e">each Worker holds only its own bindings and ships on its own version</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">A small router Worker with no data access sits behind the WAF; each service Worker holds only its own bindings and is versioned on its own. Patching the search Worker means one gradual rollout – nothing else is redeployed, and a WAF rule can block the exploit in the meantime.</figcaption>
</figure>

> **Do not split for its own sake.** Every boundary is another interface to version, test and debug. During a gradual deployment, two Workers can run different versions at once, so keep contracts backward-compatible or pin calls with [version overrides](https://developers.cloudflare.com/workers/versions-and-deployments/version-overrides/) – see [version skew between Workers](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/#version-skew-between-workers).

---

## Two Ways In

### Build the Whole App

Assets, server-side rendering, APIs, storage, queues and AI ship as one deploy. TanStack Start, React Router, Astro (this site) and Next.js via [Vinext](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) all run on Workers. The [full-stack application](https://developers.cloudflare.com/reference-architecture/diagrams/serverless/fullstack-application/) reference architecture shows how the pieces connect.

### Extend What You Already Run

A Worker on a [route](https://developers.cloudflare.com/workers/configuration/routing/routes/) of your proxied zone runs before the request reaches your origin, so you can add capabilities without migrating anything:

- **Offload Layer 7 logic** – Canva [moved redirects and security headers](https://www.cloudflare.com/case-studies/canva/) out of hundreds of backend microservices.
- **Personalize at the edge** – OneTrust [serves geo-specific consent banners](https://www.cloudflare.com/case-studies/onetrust/) from Workers at about 64 billion hits a week.
- **Experiment without client changes** – [A/B testing with Workers and KV](https://developers.cloudflare.com/reference-architecture/diagrams/serverless/a-b-testing-using-workers/).
- **Front your APIs** – a router Worker authenticates and fans out to services and databases ([serverless global APIs](https://developers.cloudflare.com/reference-architecture/diagrams/serverless/serverless-global-apis/)).
- **Migrate route by route** – Lovable put [a proxy Worker in front of two frameworks](https://lovable.dev/blog/how-we-migrated-lovable-dev-away-from-nextjs) and ramped each route group from 1% to 100% of users.
- **Fail open** – [`ctx.passThroughOnException()`](https://developers.cloudflare.com/workers/runtime-apis/context/#passthroughonexception) sends requests to the origin if your code throws.

### Hybrid, Multi-Cloud and Global Teams Benefit Most

The more fragmented your backends and the more spread out your users, the more a single programmable layer in front of everything pays off. The book calls this the [hybrid edge pattern](https://architectingoncloudflare.com/chapter-22/#the-hybrid-edge-pattern): Workers as a global routing layer that happens to run code. If your backends are on AWS, *Cloudflare for AWS People* [describes four hybrid patterns](https://shaynemeyer.github.io/books/cloudflare-for-aws-people/#hybrid-patterns): Cloudflare in front of an AWS origin, Workers calling AWS APIs such as Bedrock with SigV4-signed requests, R2 for data that leaves AWS, and Workers in front of RDS through Hyperdrive.

- **One front door for every backend.** Route by hostname or path to AWS, Google Cloud, Azure or on-premises, and apply the same authentication, rate limiting and logging to all of them – instead of one gateway per cloud.
- **Compute next to each backend.** Give each backend-facing Worker its own placement hint, such as `"region": "aws:us-east-1"` or `"region": "gcp:us-east4"`, and call it from the front Worker over a service binding, so each runs close to its own data – see [Close to Your Users, and to Your Database](#close-to-your-users-and-to-your-database).
- **Private connectivity without a VPN mesh.** Run a [Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) in each environment and reach private services through [Workers VPC](https://developers.cloudflare.com/workers-vpc/) bindings (now with [your own CA and mTLS](https://developers.cloudflare.com/changelog/post/2026-11-18-custom-ca-mtls/)), or existing databases through [Hyperdrive](https://developers.cloudflare.com/hyperdrive/) – no public IPs, no inbound firewall rules, no cross-cloud peering. For a whole private origin, [services for private origins](https://blog.cloudflare.com/private-origins-public-to-private/) (generally available since October 2026) let a proxied DNS record point at a private IP over your Cloudflare One connection, with the WAF, caching and Workers still in front.
- **Shared data without paying egress twice.** R2 charges no egress, so it can act as a neutral store that every cloud and every user reads from ([egress-free multi-cloud storage](https://developers.cloudflare.com/reference-architecture/diagrams/storage/egress-free-storage-multi-cloud/)). The savings are largest when data leaves for another cloud, a customer's servers or a GPU provider, and smaller for downloads already served through CloudFront; *Cloudflare for AWS People* [works through both cases](https://shaynemeyer.github.io/books/cloudflare-for-aws-people/#chapter-12-r2-and-the-egress-question).
- **Failover across providers.** [Load Balancing](https://developers.cloudflare.com/load-balancing/), a usage-based add-on, health-checks origin pools in different clouds and steers traffic between them.
- **A global audience, without a global footprint.** Users far from your one region gain the most: authentication, redirects, personalization and cached or static responses are answered near them, and only the work that needs the origin travels to it – ideally to a Worker already placed next to that origin.
- **Move data between clouds.** _microagi_ [streams petabyte-scale datasets](https://www.microagi.ai/articles/delivery-platform) from a neutral staging bucket into each customer's own cloud – AWS, Google Cloud, Azure or R2 – with Workers and Queues. Its queue messages carry presigned URLs, never credentials.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 386" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Hybrid and multi-cloud edge pattern. Users in the Americas, Europe and Asia-Pacific reach a front Worker on Cloudflare's network, which applies authentication, limits and logging. It hands requests to a Worker placed near AWS us-east-1, which reaches Postgres through Hyperdrive, to a Worker placed near Google Cloud us-east4, which reaches a private API through Tunnel, and to a Workers VPC binding that reaches an on-premises service through Tunnel. R2 holds shared data that any cloud or user can read without egress fees.">
<title>One front door for every backend: the hybrid edge pattern</title>
<style>.dp-t{fill:currentColor;font-size:14px;font-weight:600}.dp-s{fill:currentColor;font-size:12px;opacity:.7}.dp-k{fill:currentColor;font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.55}.dp-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.dp-e{fill:currentColor;font-size:11.5px;opacity:.75}.dp-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.dp-cf{fill:#f6821f;fill-opacity:.08;stroke:#f6821f;stroke-width:1.5}.dp-grp{fill:none;stroke:currentColor;stroke-opacity:.35;stroke-width:1;stroke-dasharray:4 4}.dp-cfgrp{fill:#f6821f;fill-opacity:.03;stroke:#f6821f;stroke-opacity:.65;stroke-width:1.2;stroke-dasharray:6 4}.dp-ln{fill:none;stroke:currentColor;stroke-opacity:.6;stroke-width:1.3}.dp-lc{fill:none;stroke:#f6821f;stroke-width:1.6}.dp-x{fill:none;stroke:currentColor;stroke-opacity:.45;stroke-width:1.2;stroke-dasharray:4 3}</style>
<defs><marker id="dp3a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.6"/></marker><marker id="dp3c" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="#f6821f"/></marker></defs>
<text x="58" y="52" text-anchor="middle" class="dp-k">USERS</text>
<rect x="6" y="70" width="104" height="46" rx="6" class="dp-box"/>
<text x="58" y="89" text-anchor="middle" class="dp-t">Americas</text>
<text x="58" y="106" text-anchor="middle" class="dp-s">users</text>
<rect x="6" y="158" width="104" height="46" rx="6" class="dp-box"/>
<text x="58" y="177" text-anchor="middle" class="dp-t">Europe</text>
<text x="58" y="194" text-anchor="middle" class="dp-s">users</text>
<rect x="6" y="246" width="104" height="46" rx="6" class="dp-box"/>
<text x="58" y="265" text-anchor="middle" class="dp-t">Asia-Pacific</text>
<text x="58" y="282" text-anchor="middle" class="dp-s">users</text>
<rect x="126" y="28" width="394" height="344" rx="10" class="dp-cfgrp"/>
<text x="142" y="48" class="dp-kc">CLOUDFLARE NETWORK</text>
<rect x="142" y="146" width="146" height="68" rx="6" class="dp-cf"/>
<text x="215" y="166" text-anchor="middle" class="dp-t">Front Worker</text>
<text x="215" y="183" text-anchor="middle" class="dp-s">one front door:</text>
<text x="215" y="199" text-anchor="middle" class="dp-s">auth, limits, logs</text>
<path d="M110,93 L140,166" class="dp-ln" marker-end="url(#dp3a)"/>
<path d="M110,181 H140" class="dp-ln" marker-end="url(#dp3a)"/>
<path d="M110,269 L140,196" class="dp-ln" marker-end="url(#dp3a)"/>
<rect x="330" y="66" width="176" height="48" rx="6" class="dp-cf"/>
<text x="418" y="86" text-anchor="middle" class="dp-t">Worker → AWS</text>
<text x="418" y="103" text-anchor="middle" class="dp-s">placement aws:us-east-1</text>
<rect x="330" y="156" width="176" height="48" rx="6" class="dp-cf"/>
<text x="418" y="176" text-anchor="middle" class="dp-t">Worker → Google Cloud</text>
<text x="418" y="193" text-anchor="middle" class="dp-s">placement gcp:us-east4</text>
<rect x="330" y="246" width="176" height="48" rx="6" class="dp-cf"/>
<text x="418" y="266" text-anchor="middle" class="dp-t">Workers VPC binding</text>
<text x="418" y="283" text-anchor="middle" class="dp-s">private services</text>
<path d="M288,166 L328,92" class="dp-lc" marker-end="url(#dp3c)"/>
<path d="M288,180 H328" class="dp-lc" marker-end="url(#dp3c)"/>
<path d="M288,194 L328,268" class="dp-lc" marker-end="url(#dp3c)"/>
<rect x="142" y="300" width="146" height="48" rx="6" class="dp-cf"/>
<text x="215" y="320" text-anchor="middle" class="dp-t">R2</text>
<text x="215" y="337" text-anchor="middle" class="dp-s">shared, no egress</text>
<path d="M215,214 V298" class="dp-lc" marker-end="url(#dp3c)"/>
<text x="651" y="52" text-anchor="middle" class="dp-k">WHERE YOUR SYSTEMS LIVE</text>
<rect x="548" y="66" width="206" height="48" rx="6" class="dp-box"/>
<text x="651" y="86" text-anchor="middle" class="dp-t">AWS · us-east-1</text>
<text x="651" y="103" text-anchor="middle" class="dp-s">Postgres via Hyperdrive</text>
<rect x="548" y="156" width="206" height="48" rx="6" class="dp-box"/>
<text x="651" y="176" text-anchor="middle" class="dp-t">Google Cloud · us-east4</text>
<text x="651" y="193" text-anchor="middle" class="dp-s">private API via Tunnel</text>
<rect x="548" y="246" width="206" height="48" rx="6" class="dp-box"/>
<text x="651" y="266" text-anchor="middle" class="dp-t">On-premises</text>
<text x="651" y="283" text-anchor="middle" class="dp-s">legacy service via Tunnel</text>
<path d="M506,90 H546" class="dp-ln" marker-end="url(#dp3a)"/>
<path d="M506,180 H546" class="dp-ln" marker-end="url(#dp3a)"/>
<path d="M506,270 H546" class="dp-ln" marker-end="url(#dp3a)"/>
<rect x="548" y="300" width="206" height="48" rx="6" class="dp-box" stroke-dasharray="4 3"/>
<text x="651" y="320" text-anchor="middle" class="dp-t">Any cloud, any user</text>
<text x="651" y="337" text-anchor="middle" class="dp-s">reads R2, no egress fees</text>
<path d="M288,324 H546" class="dp-x" marker-end="url(#dp3a)"/>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">One front door for every backend: the front Worker applies the same authentication, limits and logging, then hands off to Workers placed next to each cloud, or reaches private services through Workers VPC – while R2 holds data that every cloud can read without egress fees.</figcaption>
</figure>

---

## Who Is Already Doing This

| **COMPANY** | **ON CLOUDFLARE** | **RESULT** |
| --- | --- | --- |
| [**Lovable**](https://lovable.dev/blog/how-we-migrated-lovable-dev-away-from-nextjs) | 60M+ user apps, each its own Worker, loaded on demand by one entry Worker – now including lovable.dev itself. | Median TTFB down 49%. Their incident at the 128 MB isolate memory limit is a useful lesson: measure memory early. See also [how they build on TanStack Start](https://lovable.dev/blog/building-apps-using-tanstack-start). |
| [**Discord**](https://discord.com/blog/how-we-moved-discord-voice-to-the-edge) | Over 80% of voice and video traffic, in containers across Cloudflare's network. | 70%+ of migrated regions improved; Frankfurt ping down 34%. A candid read on region-by-region rollout. |
| [**microagi**](https://www.microagi.ai/articles/delivery-platform) | Delivers robot-learning datasets – petabytes, millions of files – into each customer's own cloud with a fleet of Workers and Queues. | Up to 59 TB/h, and more than a petabyte moved for about $500. Their lesson: unhandled errors kept Queues from [scaling consumers](https://developers.cloudflare.com/queues/configuration/consumer-concurrency/); fixing them let concurrency climb from about 20 to 250. |
| [**Shopify**](https://www.cloudflare.com/case-studies/shopify/) | Workers and Workers for Platforms for storefront personalization and checkout, SSL for SaaS for millions of domains. | Checkouts run close to the buyer. |
| [**OneTrust**](https://www.cloudflare.com/case-studies/onetrust/) | Geo-based consent banners and cross-device consent sync. | "Latency was halved, and our costs went down by 90%." |
| [**C&A**](https://www.cloudflare.com/case-studies/c-and-a/) | Serverless e-commerce functions. | Absorbs 10x sale-day peaks without paying for idle capacity. |
| [**Canva**](https://www.cloudflare.com/case-studies/canva/) | A programmable routing layer in front of hundreds of microservices, managed with Terraform. | Developers ship edge logic without coordinating backend changes. |

Developers more broadly are moving the same way. In the [State of JavaScript 2026](https://2026.stateofjs.com/en-US/other-tools/#hosting) survey, 34% of the 2,198 respondents to the hosting question regularly host JavaScript or TypeScript apps on Cloudflare. That puts it second, just behind AWS at 37%, and three places higher than in the previous survey. Cloudflare Workers is now the most used [edge or serverless runtime](https://2026.stateofjs.com/en-US/other-tools/#edge_runtimes) in the survey, at 28%, having overtaken AWS Lambda (23%).

---

## Built for Developers Who Work with Agents

Cloudflare reports that agents drove 48% of Wrangler usage in the week before it [launched `cf`](https://blog.cloudflare.com/cloudflare-cf-cli-launch/), and the tooling now reflects that:

- **[Agent Setup](https://developers.cloudflare.com/agent-setup/)** connects Claude Code, Codex, Cursor, Copilot and others to Cloudflare's Skills and MCP servers, including a [Code Mode](https://blog.cloudflare.com/code-mode-mcp/) server covering 2,500+ API endpoints in about 1,000 tokens.
- **[`cf`](https://developers.cloudflare.com/cf/)** ([1.0 release candidate](https://developers.cloudflare.com/changelog/post/2026-11-17-release-candidate/)) is one CLI for the whole API: 2,900+ commands, JSON output, `--dry-run`, `cf docs search`, and a typed `cloudflare.config.ts`. It and the MCP servers can now [activate subscriptions](https://developers.cloudflare.com/changelog/post/2026-11-25-activate-pay-as-you-go-cli-mcp/) such as Workers Paid or R2 – MCP clients that support it show the price and ask first. `cf migrate` converts Wrangler projects when you are ready.
- **[Local Explorer](https://blog.cloudflare.com/cf-cli-local-explorer/)** exposes local KV, R2, D1, Durable Objects and Workflows data through an OpenAPI-described API your agent can use.
- **Docs for machines** – every docs page has a Markdown version, plus `llms.txt` and [`llms-full.txt`](https://developers.cloudflare.com/cf/llms-full.txt) files.
- **Production feedback** – [Traces](https://blog.cloudflare.com/cloudflare-tracing/) follow a request through security rules, cache, Workers and origin with OpenTelemetry export, and [Issues](https://blog.cloudflare.com/real-time-issue-detection/) groups errors and hands them to a coding agent. You can even [send general feedback](https://developers.cloudflare.com/changelog/post/2026-11-23-agent-feedback/) directly to Cloudflare via the CLI.
- **Spend an agent can read and cap** – the [Billable Usage API](https://blog.cloudflare.com/billable-usage-api/) lets the same automation that deploys Workers check what they cost, and [Spend Management](https://developers.cloudflare.com/billing/manage/spend-management/) lets it set a hard limit.
- **Learn what a harness is** – a coding agent is a model plus a harness: the loop, tools, context and guardrails that let it act. Google Cloud Tech's [AI harness crash course](https://youtu.be/2C_CefSQEAQ) (about 10 minutes) walks through context and memory, tools and execution flow, sandboxing and prompt-injection defenses, and evaluation.

Give your agent the [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) too: stream bodies, avoid global mutable state, never leave promises floating, use bindings instead of REST calls.

---

## When It Is Not the Right Fit

Serverless – and this platform – is not for every workload. Fit is decided **per workload, not per company**: the same organization can run its API gateway on Workers and its analytics warehouse elsewhere. Check these first:

| **CONSTRAINT** | **LIMIT** | **INSTEAD** |
| --- | --- | --- |
| [Memory](https://developers.cloudflare.com/workers/platform/limits/#memory) | 128 MB per isolate, shared by its concurrent requests | Stream data, or use [Containers](https://developers.cloudflare.com/containers/platform/limits/) (up to 4 vCPU, 12 GiB). |
| [CPU time](https://developers.cloudflare.com/workers/platform/limits/#cpu-time) | 5 minutes per request (30 s default) | Split work across Queues or Workflows, or run heavy batch jobs in Containers or elsewhere. |
| [D1](https://developers.cloudflare.com/workers/platform/storage-options/#d1) | 10 GB per database, no cross-database transactions | Partition per tenant, or keep your Postgres/MySQL via Hyperdrive. |
| [Inbound protocols](https://developers.cloudflare.com/workers/reference/protocols/) | HTTP(S), WebSockets, email; inbound TCP (including gRPC to Containers) is in [public beta](https://developers.cloudflare.com/changelog/post/2026-11-19-inbound-tcp/) through Spectrum on Pro plans and above; no inbound UDP | [Realtime](https://developers.cloudflare.com/realtime/) for WebRTC; UDP, and TCP workloads, stay on traditional infrastructure. |
| Node.js | A [subset](https://developers.cloudflare.com/workers/runtime-apis/nodejs/) of APIs | Check dependencies with native binaries early; replace them or use a Container. |
| GPUs | Inference via Workers AI or [Replicate](https://blog.cloudflare.com/replicate-joins-cloudflare/) | Train models on a GPU cloud. |

The non-technical filters, many from the book's [chapter on when not to use Cloudflare](https://architectingoncloudflare.com/chapter-26), matter as much:

- **Lift-and-shift without changes** – the platform rewards native design; VMs or managed containers are easier if you will not touch the architecture.
- **Deep hyperscaler integration** – put Workers in front of it rather than unpicking it.
- **Team and deadline** – switching platforms under a hard deadline can cost more than it saves.
- **Regulatory scope** – if a regulation or contract mandates a specific cloud, certification or region, confirm that the specific products you plan to use are covered before you build, not after.
- **Lock-in is a spectrum** – R2 is S3-compatible and cheap to leave; Durable Objects are an architectural commitment, although the exit path is getting shorter: [workerd](https://workerd.dev/), the open-source Workers runtime, can now run Workers and Durable Objects as a [self-hosted cluster](https://developers.cloudflare.com/changelog/post/2026-12-03-workerd-self-hosted-durable-objects/) (experimental), and the [Deno team joined Cloudflare](https://blog.cloudflare.com/deno-joins-cloudflare/) to simplify exactly that.

A hybrid – new features and edge logic on Cloudflare, existing systems where they are – is a valid long-term architecture.

### Shared Responsibility: What the Platform Will Not Do for You

_"No infrastructure to manage"_ does not mean _"nothing to own"_. Like every cloud, Cloudflare works on a shared responsibility model: it secures and operates the platform, and you secure and operate what you build on it. The platform takes over far more of the infrastructure than a VM or container platform does – which makes it easy to forget that the application side of the line has not moved at all.

| **CLOUDFLARE IS RESPONSIBLE FOR** | **YOU REMAIN RESPONSIBLE FOR** |
| --- | --- |
| Data centers, hardware and network | Your code, its dependencies and your build pipeline |
| Runtime patching, and isolation between Cloudflare customers (isolates, cordons, process sandbox) | Isolation between *your* tenants and users, in architecture and code: authentication and authorization on every request, tenant-scoped data and bindings, tenant-aware cache keys, and what each tenant's code may reach |
| DDoS mitigation, TLS termination | Which WAF, bot, rate limiting and Access rules you enable, and how you tune them |
| [Encryption at rest](https://developers.cloudflare.com/r2/reference/data-security/) for R2, D1, KV and Durable Objects, and TLS in transit | What data you store, where, for how long, and who can read it |
| Availability and scaling of the platform | The capacity of your own dependencies, and what happens under overload |
| Attestations for its infrastructure, such as [SOC 2, ISO, PCI DSS, FedRAMP and C5](https://developers.cloudflare.com/reference-architecture/architectures/security/) | Whether your application, processes and data flows meet the same standards |
| Account controls: [roles](https://developers.cloudflare.com/fundamentals/manage-members/roles/), [scoped API tokens](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/), [audit logs](https://developers.cloudflare.com/fundamentals/account/account-security/audit-logs/) | Every API token and credential you create or issue: least-privilege scope, where it is stored, who or what holds it (people, CI, agents, your own tenants), expiry, rotation and revocation – plus member roles and reviewing changes |

**Platform isolation protects you from other Cloudflare customers, not from yourself.** In the book's words, the isolate model _"protects you from other customers' code, not from your own mistakes"_. It says nothing about the boundaries *between your own tenants* – those exist only if your architecture and code create them. Your code runs with every binding and token you give it, so these remain yours to prevent:

- A missing tenant check, or a cache key without the tenant or user in it, letting one of your tenants read another's data.
- On [Workers for Platforms](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/how-workers-for-platforms-works/), a customer's Worker given bindings or outbound access it should not have – the platform enforces the limits you configure, not the ones you forgot.
- Over-scoped or long-lived API tokens – Cloudflare tokens you created, or tokens your application issues – leaking into a repository, a CI log or an agent's context.
- A vulnerable or compromised dependency using the bindings and outbound access your Worker legitimately has.
- A staging Worker bound to a production database or bucket.
- Secrets or personal data written to logs, or tokens cached in KV without a TTL.
- Overly permissive CORS headers.
- Request-specific data kept in global variables – one isolate serves many requests, and globals are not reset between them.

**Certification is not compliance.** Cloudflare's [compliance resources](https://www.cloudflare.com/trust-hub/compliance-resources/) – Super Administrators can [download the reports](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/compliance-docs/) from the dashboard – prove that its infrastructure meets those standards. Your architecture decides whether your *use* of that infrastructure does. Or, as the book's [security and compliance chapter](https://architectingoncloudflare.com/chapter-22) puts it: _"The platform is eligible; you make it compliant"._ In practice:

- **Access control and audit logging are yours.** Decide who can deploy and who can read which data, and keep an application-level record of who did what. Cloudflare's audit logs record changes to your *account configuration*, not actions inside your application.
- **GDPR means designing for deletion.** A user's data can end up in D1, KV, R2, Durable Objects, logs and backups – erasure and access requests have to reach all of them.
- **HIPAA eligibility is not HIPAA compliance.** A Business Associate Agreement makes the infrastructure eligible to hold protected health information; your access controls, logging and data handling decide whether the application is compliant.
- **For PCI DSS, reduce scope.** Let a payment processor tokenize card data, so your Workers only ever handle tokens.
- **Know what AI inference keeps.** Workers AI commits to [zero data retention](https://developers.cloudflare.com/workers-ai/platform/data-usage/): for standard inference requests, Cloudflare does not keep inputs or outputs once the response is delivered, and it does not use your prompts or outputs to train models. The commitment ends where you add storage: R2, KV, Durable Objects, Vectorize, AI Gateway logging or caching, and your own application logs keep what you write to them. Requests you route through AI Gateway to another provider fall under that provider's terms, and Cloudflare may keep operational metadata such as model IDs, token counts and latency. Retention is not the same as isolation: in October 2026, Cloudflare [published a post-mortem](https://blog.cloudflare.com/kv-cache-exposure-remediation/) of a configuration and inference-engine bug through which 155 responses from one Workers AI model (GLM-5.3) contained data from other customers' requests over about two weeks; it found no evidence of deliberate exploitation. Classify what you send to any shared AI service accordingly.

**Data residency is a map, not a switch.** Each control covers one part of the data flow, so map every flow – compute, storage, logs, backups and third-party calls – to the control that governs it.

Start with the stores. D1, Durable Objects, R2, Workers KV, Queues and Workflows all accept a jurisdiction – `eu`, `us` or `fedramp` – and Artifacts accepts `eu` or `us`. Each is set when the resource is created and cannot be changed afterwards. In every case, Workers can still reach the store from anywhere: a jurisdiction pins the data, not the code. Containers are the exception that pins compute: a `jurisdiction` constraint in their configuration keeps instances inside `eu`, `us` or `fedramp` regions.

| **RESOURCE** | **A JURISDICTION RESTRICTS** | **WORTH KNOWING** |
| --- | --- | --- |
| [D1](https://developers.cloudflare.com/d1/configuration/data-location/) | Where the database runs and persists data | Takes precedence over a location hint. |
| [Durable Objects](https://developers.cloudflare.com/durable-objects/reference/data-location/) | Where each object runs and persists data | Set per namespace, for example `env.MY_DO.jurisdiction("eu")`; object IDs are logged outside the jurisdiction for billing and debugging. |
| [R2](https://developers.cloudflare.com/r2/reference/data-location/#jurisdictional-restrictions) | Where objects are stored and processed | Enterprise customers request `fedramp` through their account team. Logpush's native R2 destination cannot write to a jurisdictional bucket; use its S3-compatible endpoint instead. |
| [Workers KV](https://developers.cloudflare.com/kv/reference/data-location/) | Where the namespace's data is durably stored | Values can still be **cached outside** the jurisdiction on Cloudflare's network. |
| [Queues](https://developers.cloudflare.com/queues/configuration/data-location/) | Where messages are stored and processed | A dead letter queue must use the same jurisdiction as its source queue. |
| [Workflows](https://developers.cloudflare.com/workflows/reference/data-location/) | Where instances run and store data | Set with `jurisdiction` on `exports.workflow()` in `cloudflare.config.ts` (the `workflows` entry in Wrangler) when the Workflow is created; it cannot be changed afterwards. |
| [Artifacts](https://developers.cloudflare.com/artifacts/guides/data-localization/) | Where repo data is stored and processed | Set per namespace and applied to every repo in it. Reach it through a regionalized Worker, not the REST API – see below. |
| [Containers](https://developers.cloudflare.com/containers/concepts/placement/#jurisdictional-constraints) | Where container instances run | Set under `constraints` in the container's config (`defineContainer()` with `cf`, `containers` with Wrangler), optionally with `regions` that must fit the jurisdiction. The controlling Durable Object is placed separately, so restrict its namespace too if its state is in scope. |
| [Basin](https://blog.cloudflare.com/cloudflare-basin/) | – | Jurisdiction support for Basin Catalog is announced as in the works. |

> **Pin the request path, not just the data.** [Regional Services](https://developers.cloudflare.com/data-localization/limitations/#regional-services) operates on *your* hostnames' IPs, and for Workers it applies only to a [Custom Domain](https://developers.cloudflare.com/data-localization/how-to/workers/). Requests to Cloudflare-owned hostnames – the REST API at `api.cloudflare.com`, an Artifacts repo's default Git remote on `artifacts.cloudflare.net`, or your `*.workers.dev` subdomain – are not covered by it and are processed wherever they arrive. If regional processing matters, do not manage Artifacts (or any jurisdiction-restricted store) through the Cloudflare API from your application. Put a Worker on a Custom Domain with Regional Services in front of it and use the [Artifacts binding](https://developers.cloudflare.com/artifacts/api/workers-binding/): Regional Services keeps TLS termination and the Worker's execution in the region, and the namespace jurisdiction keeps Artifacts' storage and processing there.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 266" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Two request paths to jurisdiction-restricted storage. Regionalized path: an EU user reaches a Custom Domain with Regional Services set to the EU, so TLS termination and the Worker run in EU data centers, and the Worker uses a binding to reach Artifacts, D1 or R2 created with the eu jurisdiction. Path not covered by Regional Services: an app or script calls Cloudflare-owned hostnames such as the REST API, an Artifacts Git remote or workers.dev, and the request is processed wherever it arrives before reaching the same store.">
<title>Pinning the request path, not just the data</title>
<style>.dp-t{fill:currentColor;font-size:14px;font-weight:600}.dp-s{fill:currentColor;font-size:12px;opacity:.7}.dp-k{fill:currentColor;font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.55}.dp-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.dp-e{fill:currentColor;font-size:11.5px;opacity:.75}.dp-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.dp-cf{fill:#f6821f;fill-opacity:.08;stroke:#f6821f;stroke-width:1.5}.dp-grp{fill:none;stroke:currentColor;stroke-opacity:.35;stroke-width:1;stroke-dasharray:4 4}.dp-cfgrp{fill:#f6821f;fill-opacity:.03;stroke:#f6821f;stroke-opacity:.65;stroke-width:1.2;stroke-dasharray:6 4}.dp-ln{fill:none;stroke:currentColor;stroke-opacity:.6;stroke-width:1.3}.dp-lc{fill:none;stroke:#f6821f;stroke-width:1.6}.dp-x{fill:none;stroke:currentColor;stroke-opacity:.45;stroke-width:1.2;stroke-dasharray:4 3}</style>
<defs><marker id="dp4a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.6"/></marker><marker id="dp4c" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="#f6821f"/></marker></defs>
<text x="12" y="34" class="dp-kc">REGIONALIZED: PROCESSED IN THE EU END TO END</text>
<rect x="12" y="78" width="104" height="48" rx="6" class="dp-box"/>
<text x="64" y="98" text-anchor="middle" class="dp-t">EU user</text>
<text x="64" y="115" text-anchor="middle" class="dp-s">app or browser</text>
<rect x="136" y="48" width="414" height="100" rx="8" class="dp-cfgrp"/>
<text x="150" y="66" class="dp-kc">CLOUDFLARE · EU DATA CENTERS</text>
<rect x="148" y="78" width="186" height="48" rx="6" class="dp-cf"/>
<text x="241" y="98" text-anchor="middle" class="dp-t">Custom Domain</text>
<text x="241" y="115" text-anchor="middle" class="dp-s">Regional Services: eu</text>
<rect x="350" y="78" width="186" height="48" rx="6" class="dp-cf"/>
<text x="443" y="98" text-anchor="middle" class="dp-t">Worker + binding</text>
<text x="443" y="115" text-anchor="middle" class="dp-s">TLS and processing in the EU</text>
<rect x="572" y="78" width="182" height="48" rx="6" class="dp-cf"/>
<text x="663" y="98" text-anchor="middle" class="dp-t">Artifacts · D1 · R2</text>
<text x="663" y="115" text-anchor="middle" class="dp-s">jurisdiction: eu</text>
<path d="M116,102 H146" class="dp-ln" marker-end="url(#dp4a)"/>
<path d="M334,102 H348" class="dp-lc" marker-end="url(#dp4c)"/>
<path d="M536,102 H570" class="dp-lc" marker-end="url(#dp4c)"/>
<text x="12" y="186" class="dp-k">NOT COVERED BY YOUR REGIONAL SERVICES SETTING</text>
<rect x="12" y="204" width="104" height="48" rx="6" class="dp-box"/>
<text x="64" y="224" text-anchor="middle" class="dp-t">App or script</text>
<text x="64" y="241" text-anchor="middle" class="dp-s">anywhere</text>
<rect x="148" y="204" width="388" height="48" rx="6" class="dp-box" stroke-dasharray="4 3"/>
<text x="342" y="224" text-anchor="middle" class="dp-t">Cloudflare-owned hostnames</text>
<text x="342" y="241" text-anchor="middle" class="dp-s">REST API · Artifacts Git remote · workers.dev</text>
<path d="M116,228 H146" class="dp-x" marker-end="url(#dp4a)"/>
<path d="M536,228 H663 V130" class="dp-x" marker-end="url(#dp4a)"/>
<text x="546" y="250" class="dp-e">processed wherever it arrives</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">Top: a Custom Domain with Regional Services keeps TLS termination and the Worker in EU data centers, and the store's jurisdiction keeps the data there. Bottom: requests to Cloudflare-owned hostnames are outside your Regional Services configuration, even when they reach the same store.</figcaption>
</figure>

Then the request path and the metadata:

| **CONTROL** | **RESTRICTS** | **DOES NOT RESTRICT** |
| --- | --- | --- |
| [Regional Services](https://developers.cloudflare.com/data-localization/regional-services/) (Data Localization Suite) | Which data centers decrypt and process requests to a Worker's Custom Domain | Where code and secrets are deployed (globally), [outgoing subrequests, Queues and Cron Triggers](https://developers.cloudflare.com/data-localization/how-to/workers/) |
| [Customer Metadata Boundary](https://developers.cloudflare.com/data-localization/) (Data Localization Suite) | Where logs and analytics are stored (US or EU) | Logs you send elsewhere yourself |
| Workers Placement (Smart Placement, placement hints) | Nothing – it is a performance control | Use a jurisdiction, Container constraints or Regional Services when you need a guarantee |
| Your choice of providers | – | Third-party APIs, LLM providers and Logpush destinations: you place them and you contract them |

The Data Localization Suite is an Enterprise add-on; jurisdictions are configured on each resource.

**Operations stay yours too.**

- **Scaling stops at your narrowest dependency.** Workers scale; your database, third-party APIs and budget do not. Decide what happens under overload – queue, shed or reject – before it happens.
- **Global deploys mean global mistakes.** One deploy reaches every location at once. Use gradual deployments and backward-compatible data changes, and remember that rolling back code does not roll back state.

None of this is unique to Cloudflare; every cloud draws the same line. The difference is how much sits on Cloudflare's side of it – which leaves your team more time for its own.

---

## Getting Started Checklist

1. **Pick the entry point**: a new full-stack app, or a Worker in front of an existing one.
2. **Prototype the hard part first.** The book's advice: _"try Cloudflare early and look for reasons it will not fit"_.
3. **Choose storage** with the [storage options guide](https://developers.cloudflare.com/workers/platform/storage-options/) and check the [limits](https://developers.cloudflare.com/workers/platform/limits/) your design depends on. Set any jurisdiction at creation – it cannot be added later.
4. **Decide where each part runs**: near the user, next to the data with [Placement](https://developers.cloudflare.com/workers/configuration/placement/), or behind [Workers Cache](https://developers.cloudflare.com/workers/cache/).
5. **Model the cost** against your current platform with real traffic numbers – wall-clock vs. CPU time, egress and front-door fees included.
6. **Set up your CLI and agent**: [`cf`](https://developers.cloudflare.com/cf/) (`cf init` for a new project, `cf migrate` for a Wrangler one), [Agent Setup](https://developers.cloudflare.com/agent-setup/) and the [best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
7. **Add guardrails on day one**: a CPU time limit (`limits.cpuMs`), the Rate Limiting binding, a spending limit and budget alert, Logs and Traces, the WAF and Access rules you need, and gradual deployments.
8. **Automate delivery** with [Workers Builds or GitHub/GitLab CI](https://developers.cloudflare.com/workers/ci-cd/), and [infrastructure as code](https://developers.cloudflare.com/workers/platform/infrastructure-as-code/) with Terraform, Pulumi or the API SDKs.
9. **Startups**: [Cloudflare for Startups](https://www.cloudflare.com/startups/) offers up to $350,000 in credits, depending on stage, and program members can now [create PlanetScale Postgres or MySQL databases through Hyperdrive](https://developers.cloudflare.com/changelog/post/2026-11-18-hyperdrive-planetscale-startup-program/) with usage billed against those credits, up to a per-tier limit.

---

## A Shoutout: _Architecting on Cloudflare_

[**Architecting on Cloudflare**](https://architectingoncloudflare.com/) by Jamie Lord is the most complete independent resource on the Developer Platform I know of. Its 28 chapters cover compute, state, storage, the AI stack, cost, operations and multi-tenant design, with the limits right next to the benefits. Start with the [platform model](https://architectingoncloudflare.com/chapter-01), the [strategic assessment](https://architectingoncloudflare.com/chapter-02), [Workers](https://architectingoncloudflare.com/chapter-03) and [full-stack applications](https://architectingoncloudflare.com/chapter-04); then read [security and compliance](https://architectingoncloudflare.com/chapter-22), [when not to use Cloudflare](https://architectingoncloudflare.com/chapter-26) and the [migration playbooks](https://architectingoncloudflare.com/chapter-27). If you are about to build or migrate something real, read it first.

**Coming from AWS?** Pair it with [*Cloudflare for AWS People*](https://shaynemeyer.github.io/books/cloudflare-for-aws-people/), a cost-first guide edited by Shayne Meyer (December 2026). Its 17 chapters map each AWS service to its Cloudflare counterpart, price both with cited sources, and end with where AWS is still the better tool and how to combine the two.

---

## Security and Performance Matter Too!

Building on the platform does not remove the need to configure the zone in front of it. See [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/) and [General Application Performance Recommendations](/articles/cloudflare-l7-performance-recommendations/).

---

## Disclaimer

Educational purposes only.

This blog post is independently created and is not affiliated with, endorsed by, or necessarily representative of the views or opinions of any organizations or services mentioned herein.

Limits, plan availability, and pricing reflect Cloudflare's public documentation at the time of writing and change over time – always verify against the [Cloudflare Developer Documentation](https://developers.cloudflare.com/) before relying on a specific number. Several features mentioned are in beta. Customer results are as reported in the linked case studies and engineering blogs.

Third-party prices are public pay-as-you-go list prices from the providers' own pricing pages at the time of writing, for illustration only. They exclude taxes, credits, commitments and negotiated discounts, and they are not a quote. Use each provider's pricing calculator for your own workload.

This blog post was partially drafted and refined with AI assistance.
