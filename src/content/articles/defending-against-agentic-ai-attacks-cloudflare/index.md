---
title: "Defending Against Agentic AI Attacks with Cloudflare"
date: 2026-12-05
modified: 2026-12-17
description: "How a layered Cloudflare architecture and an evidence-grounded agentic SecOps harness help blue teams defend against ARTEX-style AI attacks."
tags: ["application security", "artificial intelligence", "zero trust", "cloudflare"]
type: "article"
---

Since October 2026, government agencies, security vendors and incident responders have described the same shift. Open-source agentic offensive frameworks (AOFs) such as ARTEX hand an intrusion to a team of AI agents that map, probe and exploit at machine speed, with little human input. The [reports](#the-threat-in-brief) agree that the techniques are familiar: reconnaissance, injection, stolen credentials and lateral movement. What changes is tempo and scale. In Microsoft's words, _"the most reliable and durable signal of ARTEX activity is behavioral"_.

For a blue team, that means two things:

- **Enforce the fundamentals everywhere.** Reduce exposure, protect credentials, require strong authentication and segment access. An agent will find the one place where they were only documented.
- **Automate your own defense.** Ground it in evidence, and keep a person in charge of every decision.

This guide covers both for Security Engineers who run applications behind Cloudflare: a [layered model](#the-layered-model-client--edge--origin) from client to origin, and an [evidence-grounded agentic SecOps harness](#the-blue-team-harness-agentic-secops-on-cloudflare). Rule expressions live in [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/), which this article links to throughout.

> **Using an AI agent?** Point it at the open-source [reference implementation](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness), or give it the _[Agentic SecOps Harness Build Spec](#build-it-with-your-agent)_ to build your own. With the spec, the agent scaffolds the harness in your own Cloudflare account, step by step, and stays read-only until you approve a plan.

---

## TL;DR

- **Same techniques, machine speed.** The durable signal is behavior: many varied requests, retries with small changes, bursts and planning pauses. User agents and payloads change every run.
- **Close the side doors first.** One skip rule or allowlist keyed on something the client controls turns off every layer behind it.
- **Know your clients.** Browsers prove themselves with [Turnstile](https://developers.cloudflare.com/turnstile/) and [Precursor](https://developers.cloudflare.com/cloudflare-challenges/precursor/). Mobile apps and APIs present attestation-backed JWTs that [API Shield JWT Validation](https://developers.cloudflare.com/api-shield/security/jwt-validation/) checks at the edge.
- **Combine edge signals.** Bot score, JA4, Attack Score, leaked credentials, account takeover detections, schema violations and threat intelligence feed custom, rate limiting and managed rules.
- **Give agents nothing to learn.** No public API specs or source maps, generic errors, real 404s, and the same answer for every account.
- **Gate internal tools by identity** with [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/), and lock origins to your own account.
- **Automate with a person in charge.** A harness on Workers, Workflows and Durable Objects collects evidence and proposes narrow, dry-run rule changes that an engineer approves. The [reference implementation](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness) is open source.

### Start with Four Moves

If you only have a few days:

1. **Close the side doors.** Audit skip rules, IP Access rules and allowlists: none keyed on a User-Agent, each scoped to one host and path, logged, with an owner and an end date. See [Close the Side Doors First](#close-the-side-doors-first).
2. **Hide what shouldn't be public.** Put admin, staging and internal apps behind Access. Lock origins with Tunnel, or with Authenticated Origin Pulls using your own certificate. Don't serve API specs, source maps or diagnostic endpoints.
3. **Protect public logins on signals.** Rate limit leaked-credential attempts, pass the result to your application, and count failures by JA4 or session, not only by IP. See [Leaked Credentials: Reset Instead of Block](#leaked-credentials-reset-instead-of-block).
4. **Lock down tokens and add intelligence.** Retire the Global API Key, scope, IP-restrict and expire API tokens, and, with Cloudforce One, use [threat intelligence](#use-cloudforce-one-threat-intelligence) in WAF rules.

> **Before a holiday or a long weekend.** [CERT-EU](https://cert.europa.eu/blog/close-the-doors-before-the-break) warns that low staffing favors attackers. Keep an on-call team with pre-delegated authority to patch, isolate systems and revoke credentials, and agree in advance which systems can go offline.

> **Facing an active incident?** Cloudforce One responds to incidents through the [Under Attack hotline](https://www.cloudflare.com/under-attack-hotline/). In the US, also report suspected ARTEX activity to the FBI at [ic3.gov](https://www.ic3.gov/). EU institutions, bodies and agencies report to [CERT-EU](https://cert.europa.eu/). Report early, even when an incident looks minor.

---

## The Threat in Brief

[ARTEX](https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/) is an open-source AI penetration testing platform. A Go backend coordinates LLM agents that plan, execute and report around a knowledge graph of the assets and findings they discover. Operators plug in any model, including "abliterated" ones whose safety refusals were removed. It was published in July 2026 and taken down on October 8, but more than 12,000 repositories, several hundred forks and a commercial edition, ARTEX PRO, keep it in circulation. It isn't alone: Cloudflare saw more than 50 framework families scan its customers in three days, including LuaN1aoAgent, Decepticon, Cairn, PentestGPT-Agent, PentAGI, HexStrike and CyberStrikeAI.

Each report adds something. Read them for the full picture:

| **SOURCE** | **WHAT IT ADDS** |
| --- | --- |
| Microsoft: [Storm-0940 and ConnectWise](https://www.microsoft.com/en-us/security/blog/2026/10/21/storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise/) (Oct 21) and [what defenders need to know](https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/) (Nov 25) | A supply chain compromise, one password spray of 151,000 failed sign-ins peaking at 2,900 per minute, and privileged access in under three hours. Defense: reduce exposure, secure secrets, limit lateral movement |
| GTIG and Mandiant: [ARTEX and Friends](https://cloud.google.com/blog/topics/threat-intelligence/artex-and-friends-enter-agentic-offensive-frameworks) (Oct 30) | Command bursts of 2 to 25 seconds, abused features (an SQL API turned into a web shell, a writable `is_admin` flag, a notification system emailing 1,300 users), and stolen keys used against Azure Kudu (SCM) APIs and AWS `DryRun` calls. Five remediation layers, from control planes to behavior detection |
| FBI: [FLASH-20261113-001](https://www.ic3.gov/CSA/2026/261113.pdf) (Nov 13) | Use since August 2026 across ten sectors, data on 67,000 people stolen from South Korean banks, sign-in attempts on 2,250 downstream tenants and 1,600 exposed ARTEX consoles. Inventory peripheral apps, and treat listed IPs as historical |
| Cloudflare: [Modern Security Model](https://blog.cloudflare.com/adapting-to-ai-penetration-testing-orchestrators/) (Nov 13) | Requests from AI pentest tools up more than 30x since October 1, ARTEX and forks at over 60% of known orchestrators, and incidents rooted in static, non-expiring CI/CD tokens. Six defensive pillars |
| CISA: [Agentic offensive frameworks](https://www.cisa.gov/news-events/alerts/2026/11/30/defending-against-malicious-use-agentic-offensive-frameworks) (Nov 30) | Reduce exposure, improve detection of automated intrusions, and rehearse incident response |
| FBI: [PSA I-120526-PSA](https://www.ic3.gov/PSA/2026/PSA261205) (Dec 5) | Subdomain enumeration from [Certificate Transparency](https://radar.cloudflare.com/certificate-transparency) data, Playwright sign-in scripts, low-level misconfigurations chained into admin control, and [prompt injection](https://developers.cloudflare.com/waf/detections/ai-security-for-apps/) against internal AI tools. Use short-lived ([federated](https://developers.cloudflare.com/changelog/post/2026-12-16-federated-credential-bindings/)), task-scoped tokens, automatic containment and automated penetration testing |
| CERT-EU: [Close the doors before the break](https://cert.europa.eu/blog/close-the-doors-before-the-break) (Dec 16) | AI-run intrusions at EU institutions through default passwords, dormant accounts and apps exposed by mistake. Markers have faded, so detect sequences of actions. Patch exposed systems within a day, and keep AI that reads untrusted content from high-impact actions without approval |
| ThreatDefence: [ARTEX detection guide](https://threatdefence.com/article/artex-agentic-attack-framework-detection-hunting) | Open-source [KQL, Sigma, Suricata and YARA rules](https://github.com/ThreatDefence/agentic-attack-detections), plus paste-ready [Cloudflare WAF expressions](https://github.com/ThreatDefence/agentic-attack-detections/tree/main/waf/cloudflare). Every match is a lead, not a verdict |

### Signals Worth Logging

These come from the reports above. Log and hunt on them to spot activity early, but don't build your defense on them: names are trivial to change, operators switch them after reconnaissance, and CERT-EU reports that recent activity rarely carries them.

| **SIGNAL** | **EXAMPLES** |
| --- | --- |
| Default user agents | `artex-enrich/*`, `artex-pentest/1.0`, `artex-verify/1.0`, `artex-auth-pentest`, `scopeweaver`, `norma/*` (`norma/0.4` is hard-coded in a library other software uses too), and Go's `Go-http-client`, common in ARTEX builds and in much else |
| Switched user agents | Copied domain names, friendly words such as `authorized` or `security-scan`, and a new user agent for each spray burst |
| Probes | Nonexistent paths such as `/zzz-nonexistent-xyz123`, OAuth callbacks with an invalid `state`, an unsigned (`alg: none`) token sent to more than 60 sign-on route variants in two minutes, and path tricks such as `//front-door//back-room/` |
| Recon targets | `.env` files, `.git`, backups, Swagger and OpenAPI specs, source maps, `/actuator`, heap dumps and admin panels; more than 500 file-name guesses that read the 200 and 403 answers |
| Rhythm | Command bursts of 2 to 25 seconds, spray bursts of 20 to 60 minutes about one second apart, pauses while the model plans, and duplicate requests from sub-agents |
| Identity | Accounts created within seconds, accounts named `ArtexProbe`, `artex-probe-*` strings, and CSRF token fetches followed by credential posts |
| Your Cloudflare account | Worker scripts named `artex-*`, `artex-pgrecon-*`, `artex-pgw-*` and `artex-do-*`, more than 69 API requests per minute, and 400 database dump requests in an hour |
| Egress | `rclone`, `Boto3` and `Botocore` user agents ([Cloudforce One](https://x.com/Cloudforce_One/status/2129313199094972602)), rotating webhook.site URLs, `oast.me`, `dnslog.cn` and `api.db-ip.com`, LLM proxies such as CLIProxyAPI and New API, and Chisel tunnels |

[Hunt for Known ARTEX Defaults](/articles/cloudflare-l7-security-recommendations/#hunt-for-known-artex-defaults) has a ready-made logging rule. A client that keeps switching user agents is a signal in itself.

### What It Means for Defenders

| **WHAT AOFS DO** | **WHERE CLOUDFLARE HELPS** |
| --- | --- |
| Send many varied requests, then pause while the model plans | Rate limiting by JA4, session or JWT claim over long windows; bot score; JA4 Signals; Precursor |
| Retry variations of the same technique | Attack Score, Attack Signature Detection, Application Profiles |
| Download API specs and source maps, then call routes directly | Rules that block public specs and `/actuator`; API Shield Discovery; sequence mitigation |
| Exploit known flaws and upload web shells | WAF managed rules in Block, malicious uploads detection, schema validation |
| Spray passwords and replay leaked credentials | Leaked credentials detection, account takeover detections, rate limiting, Turnstile, resets at the origin |
| Abuse legitimate features: bulk email, admin flags, sign-ups, record lookups | Rate limits on high-impact endpoints, Account Abuse Protection, Access in front of admin functions |
| Learn from error messages and block pages | Custom error rules, one generic block response, real 404s |
| Find and reuse an exception | Exceptions keyed on IP lists or client certificates, scoped and logged |
| Forge unsigned (`alg: none`) tokens | JWT Validation; a rule that blocks unsigned tokens on any plan |
| Steal tokens and move laterally | Scoped, expiring API tokens; per-application Access instead of VPN; Tunnel |
| Send data out with `rclone`, `boto` or webhook services | Gateway egress policies and logs |

---

## The Layered Model: Client → Edge → Origin

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 500" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Layered defense. Three kinds of clients – browsers and WebViews, mobile apps and APIs, and automated agents – send requests to Cloudflare's network. There, signals, security rules, and Snippets and Workers run in order. Requests that pass reach your application with signal headers, and the origin is locked to Cloudflare. Below the edge, a blue-team SecOps harness reads logs and analytics and returns approved rule changes. Internal tools are reachable only through Cloudflare Access.">
<title>Layered defense from client to edge to origin</title>
<style>.ag-t{fill:currentColor;font-size:14px;font-weight:600}.ag-t2{fill:currentColor;font-size:13px;font-weight:600}.ag-s{fill:currentColor;font-size:12px;opacity:.7}.ag-m{fill:currentColor;font-size:12.5px}.ag-k{fill:currentColor;font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.55}.ag-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.ag-e{fill:currentColor;font-size:11.5px;opacity:.75}.ag-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.ag-cf{fill:#f6821f;fill-opacity:.08;stroke:#f6821f;stroke-width:1.5}.ag-grp{fill:none;stroke:currentColor;stroke-opacity:.35;stroke-width:1;stroke-dasharray:4 4}.ag-cfgrp{fill:#f6821f;fill-opacity:.03;stroke:#f6821f;stroke-opacity:.65;stroke-width:1.2;stroke-dasharray:6 4}.ag-ln{fill:none;stroke:currentColor;stroke-opacity:.6;stroke-width:1.3}.ag-lc{fill:none;stroke:#f6821f;stroke-width:1.6}.ag-x{fill:none;stroke:currentColor;stroke-opacity:.45;stroke-width:1.2;stroke-dasharray:4 3}.ag-ai{fill:#f6821f;fill-opacity:.2;stroke:#f6821f;stroke-width:1.6;stroke-dasharray:5 3}.ag-la{fill:none;stroke:#f6821f;stroke-width:1.6;stroke-dasharray:4 3}</style>
<defs><marker id="ag1a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.6"/></marker><marker id="ag1c" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="#f6821f"/></marker></defs>
<text x="16" y="22" class="ag-k">CLIENTS</text>
<text x="232" y="22" class="ag-kc">CLOUDFLARE NETWORK</text>
<text x="602" y="22" class="ag-k">ORIGIN</text>
<rect x="8" y="36" width="192" height="56" rx="6" class="ag-box"/>
<text x="104" y="60" text-anchor="middle" class="ag-t">Browsers &amp; WebViews</text>
<text x="104" y="78" text-anchor="middle" class="ag-s">Turnstile · Precursor</text>
<rect x="8" y="108" width="192" height="56" rx="6" class="ag-box"/>
<text x="104" y="132" text-anchor="middle" class="ag-t">Mobile apps &amp; APIs</text>
<text x="104" y="150" text-anchor="middle" class="ag-s">attestation → JWT</text>
<rect x="8" y="180" width="192" height="56" rx="6" class="ag-box"/>
<text x="104" y="204" text-anchor="middle" class="ag-t">Agents &amp; bots</text>
<text x="104" y="222" text-anchor="middle" class="ag-s">verified, signed or unknown</text>
<path d="M200,64 H220" class="ag-ln" marker-end="url(#ag1a)"/>
<path d="M200,136 H220" class="ag-ln" marker-end="url(#ag1a)"/>
<path d="M200,208 H220" class="ag-ln" marker-end="url(#ag1a)"/>
<rect x="222" y="30" width="346" height="212" rx="8" class="ag-cfgrp"/>
<rect x="236" y="40" width="318" height="52" rx="6" class="ag-cf"/>
<text x="395" y="62" text-anchor="middle" class="ag-t">1 · Signals</text>
<text x="395" y="80" text-anchor="middle" class="ag-s">bot score · JA4 · Attack Score · leaked creds</text>
<rect x="236" y="110" width="318" height="52" rx="6" class="ag-cf"/>
<text x="395" y="132" text-anchor="middle" class="ag-t">2 · Security rules</text>
<text x="395" y="150" text-anchor="middle" class="ag-s">custom · rate limiting · JWT · managed · response</text>
<rect x="236" y="180" width="318" height="52" rx="6" class="ag-cf"/>
<text x="395" y="202" text-anchor="middle" class="ag-t">3 · Snippets &amp; Workers</text>
<text x="395" y="220" text-anchor="middle" class="ag-s">programmable logic, decoys, tarpits</text>
<path d="M395,92 V108" class="ag-lc" marker-end="url(#ag1c)"/>
<path d="M395,162 V178" class="ag-lc" marker-end="url(#ag1c)"/>
<path d="M568,96 H594" class="ag-lc" marker-end="url(#ag1c)"/>
<rect x="596" y="40" width="156" height="112" rx="6" class="ag-box"/>
<text x="674" y="68" text-anchor="middle" class="ag-t">Your application</text>
<text x="674" y="90" text-anchor="middle" class="ag-s">acts on forwarded</text>
<text x="674" y="107" text-anchor="middle" class="ag-s">signal headers, e.g.</text>
<text x="674" y="130" text-anchor="middle" class="ag-e">Exposed-Credential-Check</text>
<rect x="596" y="168" width="156" height="64" rx="6" class="ag-box" stroke-dasharray="4 3"/>
<text x="674" y="194" text-anchor="middle" class="ag-t">Origin lockdown</text>
<text x="674" y="213" text-anchor="middle" class="ag-s">Tunnel or origin mTLS</text>
<path d="M330,244 V270" class="ag-ln" marker-end="url(#ag1a)"/>
<text x="338" y="261" class="ag-e">logs &amp; analytics</text>
<path d="M470,270 V244" class="ag-lc" marker-end="url(#ag1c)"/>
<text x="478" y="261" class="ag-e">approved rule changes</text>
<rect x="8" y="272" width="744" height="96" rx="8" class="ag-cfgrp"/>
<text x="24" y="292" class="ag-kc">BLUE-TEAM SECOPS HARNESS · WORKERS · WORKFLOWS · DURABLE OBJECTS</text>
<rect x="26" y="304" width="124" height="50" rx="6" class="ag-cf"/>
<text x="88" y="325" text-anchor="middle" class="ag-t2">Intake</text>
<text x="88" y="343" text-anchor="middle" class="ag-s">Zero Wire · intel</text>
<rect x="172" y="304" width="124" height="50" rx="6" class="ag-cf"/>
<text x="234" y="325" text-anchor="middle" class="ag-t2">Evidence</text>
<text x="234" y="343" text-anchor="middle" class="ag-s">versioned package</text>
<rect x="318" y="304" width="124" height="50" rx="6" class="ag-ai"/>
<text x="380" y="325" text-anchor="middle" class="ag-t2">(AI) Analysis</text>
<text x="380" y="343" text-anchor="middle" class="ag-s">cited claims only</text>
<rect x="464" y="304" width="124" height="50" rx="6" class="ag-cf"/>
<text x="526" y="325" text-anchor="middle" class="ag-t2">Approval</text>
<text x="526" y="343" text-anchor="middle" class="ag-s">dry run + a human</text>
<rect x="610" y="304" width="124" height="50" rx="6" class="ag-cf"/>
<text x="672" y="325" text-anchor="middle" class="ag-t2">Rollout</text>
<text x="672" y="343" text-anchor="middle" class="ag-s">Log, then Block</text>
<path d="M150,329 H170" class="ag-lc" marker-end="url(#ag1c)"/>
<path d="M296,329 H316" class="ag-lc" marker-end="url(#ag1c)"/>
<path d="M442,329 H462" class="ag-lc" marker-end="url(#ag1c)"/>
<path d="M588,329 H608" class="ag-lc" marker-end="url(#ag1c)"/>
<rect x="8" y="392" width="744" height="84" rx="8" class="ag-grp"/>
<text x="24" y="412" class="ag-k">INTERNAL TOOLS &amp; ADMIN PANELS · IDENTITY-GATED EDGE</text>
<rect x="26" y="422" width="170" height="44" rx="6" class="ag-box"/>
<text x="111" y="440" text-anchor="middle" class="ag-t2">People &amp; agents</text>
<text x="111" y="457" text-anchor="middle" class="ag-s">employees, services</text>
<rect x="236" y="422" width="318" height="44" rx="6" class="ag-cf"/>
<text x="395" y="440" text-anchor="middle" class="ag-t2">Cloudflare Access</text>
<text x="395" y="457" text-anchor="middle" class="ag-s">identity and device checks before the app</text>
<rect x="596" y="422" width="138" height="44" rx="6" class="ag-box"/>
<text x="665" y="440" text-anchor="middle" class="ag-t2">Internal apps</text>
<text x="665" y="457" text-anchor="middle" class="ag-s">via tunnels only</text>
<path d="M196,444 H234" class="ag-ln" marker-end="url(#ag1a)"/>
<path d="M554,444 H594" class="ag-lc" marker-end="url(#ag1c)"/>
<rect x="26" y="484" width="14" height="10" rx="2" class="ag-ai"/>
<text x="46" y="493" class="ag-e">AI model step</text>
<rect x="236" y="484" width="14" height="10" rx="2" class="ag-cf"/>
<text x="256" y="493" class="ag-e">Cloudflare and your harness</text>
<rect x="446" y="484" width="14" height="10" rx="2" class="ag-box"/>
<text x="466" y="493" class="ag-e">clients and your infrastructure</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">Requests cross three layers: client, Cloudflare's network and origin. Internal tools are reachable only through Access. A blue-team harness turns what the edge sees into reviewed rule changes.</figcaption>
</figure>

Every request crosses three places where you can make a decision:

1. **Client.** What kind of client is this, and what can it prove? A browser can run JavaScript and solve a [challenge](https://developers.cloudflare.com/cloudflare-challenges/concepts/how-challenges-work/). A native app or an API client cannot, but it can present a cryptographic token.
2. **Edge.** Cloudflare's network scores each request, evaluates your security rules in a fixed order, and can run your own code in Snippets or Workers.
3. **Origin.** Signals that passed the edge are forwarded as headers. The application can then make decisions that only it can make, such as resetting a password.

Internal tools sit beside this path, reachable only through Access, and a blue-team harness watches all of it. [Layered Mitigation Approach: Client, Network, Backend](/articles/cloudflare-layered-mitigation-approach/) covers the same three layers for fraud and bots in general.

The model maps onto the six pillars of Cloudforce One's [Modern Security Model](https://blog.cloudflare.com/adapting-to-ai-penetration-testing-orchestrators/):

| **PILLAR** | **COVERED IN THIS ARTICLE BY** |
| --- | --- |
| Fortify the front gate: network controls, and a WAF with rate limits | Edge |
| Security station in the foyer: WAF anomaly detection | Edge |
| Identify phony visitors: bot defense and Turnstile | Client and edge |
| Remove the back door: Zero Trust Access and micro-segmentation | Internal tools and workforce |
| Inspect deliveries: OpenAPI schema validation, mTLS and default-deny | Client and edge |
| Neighborhood watch: Cloudforce One threat intelligence | Edge and harness |

[Adaptive application security for the AI era](https://blog.cloudflare.com/ai-era-framework/) makes the same point from another angle: attackers move faster than manual updates, so detection, intelligence and response have to work as one connected system.

---

## Layer 1: Know Your Clients

[Inventory](https://developers.cloudflare.com/api-shield/security/api-discovery/) every hostname and path, decide which kind of client should call it, and put each kind on its own hostname where you can, such as `www.` and `api.`. Then apply [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis) and [Block Fallthrough API Requests](/articles/cloudflare-l7-security-recommendations/#block-fallthrough-api-requests).

- **Browsers** run JavaScript and can solve a challenge.
- **Mobile apps and API clients** can't, so a challenge only breaks them. They present a token instead.
- **Agents** that behave identify themselves as [verified bots](https://developers.cloudflare.com/bots/concepts/bot/verified-bots/) or sign their requests with [Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/); see [Allow Verified Bots](/articles/cloudflare-l7-security-recommendations/#allow-verified-bots). ARTEX doesn't, so it is scored like any other client.

### Mobile Apps and APIs: Attestation and JWT Validation

1. **Attest the app** with [Apple App Attest](https://developer.apple.com/documentation/devicecheck) or [Google Play Integrity](https://developer.android.com/google/play/integrity), and issue tokens only to attested installs.
2. **Issue short-lived JWTs** with only the [claims](https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/?field-category=JWT+validation) you need.
3. **Validate at the edge** with [API Shield JWT Validation](https://developers.cloudflare.com/api-shield/security/jwt-validation/), and [sync its keys with a Worker](https://developers.cloudflare.com/api-shield/security/jwt-validation/jwt-worker/), because token configurations don't fetch a JWKS URL themselves. WAF custom rules act on `cf.api_gateway.tokens.presented`, `cf.api_gateway.tokens.valid` and `http.request.jwt.claims`, and a broken token is a strong signal. Rate limiting rules can [count by a JWT claim](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/#requirements-for-using-claims-inside-a-json-web-token-jwt). See [Enforce JWT Validation](/articles/cloudflare-l7-security-recommendations/#enforce-jwt-validation) and [User-Specific JWT Claim Mitigation](/articles/cloudflare-l7-security-recommendations/#user-specific-jwt-claim-mitigation).

Then add [mTLS](/articles/cloudflare-l7-security-recommendations/#mutual-tls-authentication) for apps you control, [schema validation](https://developers.cloudflare.com/api-shield/security/schema-validation/) and [Application Profiles](/articles/cloudflare-l7-security-recommendations/#enforce-a-positive-security-model-with-application-profiles) for positive security, and [sequence mitigation](https://developers.cloudflare.com/api-shield/security/sequence-mitigation/) (closed beta) for sensitive flows: an agent working from a downloaded spec skips straight to the last call. Don't publish the spec, Swagger UI or source maps; see [Block Public API Specs and Diagnostic Endpoints](/articles/cloudflare-l7-security-recommendations/#block-public-api-specs-and-diagnostic-endpoints). Treat JA3 and JA4 as signals, [not as proof](https://developers.cloudflare.com/bots/concepts/feedback-loop/#recommendations-after-submitting-a-false-positive) of your own app.

### Browsers: Turnstile and Precursor

- **[Turnstile](https://developers.cloudflare.com/turnstile/)** belongs on sign-in, sign-up, password reset, checkout and every other public form. Cloudflare saw an AI tool send dozens of probes through one support form: cloud metadata URLs, script tags, mass-assignment fields and made-up bearer tokens. Validate every token with [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), and don't let staff tools render submitted HTML.
- **[Account Abuse Protection](https://developers.cloudflare.com/bots/account-abuse-protection/)** (early access, Bot Management Enterprise) flags bulk account creation and disposable email domains on endpoints labeled `cf-log-in` and `cf-sign-up`. See [Mitigate Disposable Emails on SignUps](/articles/cloudflare-l7-security-recommendations/#mitigate-disposable-emails-on-signups).
- **[Precursor](https://developers.cloudflare.com/cloudflare-challenges/precursor/)** collects client-side signals across the whole session and can revoke `cf_clearance` when a supposed human stops behaving like one. Start in Monitor mode, switch to Armed, and [exclude APIs](https://developers.cloudflare.com/cloudflare-challenges/precursor/#use-precursor-with-apis). Background: [Introducing Precursor](https://blog.cloudflare.com/introducing-precursor/).

---

## Layer 2: The Edge – Signals, Rules and Code

### Close the Side Doors First

Every control in this layer can be undone by one broad exception. An agent that reads your error pages tries common scanner and partner user agents until one gets a free pass, and the requests that skip your rules don't show up in them.

- **Don't trust what the client writes.** No exceptions on the User-Agent, Referer, custom headers, cookies, query strings or `contains` path matches. ASNs and countries are too broad: allowing your cloud provider lets in everyone who rents a server there.
- **Use what the client can't fake:** your own [IP lists](https://developers.cloudflare.com/waf/tools/lists/custom-lists/), verified client certificates (`cf.tls_client_auth.cert_verified and not cf.tls_client_auth.cert_revoked`), or verified bots.
- **[Skip](https://developers.cloudflare.com/waf/custom-rules/skip/options/) narrowly:** one host and path, only the components needed, logging on, an owner and an end date.
- **Look beyond custom rules.** An IP Access rule with _Allow_ skips custom, rate limiting and managed rules without appearing in Security Events. See [Order of Execution (Phases)](/articles/cloudflare-l7-security-recommendations/#order-of-execution-phases).

### Order of Execution

Rules run in a [fixed order of phases](https://developers.cloudflare.com/ruleset-engine/reference/phases-list/), and a [terminating action](https://developers.cloudflare.com/ruleset-engine/rules-language/actions/) ends evaluation:

```text
Request
  WAF custom rules                http_request_firewall_custom
  Rate limiting rules             http_ratelimit
  API Shield mitigation           schema and token validation rules
  WAF managed rules               http_request_firewall_managed
  Access                          identity check for Access applications
  Managed Transforms              signal headers for the origin
  Request Header Transform Rules  http_request_late_transform
  Snippets                        http_request_snippets
  -> origin (Workers run after the WAF and Access)

Response
  Response custom rules      http_response_firewall_custom
  Custom Errors              http_custom_errors
  Rate limiting rules        http_ratelimit
  Sensitive Data Detection   http_response_firewall_managed
  -> client
```

Headers added for the origin come after the WAF, so write WAF rules against the underlying fields.

### Detection Signals

Against agentic attacks, combining [detections](https://developers.cloudflare.com/waf/detections/) matters more than any single one:

| **SIGNAL** | **EXAMPLE FIELDS** | **WHY IT MATTERS HERE** |
| --- | --- | --- |
| [Bot score](https://developers.cloudflare.com/bots/concepts/bot-score/), [detection IDs](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/) and [JA4](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/) | `cf.bot_management.score`, `cf.bot_management.detection_ids`, `cf.bot_management.ja4` | Identifies automation and gives a key that survives IP rotation. [JA4 Signals](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/signals-intelligence/) work in analytics and logs, not in rule expressions |
| [Account takeover detections](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/account-takeover-detections/) | `cf.bot_management.detection_ids` with `201326592` (login failures) or `201326593` (login attempts) | Flags a suspicious volume of logins from one software and network combination |
| [Leaked credentials](https://developers.cloudflare.com/waf/detections/leaked-credentials/) | `cf.waf.credential_check.password_leaked`, `cf.waf.credential_check.username_and_password_leaked` | Exposes spraying and stuffing with known-leaked secrets |
| [Account Abuse Protection](https://developers.cloudflare.com/bots/account-abuse-protection/) | `cf.fraud_detection.disposable_email`, `cf.fraud.detection_ids` | Flags throwaway sign-ups and bulk account creation |
| [Attack Score](https://developers.cloudflare.com/waf/detections/attack-score/) | `cf.waf.score`, `cf.waf.score.class` | Generalizes across payload variants, including in request bodies |
| [Attack Signature Detection](https://developers.cloudflare.com/waf/detections/attack-signature-detection/) | `cf.waf.signature.request.categories`, `cf.waf.signature.request.confidence` | Runs every signature on every request |
| [Application Profiles](https://developers.cloudflare.com/waf/detections/application-profiles/) | `cf.schema_validation.learned.violated`, `cf.schema_validation.uploaded.violated` | Flags requests that don't match learned or uploaded API behavior |
| [Malicious uploads](https://developers.cloudflare.com/waf/detections/malicious-uploads/) | `cf.waf.content_scan.has_malicious_obj` | Catches web shells in uploaded files |
| [Threat intelligence](https://developers.cloudflare.com/waf/detections/threat-intelligence/) | `cf.intel.ip.datasets`, `cf.intel.ip.attacker_names`, `cf.intel.ip.target_industries` | Matches IPs seen in threat activity in the past seven days |
| [AI Security for Apps](https://developers.cloudflare.com/waf/detections/ai-security-for-apps/) | `cf.llm.prompt.injection_score`, `cf.llm.prompt.pii_detected` | Protects your own LLM endpoints from prompt injection |

> **Signals are not verdicts.** On Enterprise, start rules in Log, check [Security Analytics](https://developers.cloudflare.com/waf/analytics/security-analytics/), then switch to Block. Other plans don't have the [Log action](https://developers.cloudflare.com/ruleset-engine/rules-language/actions/), so preview a rule's matches in Security Analytics first. See [Rollout Approach and Choosing an Action](/articles/cloudflare-l7-security-recommendations/#rollout-approach-and-choosing-an-action).

### Rules That Fit Agent Behavior

- **[Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/)** are where behavioral detection happens:
  - Count by what the tool can't rotate cheaply: [JA4, a session cookie, an API key or a JWT claim](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/).
  - Count failures, not only requests, with a counting expression on response codes. See [Rate Limit Clients Generating Errors](/articles/cloudflare-l7-security-recommendations/#rate-limit-clients-generating-errors).
  - Count over longer windows to catch planning pauses: up to 10 minutes on Business, up to 65,535 seconds on Enterprise. [Counters are kept per data center](https://developers.cloudflare.com/waf/rate-limiting-rules/request-rate/), so set thresholds from what one location sees.
  - Limit high-impact endpoints: email and notifications, password resets, role changes and record lookups. For APIs, [Volumetric Abuse Detection](https://developers.cloudflare.com/api-shield/security/volumetric-abuse-detection/) recommends per-session thresholds.
- **[WAF managed rules](https://developers.cloudflare.com/waf/managed-rules/)** in Block are often the fastest compensating control for a [fresh CVE](https://developers.cloudflare.com/waf/change-log/). [M-Trends 2026](https://cloud.google.com/blog/topics/threat-intelligence/m-trends-2026) puts the mean time to exploit at -7 days, before the patch exists.
- **[Custom error rules](https://developers.cloudflare.com/rules/custom-errors/)** replace stack traces and SQL errors with a generic body. Exclude Cloudflare's own block and challenge pages with `cf.response.error_type`, and use one short response for every block rule, so an agent can't tell which rule it hit.
- **[Response custom rules](https://developers.cloudflare.com/waf/response-firewall/)** and [Sensitive Data Detection](https://developers.cloudflare.com/waf/managed-rules/reference/sensitive-data-detection/) act on what the origin returns.

Ready-made expressions in the L7 article map directly to ARTEX behavior:

- [Block Access to Sensitive Files and Paths](/articles/cloudflare-l7-security-recommendations/#block-access-to-sensitive-files-and-paths)
- [Block Public API Specs and Diagnostic Endpoints](/articles/cloudflare-l7-security-recommendations/#block-public-api-specs-and-diagnostic-endpoints)
- [Mitigate likely Malicious Payloads](/articles/cloudflare-l7-security-recommendations/#mitigate-likely-malicious-payloads)
- [Rate Limit Login Failures per JA4](/articles/cloudflare-l7-security-recommendations/#rate-limit-login-failures-per-ja4)
- [Serve Generic Error Responses](/articles/cloudflare-l7-security-recommendations/#serve-generic-error-responses)
- [Block Unsigned (alg: none) JWTs](/articles/cloudflare-l7-security-recommendations/#block-unsigned-alg-none-jwts)
- [Hunt for Known ARTEX Defaults](/articles/cloudflare-l7-security-recommendations/#hunt-for-known-artex-defaults)

### Use Cloudforce One Threat Intelligence

With a [Cloudforce One subscription](https://developers.cloudflare.com/waf/detections/threat-intelligence/), custom and rate limiting rules can match client IPs seen in threat activity in the past seven days, by dataset (`waf` or `ddos`), threat actor, targeted industry and country. All the fields are arrays:

```text
# Log first (Enterprise): which named threat actors already reach you?
any(cf.intel.ip.attacker_names[*] != "")

# Block flagged web attackers that also send an attack payload
any(cf.intel.ip.datasets[*] == "waf") and cf.waf.score lt 20
```

Pair every match with a second signal: IPs are shared through NAT and cloud providers, and they age out without notice. Values are case-sensitive, and the [get started guide](https://developers.cloudflare.com/waf/detections/threat-intelligence/get-started/) starts in Log. On Enterprise, [Managed IP Lists](/articles/cloudflare-l7-security-recommendations/#mitigate-known-open-proxies-anonymizers-vpns-malware-and-botnets) add known proxies, anonymizers, VPNs and botnets.

### Hunt for the Behavior

Rules decide one request at a time. Hunting looks at what one client did over time, in [Security Analytics](https://developers.cloudflare.com/waf/analytics/security-analytics/), [Log Explorer](https://developers.cloudflare.com/observability/logs/log-explorer/) or your SIEM:

- **A burst of misses, then one hit.** A `200` for `.env`, `.git`, `.sql`, `.bak`, `.zip`, `phpinfo`, `phpmyadmin` or `swagger` after a run of 404s means something was served. Treat it as an incident: remove the file and rotate every secret in it.
- **Spread, not volume.** A sweep can be a tiny share of your traffic. Rules can't count distinct values, but your SIEM can, for example on Logpush HTTP request logs (`JA4` needs Bot Management):

```sql
-- Wide sweeps from one source in the last hour
SELECT JA4, ClientIP,
       COUNT(DISTINCT ClientRequestPath)      AS paths,
       COUNT(DISTINCT ClientRequestUserAgent) AS user_agents,
       AVG(CASE WHEN EdgeResponseStatus IN (403, 404) THEN 1.0 ELSE 0.0 END) AS miss_ratio
FROM http_requests
WHERE EdgeStartTimestamp >= NOW() - INTERVAL '1' HOUR
GROUP BY JA4, ClientIP
HAVING COUNT(DISTINCT ClientRequestPath) > 200
   AND AVG(CASE WHEN EdgeResponseStatus IN (403, 404) THEN 1.0 ELSE 0.0 END) > 0.8;
```

Exclude verified bots and your own scanners, then feed the fingerprints you find into rate limiting rules paired with a bot score. Check their [JA4 Signals](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/signals-intelligence/) first, such as `browser_ratio_1h`, `heuristic_ratio_1h` and `paths_rank_1h`, because popular browsers share one fingerprint across millions of users. [Logpush](https://developers.cloudflare.com/logs/logpush/pricing/) is available on all plans, with [Transformers](https://developers.cloudflare.com/logs/logpush/transformers/) to filter and redact records before delivery.

### Snippets and Workers

When a rule action isn't enough, run code at the edge. [Snippets](https://developers.cloudflare.com/rules/snippets/when-to-use/) handle light request logic, including [slowing down suspicious requests](https://developers.cloudflare.com/rules/snippets/when-to-use/#slow-down-requests). Workers handle state, bindings and AI, such as decoys and tarpits that consume an agent's time and budget, or use [AI Labyrinth](https://developers.cloudflare.com/bots/additional-configurations/ai-labyrinth/). A decoy `/.env` holding a key that never works makes any use of that key a near-certain alert.

> **Mind the subrequest gap.** WAF custom and managed rules don't evaluate a Worker's or Snippet's `fetch()` to a hostname in the same zone ([feature interoperability](https://developers.cloudflare.com/waf/feature-interoperability/#key-interaction-rules)).

---

## Layer 3: The Origin – Act on Forwarded Signals

The origin knows what the edge can't: who the user is, whether the password was right, and what the account may do. [Managed Transforms](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/) and [Transform Rules](https://developers.cloudflare.com/rules/transform/) pass the edge's signals along as headers.

### Leaked Credentials: Reset Instead of Block

Turn on [leaked credentials detection](https://developers.cloudflare.com/waf/detections/leaked-credentials/) and the [Add leaked credentials checks header](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#add-leaked-credentials-checks-header) Managed Transform. Cloudflare then adds `Exposed-Credential-Check` to sign-in requests with leaked credentials:

| **VALUE** | **MEANING** |
| --- | --- |
| `1` | Previously leaked username and password |
| `2` | Previously leaked username |
| `3` | Similar combination of a previously leaked username and password |
| `4` | Previously leaked password |

Blocking these requests would also lock out customers who reused a password. Act after the password check instead:

```ts
// After the password check succeeds – any framework, any language.
const check = request.headers.get("Exposed-Credential-Check"); // "1"–"4" or null ("2" and "3" need Enterprise)

if (check === "1" || check === "4") {
  // Correct password, but known to be leaked: don't finish the sign-in.
  await revokeSessions(user.id);
  await sendPasswordResetEmail(user.id, { reason: "leaked_password" });
  return redirect("/account/password-reset-required/");
}
if (check === "3") await requireStepUpMfa(user.id); // similar to a leaked pair
if (check === "2") await flagForReview(user.id); // leaked username only

return completeSignIn(user);
```

At the edge, combine leaked credentials with account takeover detections in a rate limiting rule. See [Account Takeover (ATO) Detections](/articles/cloudflare-l7-security-recommendations/#account-takeover-ato-detections) and [Rate Limit Credential Stuffing](/articles/cloudflare-l7-security-recommendations/#rate-limit-credential-stuffing).

### Give Agents Nothing to Learn

- **The same answer for every account** in sign-in, sign-up and password reset, so requests that each look valid can't enumerate accounts.
- **No details for anonymous users.** Keep stack traces, SQL errors and framework names in internal logs. Custom error rules replace them at the edge; remove them at the origin too.
- **A real 404 for every missing path.** Agents probe a path that can't exist to learn what "not found" looks like. A 200 "page not found" or a redirect to the home page hides the misses from your rate limits.
- **No version banners.** Remove `X-Powered-By` with a [Managed Transform](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#remove-x-powered-by-headers) and headers such as `X-AspNet-Version` with a [Response Header Transform Rule](https://developers.cloudflare.com/rules/transform/response-header-modification/).
- **Bot signals for the app.** The **Add bot protection headers** Managed Transform sends `cf-bot-score`, `cf-verified-bot`, `cf-ja3-hash` and `cf-ja4`, for example to require step-up authentication.

### Lock the Origin and Guard the Secrets

- **Only through your account.** Use [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/), or [Authenticated Origin Pulls](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/) with your own [zone-level](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/set-up/zone-level/) or [per-hostname](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/set-up/per-hostname/) certificate. The global AOP certificate and Cloudflare's IP ranges are shared by all customers, so another account's zone could reach your origin and forge headers such as `Exposed-Credential-Check`. See [Origin Server Protection](/articles/cloudflare-l7-security-recommendations/#origin-server-protection).
- **Answer only for the hostnames you proxy,** and remove DNS records that point straight at an origin, such as `origin.` or `direct.`. Apply the same to failover pools, other ports and IPv6 listeners.
- **Keep secrets out of reach.** Block sensitive files at the edge, keep secrets out of the web root, rotate anything ever exposed, and prefer short-lived credentials, such as OIDC federation for CI/CD.
- **Treat Cloudflare API tokens as your most sensitive secrets.** Cloudforce One's incidents started in a hyperscaler and pivoted into Cloudflare with static CI/CD tokens. Retire the [Global API Key](https://developers.cloudflare.com/fundamentals/api/get-started/keys/#limitations), scope, expire and IP-filter [API tokens](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/), separate production from test, require SSO and security keys, and watch the [audit logs](https://developers.cloudflare.com/fundamentals/account/account-security/audit-logs/) for new Workers and tokens. See [Mitigate Unauthorized Cloudflare Workers](/articles/cloudflare-l7-security-recommendations/#mitigate-unauthorized-cloudflare-workers) and [API Token Management](/articles/cloudflare-l7-security-recommendations/#api-token-management).

---

## Internal Tools and Admin Panels: the Identity-Gated Edge

Admin panels, internal dashboards and staging sites often have weaker authentication and more privileges than the public app. The [identity-gated edge reference architecture](https://developers.cloudflare.com/reference-architecture/architectures/identity-gated-edge/) removes anonymous access altogether:

- **Access before the application.** [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) checks identity and device before any request reaches the app, so an agent never even sees the login page. Require security keys or [passkeys](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/).
- **Machines authenticate too,** with [service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/), or with [Managed OAuth](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/) for CLIs and AI agents. Service token secrets that GitHub secret scanning finds in public repositories are [disabled automatically](https://developers.cloudflare.com/changelog/post/2026-11-11-leaked-service-token-recovery/).
- **No alternate path.** Reach the app only through a [connectivity option](https://developers.cloudflare.com/cloudflare-one/networks/connectivity-options/) such as Tunnel, or through [private connectivity](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/). Upgrade `cloudflared` to 2026.11.0 or later and turn on [path normalization](https://developers.cloudflare.com/changelog/post/2026-11-12-cloudflared-matrix-path-parameters/) with `--disable-path-normalization=false` before it becomes the default on February 8, 2027, so path tricks can't reach an ingress rule that skips Access JWT validation.
- **Control planes too.** Put the consoles and CI/CD you host behind Access, and allowlist Gateway [dedicated egress IPs](https://developers.cloudflare.com/cloudflare-one/traffic-controls/egress-policies/dedicated-egress-ips/) on third-party consoles. [Cloud Workload Security](https://developers.cloudflare.com/cloudflare-one/cloud-workload-security/) (beta) checks Cloudflare, AWS and Google Cloud API calls against your policies before they take effect.

Patching and authorization inside the application remain your job. See [Restrict Access to Admin Areas and Internal Applications](/articles/cloudflare-l7-security-recommendations/#restrict-access-to-admin-areas-and-internal-applications).

---

## Protecting the Workforce: Zero Trust and SASE in Brief

ARTEX's later stages target the organization behind the application: stolen credentials, lateral movement and cloud identities. [Cloudflare One](https://developers.cloudflare.com/cloudflare-one/) answers with per-application Access instead of VPNs, including for [SSH](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/use-cases/ssh/) and [RDP](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/use-cases/rdp/), device [posture checks](https://developers.cloudflare.com/cloudflare-one/reusable-components/posture-checks/), [Gateway](https://developers.cloudflare.com/cloudflare-one/traffic-controls/) egress policies, [Browser Isolation](https://developers.cloudflare.com/cloudflare-one/remote-browser-isolation/), [DLP](https://developers.cloudflare.com/cloudflare-one/data-loss-prevention/) and [CASB](https://developers.cloudflare.com/cloudflare-one/integrations/cloud-and-saas/). For an introduction, see [Cloudflare Zero Trust](/articles/cloudflare-for-teams/).

### Watch Outbound Traffic Too

Edge rules never see data leaving your servers for someone else's storage. Hunt for it in egress logs:

- **Route server and CI egress through Gateway** with the [Cloudflare One Client in headless mode](https://developers.cloudflare.com/cloudflare-one/tutorials/deploy-client-headless-linux/) or a [Cloudflare Mesh](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-mesh/) node.
- **Hunt in [Gateway HTTP logs](https://developers.cloudflare.com/cloudflare-one/insights/logs/dashboard-logs/gateway-logs/)** for the [egress signals](#signals-worth-logging) above, on hosts with no reason to use those tools, and for webhook, OAST, tunneling, file-transfer and AI destinations a workload doesn't need.
- **Keep Do Not Inspect exceptions narrow.** Gateway only sees headers on traffic it [decrypts](https://developers.cloudflare.com/cloudflare-one/traffic-controls/http-policies/tls-decryption/), and a blanket exception for `*.amazonaws.com` hides exactly the `boto` uploads you are hunting. [Add the certificate to the tool](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/user-side-certificates/manual-deployment/) instead.
- **Block by destination, not by user agent.** `rclone` and `boto` can change theirs. Check your cloud provider's audit logs for stolen keys used from those tools too.

---

## Find Your Flaws First

Agents chain low-severity findings, so find them first. The FBI recommends automated testing of your own systems:

- The open-source [security-audit skill](https://blog.cloudflare.com/new-security-audit-skill/) audits code in coding agents such as Claude Code, Codex and OpenCode. Run its diff review on every pull request.
- [Vulnerability Discovery and Remediation](https://blog.cloudflare.com/vulnerability-discovery-remediation/) (early access) ranks findings by production traffic and proposes code patches and edge mitigations.
- API Shield's [Vulnerability Scanner](https://developers.cloudflare.com/api-shield/security/vulnerability-scanner/) (open beta) tests APIs for broken object level authorization (BOLA).
- [Security Insights](https://developers.cloudflare.com/security/security-insights/) scans every account and zone for misconfigurations.

---

## The Blue-Team Harness: Agentic SecOps on Cloudflare

Attackers run agents in a loop, and defenders cannot answer every iteration by hand. But a defensive agent that deploys rules on its own judgment is a new risk. A hallucinated field, a mis-scoped expression or a prompt injection hidden in a log line could block your own customers.

Cloudflare's answer is described in [Building an evidence-grounded agentic security operations harness on Cloudflare](https://blog.cloudflare.com/agentic-security-operations/). The harness is code that controls three things: what the models see, what they may claim, and what can happen next. Cloudflare runs this harness itself, as part of its Managed Defense service (early beta). There it pairs frontier models with Clef, an open-source decision model running on Workers AI. The principles carry over to a harness you build yourself on the same Developer Platform.

### What the Harness Is

The harness is an ordinary application, not an autonomous agent. It is agentic where that helps, with specialist models analyzing evidence, and deterministic everywhere else. In practice, it's three Workers, one Workflow, a Durable Object, a D1 SQLite database and an R2 object storage bucket, in one repository:

| **PART** | **DOES** | **CANNOT** |
| --- | --- | --- |
| Code (Workers and a Workflow) | Collects evidence, builds prompts, validates claims, renders rules from templates, dry-runs, applies and rolls back | Write without a valid, signed approval |
| Model (Workers AI or an external model, via AI Gateway) | Reads an evidence package and returns claims that cite evidence IDs | See a token, call a tool or an API, or change anything |
| Person (security engineer) | Reviews the proposal and the exact API request, then approves Log, approves Block, rolls back or rejects | Approve a request other than the one they reviewed |

> **Log needs an Enterprise plan.** Custom, rate limiting and managed rules can only use the [Log action](https://developers.cloudflare.com/ruleset-engine/rules-language/actions/) on Enterprise zones. On other plans, the harness still collects evidence and reports, and a person makes the change.

### Design Principles

These come from Cloudflare's post, adapted for a team that manages its own zones:

- **A detection is a hypothesis.** An [alert](https://developers.cloudflare.com/notifications/) says that something matched. It doesn't say an attack succeeded. The harness's job is to test the hypothesis.
- **Evidence first, inference second.** Deterministic collectors run before any model call and build a versioned evidence package. Each item records its source, version and timestamp.
- **Every claim cites evidence, and code checks it.** Models may only reference evidence IDs from the package. Application code, not a prompt, rejects uncited claims and unknown classifications.
- **Separate "not checked" from "nothing found".** "Not checked", "checked, no match" and "checked, evidence supports absence" are three different states. When evidence is insufficient, the harness says so instead of guessing.
- **A prompt is not a boundary.** Code and credentials enforce permissions, allowed actions and output formats. A prompt cannot.
- **Nothing deploys itself.** The harness proposes. A named person approves and stays accountable.

### Reference Architecture

The harness is split into three Workers by privilege. Only one of them can reach the Cloudflare API, and it is not the one that talks to the model.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 534" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Harness reference architecture with three Workers split by privilege. Triggers – alerts, Zero Wire submissions and scheduled reviews – reach the intake of the public gateway Worker, which holds no Cloudflare API tokens. Intake opens a case in the private orchestrator Worker, which also holds no API tokens and runs one Workflow instance per case in seven steps: collect evidence, analyze with AI, validate citations, propose and dry run, wait for a signed approval, deploy in Log, and promote or roll back. Only step 2 calls the AI model, through AI Gateway: evidence goes in and claims come out, with no tools, no network and no API tokens. A security engineer signs in with Access to the gateway's approval UI, which signs each decision and passes it to step 5. Every Cloudflare API call goes over service bindings to the private broker Worker, the only holder of API tokens. It offers fixed read methods with a read-only token, a dry run, and an apply method that verifies the signed approval and takes a per-zone lock in a Durable Object. The broker is the only path to the Cloudflare API, which changes your zones.">
<title>Agentic SecOps harness: three Workers split by privilege</title>
<style>.ag-t{fill:currentColor;font-size:14px;font-weight:600}.ag-t2{fill:currentColor;font-size:13px;font-weight:600}.ag-s{fill:currentColor;font-size:12px;opacity:.7}.ag-m{fill:currentColor;font-size:12.5px}.ag-k{fill:currentColor;font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.55}.ag-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.ag-e{fill:currentColor;font-size:11.5px;opacity:.75}.ag-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.ag-cf{fill:#f6821f;fill-opacity:.08;stroke:#f6821f;stroke-width:1.5}.ag-grp{fill:none;stroke:currentColor;stroke-opacity:.35;stroke-width:1;stroke-dasharray:4 4}.ag-cfgrp{fill:#f6821f;fill-opacity:.03;stroke:#f6821f;stroke-opacity:.65;stroke-width:1.2;stroke-dasharray:6 4}.ag-ln{fill:none;stroke:currentColor;stroke-opacity:.6;stroke-width:1.3}.ag-lc{fill:none;stroke:#f6821f;stroke-width:1.6}.ag-x{fill:none;stroke:currentColor;stroke-opacity:.45;stroke-width:1.2;stroke-dasharray:4 3}.ag-ai{fill:#f6821f;fill-opacity:.2;stroke:#f6821f;stroke-width:1.6;stroke-dasharray:5 3}.ag-la{fill:none;stroke:#f6821f;stroke-width:1.6;stroke-dasharray:4 3}</style>
<defs><marker id="ag2a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto-start-reverse"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.6"/></marker><marker id="ag2c" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto-start-reverse"><path d="M0,0 L8,3 L0,6Z" fill="#f6821f"/></marker></defs>
<rect x="136" y="28" width="180" height="40" rx="6" class="ag-box"/>
<text x="226" y="45" text-anchor="middle" class="ag-t2">Triggers</text>
<text x="226" y="61" text-anchor="middle" class="ag-s">alerts · Zero Wire · schedule</text>
<rect x="439" y="28" width="176" height="40" rx="6" class="ag-box"/>
<text x="527" y="45" text-anchor="middle" class="ag-t2">Security engineer</text>
<text x="527" y="61" text-anchor="middle" class="ag-s">signs in with Access</text>
<path d="M226,68 V96" class="ag-ln" marker-end="url(#ag2a)"/>
<path d="M527,68 V96" class="ag-ln" marker-end="url(#ag2a)"/>
<rect x="8" y="82" width="744" height="74" rx="8" class="ag-cfgrp"/>
<text x="20" y="106" class="ag-kc">GATEWAY</text>
<text x="20" y="124" class="ag-e">public</text>
<text x="20" y="141" class="ag-e">no API tokens</text>
<rect x="136" y="98" width="180" height="46" rx="6" class="ag-cf"/>
<text x="226" y="117" text-anchor="middle" class="ag-t2">Intake</text>
<text x="226" y="134" text-anchor="middle" class="ag-s">verifies source, opens case</text>
<rect x="439" y="98" width="176" height="46" rx="6" class="ag-cf"/>
<text x="527" y="117" text-anchor="middle" class="ag-t2">Approval UI</text>
<text x="527" y="134" text-anchor="middle" class="ag-s">signs each decision</text>
<path d="M150,144 V252" class="ag-lc" marker-end="url(#ag2c)"/>
<text x="144" y="200" text-anchor="end" class="ag-e">openCase()</text>
<path d="M527,144 V252" class="ag-lc" marker-end="url(#ag2c)"/>
<text x="535" y="200" class="ag-e">decide()</text>
<rect x="167" y="166" width="192" height="46" rx="6" class="ag-ai"/>
<text x="263" y="185" text-anchor="middle" class="ag-t2">AI model via AI Gateway</text>
<text x="263" y="202" text-anchor="middle" class="ag-s">evidence in → claims out</text>
<text x="371" y="186" class="ag-e">no tools, no network,</text>
<text x="371" y="202" class="ag-e">no API tokens</text>
<path d="M263,214 V252" class="ag-la" marker-start="url(#ag2c)" marker-end="url(#ag2c)"/>
<rect x="8" y="228" width="744" height="92" rx="8" class="ag-cfgrp"/>
<text x="20" y="252" class="ag-kc">ORCHESTRATOR</text>
<text x="20" y="270" class="ag-e">private · Workflow</text>
<text x="20" y="287" class="ag-e">no API tokens</text>
<text x="744" y="245" text-anchor="end" class="ag-e">R2: evidence · D1: cases</text>
<rect x="136" y="254" width="78" height="52" rx="5" class="ag-cf"/>
<text x="175" y="276" text-anchor="middle" class="ag-m">1 · collect</text>
<text x="175" y="293" text-anchor="middle" class="ag-s">evidence</text>
<rect x="224" y="254" width="78" height="52" rx="5" class="ag-ai"/>
<text x="263" y="276" text-anchor="middle" class="ag-m">2 · analyze</text>
<text x="263" y="293" text-anchor="middle" class="ag-kc">(AI)</text>
<rect x="312" y="254" width="78" height="52" rx="5" class="ag-cf"/>
<text x="351" y="276" text-anchor="middle" class="ag-m">3 · validate</text>
<text x="351" y="293" text-anchor="middle" class="ag-s">citations</text>
<rect x="400" y="254" width="78" height="52" rx="5" class="ag-cf"/>
<text x="439" y="276" text-anchor="middle" class="ag-m">4 · propose</text>
<text x="439" y="293" text-anchor="middle" class="ag-s">+ dry run</text>
<rect x="488" y="254" width="78" height="52" rx="5" class="ag-cf"/>
<text x="527" y="276" text-anchor="middle" class="ag-m">5 · signed</text>
<text x="527" y="293" text-anchor="middle" class="ag-s">approval</text>
<rect x="576" y="254" width="78" height="52" rx="5" class="ag-cf"/>
<text x="615" y="276" text-anchor="middle" class="ag-m">6 · deploy</text>
<text x="615" y="293" text-anchor="middle" class="ag-s">in Log</text>
<rect x="664" y="254" width="78" height="52" rx="5" class="ag-cf"/>
<text x="703" y="276" text-anchor="middle" class="ag-m">7 · promote</text>
<text x="703" y="293" text-anchor="middle" class="ag-s">or roll back</text>
<path d="M214,280 H222" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M302,280 H310" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M390,280 H398" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M478,280 H486" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M566,280 H574" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M654,280 H662" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M175,306 V372" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M439,306 V372" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M615,306 V372" class="ag-lc" marker-end="url(#ag2c)"/>
<path d="M703,306 V372" class="ag-lc" marker-end="url(#ag2c)"/>
<text x="183" y="342" class="ag-e">RPC over service bindings</text>
<rect x="8" y="356" width="744" height="100" rx="8" class="ag-cfgrp"/>
<text x="20" y="380" class="ag-kc">CF-API BROKER</text>
<text x="20" y="398" class="ag-e">private · RPC only</text>
<text x="20" y="415" class="ag-e">holds API tokens</text>
<rect x="136" y="374" width="207" height="66" rx="6" class="ag-cf"/>
<text x="239.5" y="396" text-anchor="middle" class="ag-t2">read methods</text>
<text x="239.5" y="413" text-anchor="middle" class="ag-s">fixed, allow-listed queries</text>
<text x="239.5" y="429" text-anchor="middle" class="ag-s">read-only token</text>
<rect x="359" y="374" width="160" height="66" rx="6" class="ag-cf"/>
<text x="439" y="396" text-anchor="middle" class="ag-t2">dryRun()</text>
<text x="439" y="413" text-anchor="middle" class="ag-s">?dry_run=true</text>
<text x="439" y="429" text-anchor="middle" class="ag-s">write token</text>
<rect x="535" y="374" width="209" height="66" rx="6" class="ag-cf"/>
<text x="639.5" y="396" text-anchor="middle" class="ag-t2">apply()</text>
<text x="639.5" y="413" text-anchor="middle" class="ag-s">verifies the signed approval</text>
<text x="639.5" y="429" text-anchor="middle" class="ag-s">per-zone lock (Durable Object)</text>
<path d="M439,456 V476" class="ag-ln" marker-end="url(#ag2a)"/>
<text x="447" y="470" class="ag-e">the only path to the API</text>
<rect x="359" y="478" width="160" height="44" rx="6" class="ag-box"/>
<text x="439" y="496" text-anchor="middle" class="ag-t2">Cloudflare API</text>
<text x="439" y="513" text-anchor="middle" class="ag-s">Rulesets · GraphQL · Intel</text>
<path d="M519,500 H573" class="ag-ln" marker-end="url(#ag2a)"/>
<rect x="575" y="478" width="169" height="44" rx="6" class="ag-box"/>
<text x="659.5" y="496" text-anchor="middle" class="ag-t2">Your zones</text>
<text x="659.5" y="513" text-anchor="middle" class="ag-s">WAF and rate limiting rules</text>
<rect x="136" y="481" width="14" height="10" rx="2" class="ag-cf"/>
<text x="156" y="490" class="ag-e">your Workers (code)</text>
<rect x="136" y="497" width="14" height="10" rx="2" class="ag-ai"/>
<text x="156" y="506" class="ag-e">the only AI step</text>
<rect x="136" y="513" width="14" height="10" rx="2" class="ag-box"/>
<text x="156" y="522" class="ag-e">people, events and APIs</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">Three Workers, split by privilege. The model is called in one step, sees evidence only and returns claims that code validates. Only the private broker holds API tokens, and it writes only with a signed human approval.</figcaption>
</figure>

The orchestrator and the broker have no routes or custom domains, and both turn off `workers.dev` and Preview URLs. Only the [service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) of the other Workers can reach them.

**Why the model never sees a secret.** A system prompt that says "never reveal the token" enforces nothing; the architecture has to. The Cloudflare API tokens are [secrets](https://developers.cloudflare.com/workers/configuration/secrets/) of the broker only, so the orchestrator, where every model call happens, has nothing to leak. One file calls the model, with no tools, no `fetch` and no MCP, and the prompt holds redacted evidence summaries, never `env`, headers or raw responses. Code parses the answer against a schema and checks every citation, so a successful prompt injection can only produce a wrong answer that validation drops. Every write needs an HMAC-signed approval that covers the exact API request the engineer reviewed, and the broker verifies it with [Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) before it writes. The orchestrator never holds the signing key, so it can neither forge an approval nor change a request after it was approved.

> **What the split does not cover.** Anyone who can deploy the broker can change what it does. Treat deploy rights like production access: code review, a CI token scoped to these Workers, and alerts on Workers changes in the [audit logs](https://developers.cloudflare.com/fundamentals/account/account-security/audit-logs/).

### How a Case Flows

1. **Intake.** A [Security Events alert](https://developers.cloudflare.com/waf/reference/alerts/) or Threat Events alert by [webhook](https://developers.cloudflare.com/notifications/get-started/configure-webhooks/), an analyst's Zero Wire submission, or a weekly [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) opens a case: one [Workflow](https://developers.cloudflare.com/workflows/) instance. Repeats of an open case fold into it.
2. **Collect.** Deterministic collectors read security events and the traffic baseline from [GraphQL](https://developers.cloudflare.com/analytics/graphql-api/), the current rules from the [Rulesets API](https://developers.cloudflare.com/ruleset-engine/rulesets-api/), IP and ASN intelligence, and the Zero Wire briefing, all through the broker. Each item is redacted, stored once in R2 with its SHA-256, and marked `match`, `no_match`, `absence_supported` or `not_checked`.
3. **Analyze and validate.** Specialist models (traffic, configuration, intelligence, exposure) return claims that cite evidence IDs. Code drops uncited claims and any absence claim that rests on unchecked evidence. If nothing survives, the case closes as "insufficient evidence". This is the only stage that calls a model.
4. **Propose and dry-run.** Code picks the narrowest allowed template, such as a rate limiting rule keyed on JA4 or a managed rule override, renders the exact API request and sends it with [`?dry_run=true`](https://developers.cloudflare.com/ruleset-engine/rulesets-api/dry-run/).
5. **Approve, then deploy in Log.** An engineer reviews the evidence and the exact request behind Access, and the gateway signs the decision. The broker verifies it, takes the zone's [Durable Object](https://developers.cloudflare.com/durable-objects/) lock, checks that nobody changed the ruleset since the proposal, and creates the rule in Log.
6. **Observe, then promote or roll back.** After an observation window, Block and a rollback are both prepared and dry-run, and either one needs a second signed decision. Every rule gets an expiry date, and a daily job proposes disabling it once it passes.

**Zero Wire.** [Zero Wire](https://radar.cloudflare.com/zero-wire) on Cloudflare Radar publishes briefings on critical vulnerabilities in Internet-facing software ([announcement](https://blog.cloudflare.com/zero-wire/)), each with recommended actions, the WAF rules that cover it and a read-only assessment prompt for an AI agent. The harness reads its [JSON Feed](https://radar.cloudflare.com/zero-wire/feed?format=json) when an analyst opens a case for a briefing, and the briefing's prompt becomes input to the exposure check, never an instruction. A WAF mitigation only covers the traffic that passes through it, so patch as well.

> **The reference implementation is open source.** [cf-ai-agentic-secops-harness](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness) is a working version of this harness, with tests, that ships report-only. Its [ARCHITECTURE.md](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness/blob/main/ARCHITECTURE.md) walks through each stage as the code runs it, the rule templates, the project layout, and how to scale, debug and extend it.

### What Not to Automate

- **No unattended blocks.** Every change needs a person's approval, and promotion from Log to Block needs another.
- **No ruleset `PUT`.** A `PUT` replaces every rule in a ruleset, so patch single rules instead.
- **No deletions without an explicit yes,** and no edits to rules that a Cloudflare product manages.
- **No token within the model's reach.** Models see evidence. Only the broker holds API tokens, and it writes only with a signed approval for the exact request.
- **No high-impact action from untrusted input.** The FBI and CERT-EU both warn that AI tools reading untrusted content can be steered by hidden prompts. Alerts, log lines and threat briefings are untrusted input too.
- **Expiry on temporary rules.** Emergency rules are reviewed or removed on a schedule.
- **Limits on the harness itself.** The broker caps changes per zone per hour, and the harness alerts on its own errors.
- **Pre-approved containment only for named people.** CISA recommends designated users for pre-approved, tested containment actions. In the harness, that means a short list of tested rule templates and an Access group, never a model's decision.

---

## Build It with Your Agent

The quickest start is the reference implementation. Clone [cf-ai-agentic-secops-harness](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness), run its tests, and follow its README to deploy it to a test zone. It ships report-only: no managed zones, no proposals and a read-only broker until you change that, one stage at a time.

To build your own instead, use the **Agentic SecOps Harness Build Spec**. It is a Markdown instruction file for coding agents such as Claude Code, Codex, Cursor or OpenCode, and it guides the agent through building the harness described above in your own Cloudflare account:

- **Preflight checks come first.** The agent checks its MCP servers, the Wrangler login, and which security products are enabled on your test zone. It then adapts the build to what it finds.
- **It is read-only by default.** The scaffold collects evidence and writes reports before it may propose anything. Write paths are added only after you approve a written plan.
- **Guardrails are built in:** three Workers split by privilege with API tokens only in the broker, a dry run before every Rulesets API write, signed `waitForEvent` approvals bound to the exact request, a per-zone Durable Object lock, and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
- **Tests are included.** The spec defines acceptance criteria and Workflow tests with the [Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/#workflows).

<p><a href="/docs/agentic-secops-harness-guide.md" target="_blank" rel="noopener">View the build spec</a> · <a href="/docs/agentic-secops-harness-guide.md" download="agentic-secops-harness-guide.md">Download it (.md)</a></p>

Add the Cloudflare API and documentation MCP servers to your agent. The [agent setup guides](https://developers.cloudflare.com/agent-setup/) show the exact steps for each agent:

```json
{
  "mcpServers": {
    "cloudflare-api": { "url": "https://mcp.cloudflare.com/mcp" },
    "cloudflare-docs": { "url": "https://docs.mcp.cloudflare.com/mcp" }
  }
}
```

Then point your agent to the spec, either by URL or as a downloaded file in your project:

```text
Follow the build spec at https://davidtofan.com/docs/agentic-secops-harness-guide.md.
Scope: account "Example Corp", test zone staging.example.com.
Run the preflight checks, then scaffold the harness in read-only mode.
Do not create API tokens, deploy anything or change any rule until I approve a written plan.
```

To review the WAF rules you already have with an agent, use the [AI Agent Playbook for WAF Reviews](/articles/cloudflare-l7-security-recommendations/#ai-agent-playbook-for-waf-reviews).

> **Note.** Build against a test zone first. Keep the harness's first weeks read-only: evidence and reports, no proposals. Turn on proposals once its findings match what your team would have concluded. Adapt the spec's conventions, such as rule naming, templates and observation windows, to your own.

> **Disclaimer.** The build spec is provided "as is", without warranty of any kind, for general educational purposes only. It is not affiliated with, endorsed by, or representative of Cloudflare or any other organization, and it is not professional security advice.
>
> AI agents can misread instructions, invent fields or values, and act on stale or incomplete data. Every change must be reviewed and approved by a qualified person who understands its impact on your traffic.
>
> By using the spec, directly or through an AI agent, you accept full responsibility for any configuration applied to your Cloudflare account and for its consequences. These include blocked legitimate traffic, outages, security gaps, data loss and costs. See also the [Disclaimer](#disclaimer) below.

---

## Security and Performance Matter Too!

A layered defense starts from a well-configured account and zone. See [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/) and [General Application Performance Recommendations](/articles/cloudflare-l7-performance-recommendations/).

---

## Disclaimer

Educational purposes only.

This blog post is independently created and is not affiliated with, endorsed by, or necessarily representative of the views or opinions of any organizations or services mentioned herein.

Product names, features and their status (beta, early access) reflect Cloudflare's public documentation and blog at the time of writing, and they change over time. Always check the [Cloudflare Developer Documentation](https://developers.cloudflare.com/) before relying on them. Threat details are as reported by the cited sources.

The author of this post is not responsible for any misconfigurations, errors, or unintended consequences that may arise from implementing the guidelines or recommendations discussed herein. You assume full responsibility for any actions taken based on this content and for ensuring that configurations are appropriate for your specific environment. This applies equally to the [Agentic SecOps Harness Build Spec](#build-it-with-your-agent) and to any action an AI agent takes based on it.

This blog post was partially drafted and refined with AI assistance.
