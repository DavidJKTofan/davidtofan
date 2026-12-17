---
title: "Defending Against Agentic AI Attacks with Cloudflare"
date: 2026-12-05
modified: 2026-12-17
description: "How a layered Cloudflare architecture and an evidence-grounded agentic SecOps harness help blue teams defend against ARTEX-style AI attacks."
tags: ["application security", "artificial intelligence", "zero trust", "cloudflare"]
type: "article"
---

In November 2026, four reports landed within days of each other:

- The FBI released a [FLASH on the ARTEX autonomous penetration testing framework](https://www.ic3.gov/CSA/2026/261113.pdf) (FLASH-20261113-001), with indicators, observed attack characteristics and recommendations.
- Microsoft Threat Intelligence published [what defenders need to know about ARTEX](https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/), an open-source agentic AI framework now used by state-sponsored and financially motivated threat actors.
- CISA issued an alert on [defending against agentic offensive frameworks (AOFs)](https://www.cisa.gov/news-events/alerts/2026/11/30/defending-against-malicious-use-agentic-offensive-frameworks) such as ARTEX, Cairn, PentAGI, HexStrike and Cyber Strike AI.
- Cloudflare's Cloudforce One described how [AI penetration testing orchestrators](https://blog.cloudflare.com/adapting-to-ai-penetration-testing-orchestrators/) are already scanning Cloudflare customers at scale.

A month earlier, Google Threat Intelligence Group (GTIG) and Mandiant had documented the first intrusions in [ARTEX and Friends: Enter Agentic Offensive Frameworks](https://cloud.google.com/blog/topics/threat-intelligence/artex-and-friends-enter-agentic-offensive-frameworks), and Microsoft had tied ARTEX to a [supply chain compromise of a ConnectWise application](https://www.microsoft.com/en-us/security/blog/2026/10/21/storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise/).

In December, the FBI followed up with a [Public Service Announcement](https://www.ic3.gov/PSA/2026/PSA261205) (I-120526-PSA) on updated tactics and indicators. [CERT-EU](https://cert.europa.eu/blog/close-the-doors-before-the-break) reported that since October it has responded to a growing number of incidents across the EU institutions, bodies and agencies it protects in which AI drove the attack.

The reports agree on a reassuring point: these frameworks bring no new attack techniques. ARTEX chains the reconnaissance, injection, credential and lateral-movement techniques defenders already know. What changes is tempo and _creativity_. In Microsoft's words, _"the most reliable and durable signal of ARTEX activity is behavioral"_ – many varied requests in a short time, retries of the same technique, and next-stage actions at machine speed.

For a blue team, that changes two things:

- **Fundamentals have to be enforced everywhere.** That means reducing exposure, protecting credentials, requiring strong authentication and segmenting access. An agent will find the one place where they were only documented.
- **Defenders need automation of their own.** It has to be grounded in evidence, and a human still makes the decision.

This guide covers both, for Security Engineers who run applications behind Cloudflare:

- **A layered model.** It runs from the client, through Cloudflare's network, to the origin. It starts by telling browsers apart from APIs and mobile apps, adds identity-gated access for internal tools, and ends with a short section on protecting the workforce.
- **An evidence-grounded agentic SecOps harness.** It runs on Workers, Workflows and Durable Objects, and it turns alerts, [Zero Wire](https://radar.cloudflare.com/zero-wire) briefings and threat intelligence into WAF changes that are dry-run, approved by a person and rolled out in stages.

It deliberately doesn't repeat individual rule expressions. Those live in [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/), and this article links to the relevant sections throughout.

> **Using an AI agent?** Point it at the open-source [reference implementation](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness), or give it the _[Agentic SecOps Harness Build Spec](#build-it-with-your-agent)_ to build your own. With the spec, the agent scaffolds the harness in your own Cloudflare account, step by step, and stays read-only until you approve a plan.

---

## TL;DR

- **Same techniques, machine speed.** ARTEX and similar frameworks automate known attacks. The durable signal is behavior, not user agents or signatures.
- **Close the side doors first.** One skip rule or allowlist keyed on something the client controls, such as a User-Agent, turns off every layer behind it.
- **Know your clients first.** Browsers can run client-side checks with [Turnstile](https://developers.cloudflare.com/turnstile/) and [Precursor](https://developers.cloudflare.com/cloudflare-challenges/precursor/). Mobile apps and APIs prove themselves with attestation-backed JWTs, which [API Shield JWT Validation](https://developers.cloudflare.com/api-shield/security/jwt-validation/) checks at the edge.
- **Combine edge signals.** Bot score, JA4, WAF Attack Score, [attack signatures](https://blog.cloudflare.com/attack-signature-detection/), leaked credentials, account takeover detections, schema violations and Cloudforce One threat intelligence feed WAF custom, rate limiting, JWT, managed and response rules. [Snippets and Workers](https://developers.cloudflare.com/rules/snippets/when-to-use/) take over where rules end.
- **Give agents less to learn.** Keep API specs, source maps and diagnostic endpoints off the Internet, and replace detailed errors with generic ones. Agents read every response to plan the next request.
- **Let the origin act.** Forward signals such as `Exposed-Credential-Check` via [Transform Rules](https://developers.cloudflare.com/rules/transform/), so the application can force a password reset or require step-up authentication.
- **Gate internal tools by identity.** Admin panels belong behind [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/), so anonymous traffic never reaches their login page.
- **Automate the defense, keep a human in charge.** A harness on Workers, Workflows and Durable Objects collects evidence and proposes narrow changes. The AI model sees only evidence, and only a separate broker Worker holds API tokens. Each change is dry-run and needs a signed approval before it deploys in Log mode, which needs an Enterprise plan.
- **Start from working code.** The [reference implementation](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness) is open source and ships report-only. The [companion build spec](#build-it-with-your-agent) lets your coding agent build your own.

---

## Start with Four Moves

If you only have a few days, start here. Each move links to the section with the details.

1. **Close the side doors.** Audit skip rules, IP Access rules and allowlists. None should be keyed on a User-Agent. Each should be scoped to one host and path, log what it skips, and have an owner and an end date. See [Close the Side Doors First](#close-the-side-doors-first).
2. **Hide what shouldn't be public.** Put admin, staging and internal apps behind Access. Lock origins to your own account with Tunnel, or with Authenticated Origin Pulls using your own certificate. Block public API specs, source maps and diagnostic endpoints. See [Internal Tools and Admin Panels](#internal-tools-and-admin-panels-the-identity-gated-edge) and [Lock the Origin and Guard the Secrets](#lock-the-origin-and-guard-the-secrets).
3. **Protect public logins on signals.** Rate limit attempts with leaked credentials, pass the result to your application, and count failures by JA4 or session, not only by IP. See [Leaked Credentials: Reset Instead of Block](#leaked-credentials-reset-instead-of-block).
4. **Lock down tokens and add intelligence.** Retire the Global API Key. Scope, IP-restrict and expire API tokens. With a Cloudforce One subscription, use threat intelligence in WAF rules. See [Use Cloudforce One Threat Intelligence](#use-cloudforce-one-threat-intelligence).

> **Before a holiday or a long weekend.** CERT-EU warns that low-staffing periods favor attackers. Decide with business owners which systems can go offline, and keep an on-call team with pre-delegated authority to patch, isolate systems, revoke credentials and call in incident response.

---

## What Changed with Agentic Offensive Frameworks

### ARTEX in Brief

According to [Microsoft](https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/), ARTEX is an AI penetration-testing platform:

- **Architecture.** A Go backend coordinates several LLM agents, which plan, execute and report, around a knowledge graph of the assets and findings they discover.
- **Models.** The operator can plug in any model, including "abliterated" models whose safety refusals were removed.
- **Origin.** A GitHub user published it as open source in July 2026 and removed it in October. Forks kept spreading.
- **Users.** Microsoft has observed actors such as Storm-0940, Storm-3358, Onyx Sleet, Pearl Sleet, Crystal Typhoon and Salt Typhoon adding it to their tooling.
- **Speed.** In multiple Storm-0940 intrusions, privileged access came less than three hours after initial targeting.

The techniques are familiar:

- reconnaissance
- SQL injection, server-side template injection and XXE
- file-upload flaws, authentication bypass and IDOR
- password spraying and web shells
- reading `.env` files and keys
- lateral movement and privilege escalation in identity and cloud environments

### What the FBI Reported

The [FBI FLASH](https://www.ic3.gov/CSA/2026/261113.pdf) of November 13 (TLP:CLEAR) adds the scale and the pattern to look for:

- **Reach.** Malicious actors have used ARTEX since at least August 2026 against financial services, government, technology, defense, semiconductor, energy, healthcare, manufacturing, telecommunications and legal organizations.
- **Impact.** One campaign against South Korean financial institutions exfiltrated personal information on about 67,000 people. A supply chain compromise affecting ConnectWise Cloud Backup customers led to attempted sign-ins to more than 2,250 downstream tenants.
- **Availability.** Forks, localized versions, archived copies and a commercial edition, ARTEX PRO, keep the framework in circulation. Researchers found more than 1,600 publicly exposed ARTEX consoles in early November.
- **Peripheral systems.** The FBI asks organizations to inventory every internet-facing application, including partner and supplier portals, mobile backends, employee and sales-support apps, legacy services, third-party integrations and apps that individual business units created.
- **Attack characteristics.** Compressed bursts of activity, high volumes of failed attempts with iterative, incremental changes, sub-agents overwriting each other or sending duplicate requests, and mass notification or email broadcasts from compromised applications.
- **Indicators age.** The FBI warns that the IP addresses it lists may since have been reassigned to benign services. Corroborate them with current telemetry before blocking.
- **Reporting.** In the US, report suspected ARTEX activity to a local FBI field office or to IC3 at [ic3.gov](https://www.ic3.gov/).

The FBI's [December 5 PSA](https://www.ic3.gov/PSA/2026/PSA261205) updates these tactics and should be read alongside the FLASH:

- **Names that change.** ARTEX user agents can contain `artex`, for example `artex-auth-pentest`. Operators may switch them after reconnaissance, including to copied domain names or friendly words such as `authorized` or `security-scan`.
- **Identity flows first.** Subdomain enumeration from [Certificate Transparency](https://radar.cloudflare.com/certificate-transparency) data, API endpoint discovery, Playwright scripts that inspect sign-in flows, scripts that fetch CSRF tokens before submitting credentials, password spraying through proxies, and account names created within seconds.
- **Small mistakes, chained.** The tools quickly chain low-level misconfigurations into administrative control, and hijack service accounts, other non-human identities and API tokens.
- **[Prompt injection](https://developers.cloudflare.com/waf/detections/ai-security-for-apps/).** Hidden instructions in untrusted data, such as emails, vendor invoices and tickets, can make an organization's own AI tools take unauthorized actions.
- **Containment and testing.** The FBI recommends short-lived ([federated](https://developers.cloudflare.com/changelog/post/2026-12-16-federated-credential-bindings/)), task-scoped tokens instead of permanent machine credentials, core containment such as revoking credentials and isolating systems that runs automatically, and automated penetration testing of your own systems.

Microsoft's [October analysis](https://www.microsoft.com/en-us/security/blog/2026/10/21/storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise/) of Storm-0940, the actor it holds responsible for the ConnectWise compromise, shows the volume. One automated password spray produced more than 151,000 failed sign-ins and peaked at 2,900 failures per minute. That spray targeted Microsoft Entra ID, not an application behind Cloudflare, but your own sign-in endpoints can face the same rate.

### What Incident Responders Saw

[GTIG and Mandiant](https://cloud.google.com/blog/topics/threat-intelligence/artex-and-friends-enter-agentic-offensive-frameworks) describe ARTEX intrusions from their own incident response work and from Wiz Research's tracking of one campaign. GTIG calls that campaign UNC7228 and notes that it overlaps with Microsoft's Storm-0940.

- **Seconds, not hours.** ARTEX ran its commands in bursts of about 2 to 25 seconds. The actor Wiz tracks typically went from a first compromised account to deep access in about four hours, and once in 15 minutes.
- **Errors are feedback.** In one intrusion, ARTEX sent more than 500 requests for file names and extensions and used the 200 and 403 responses to learn what the server would serve. Stack traces and SQL errors tell the agent what to try next within seconds.
- **Legitimate features, abused.** ARTEX turned an application's SQL API into a JSP web shell by pointing the MySQL general log at a public folder. It set a writable `is_admin` flag to create admin accounts, and made a notification system email more than 1,300 internal users.
- **Control planes and keys.** Operators handed ARTEX stolen credentials. It used them against cloud and deployment control planes, such as Azure App Service's Kudu (SCM) APIs, and tested AWS permissions with `DryRun` calls.
- **Everyday services for command and control.** ARTEX used curl to fetch scripts from, and post results to, 491 rotating webhook.site URLs.
- **Names to hunt.** Look for accounts with `ArtexProbe` in the name and for `artex-probe-*` strings. Besides ARTEX, GTIG covers forks such as ScopeWeaver and ARTEX PRO, and the PentAGI framework.

GTIG's remediation guidance has five layers:

1. protect control planes
2. restrict identities and keys
3. harden configurations and reduce attack paths
4. protect applications against abuse of their legitimate features
5. detect changes in behavior and volume

GTIG also expects multi-agent operations that need little human input within one to three months of its October 30 post, and sophisticated, fully autonomous ones within three to six months.

### What Cloudflare Sees

Cloudforce One's [Modern Security Model](https://blog.cloudflare.com/adapting-to-ai-penetration-testing-orchestrators/) post adds the view from Cloudflare's network:

- **Many frameworks at once.** More than 50 framework families attempted to scan Cloudflare customers in the three days before the post, from IP addresses that now number in the thousands. Besides ARTEX, the most popular fully autonomous orchestrators are LuaN1aoAgent, Decepticon, Cairn and PentestGPT-Agent. Cairn hands work to existing coding agents such as Codex and Claude Code, and LuaN1aoAgent ships with SSH and Chisel tunneling built in.
- **A "hydra effect".** The original ARTEX repository was taken down on October 8, but its code lives on in more than 12,000 repositories and several hundred unique forks.
- **Fast growth.** Daily requests from AI pentest tools grew more than 30x after October 1, and more than tenfold after the takedown. As of November 12, ARTEX and its forks made up more than 60% of known orchestrators.
- **Mundane entry points.** In the incidents Cloudforce One responded to, attackers first gained access to a hyperscaler environment, then pivoted into the customer's Cloudflare account. The root cause was the same each time: static, non-expiring tokens in CI/CD pipelines. In one incident, ARTEX used an account-level API token without IP restrictions to create Worker scripts named `artex-*`, `artex-pgrecon-*`, `artex-pgw-*` and `artex-do-*`. It sent more than 69 requests per minute across the account, made 400 database dump requests in an hour, and tried to persist and to validate session tokens for other third-party applications.
- **Side doors and path tricks.** The post names internal admin panels, `/actuator` diagnostic endpoints, remote gateways and diagnostic heap dumps as targets, along with path variations such as `//front-door//back-room/` that try to slip past path-based rules.
- **Data leaves with ordinary tools.** For incident responders hunting ARTEX, Cloudforce One [suggests](https://x.com/Cloudforce_One/status/2129313199094972602) also looking for outbound requests with `boto` (the AWS SDK for Python) and `rclone` user agents. Both tools copy data to cloud storage, so these requests leave your servers instead of arriving at your zone. See [Watch Outbound Traffic Too](#watch-outbound-traffic-too).

[CISA](https://www.cisa.gov/news-events/alerts/2026/11/30/defending-against-malicious-use-agentic-offensive-frameworks) reaches the same conclusion: AOFs increase the speed and scale of intrusions, not the set of techniques. Its "Actions to Take" have three parts: reduce exposure, improve detection of automated intrusions, and rehearse incident response.

### What CERT-EU Reported

[CERT-EU](https://cert.europa.eu/blog/close-the-doors-before-the-break) adds the view from the EU institutions, bodies and agencies it protects (December 16). Since October, threat actors there have used AI to run intrusions, most likely with a person overseeing, not only to assist them. It names ARTEX, CyberStrikeAI, Cairn, PentAGI and HexStrike, and notes that dozens of similar frameworks exist.

- **Ordinary doors.** The ways in were a default service-account password, an internal application exposed by mistake, a dormant account that still worked, a misconfigured data-processing interface and known vulnerabilities. Low-severity findings were chained together.
- **Hard to evict.** The agents stole and reused passwords, keys and tokens, abused job-processing and software-delivery pipelines and planted backdoors, with thousands of actions in a few hours. One unrotated secret, an attacker-created account or a service exposed again is enough to return, and containment may require precautionary outages.
- **Markers fade.** ARTEX was noisy early on and left its name in logs. Recent activity rarely carries such markers. CERT-EU favors detecting sequences of actions, and threat hunting, over single indicators.
- **More to come.** It assesses that AI-driven attacks on its constituency will highly likely keep rising in the coming weeks, including through the supply chain.

Its advice is to apply the fundamentals faster and without exceptions:

- Patch internet-facing systems within a day or less, with official vendor patches only, not unofficial or AI-generated fixes.
- Take admin interfaces off the Internet, remove default passwords and dormant accounts, and require phishing-resistant MFA.
- Put a WAF or equivalent in front of what must stay exposed, and fix low-severity findings too.
- Run EDR on every server and workstation, and log internet-facing assets, admin activity and the AI tools you deploy.
- Treat secrets as crown jewels: short-lived credentials, and rotation of everything during remediation.
- Hold suppliers to fast patching, MFA and prompt incident notification.
- Keep AI that reads untrusted content from taking high-impact actions without a person's approval.

Google's [M-Trends 2026](https://cloud.google.com/blog/topics/threat-intelligence/m-trends-2026), which CERT-EU cites, estimates the mean time to exploit at -7 days: exploitation routinely starts before a patch is released. WAF managed rules and [Zero Wire](#how-a-case-flows) briefings are compensating controls for that window, not a replacement for the patch.

### What Detection Engineers Published

[ThreatDefence](https://threatdefence.com/article/artex-agentic-attack-framework-detection-hunting) maintains a detection and hunting guide for ARTEX, compiled from vendor reports and its own review of the source code. It publishes the rules in an [open-source repository](https://github.com/ThreatDefence/agentic-attack-detections) under the MIT license: KQL, Sigma, Suricata and YARA rules, plus paste-ready [Cloudflare WAF expressions](https://github.com/ThreatDefence/agentic-attack-detections/tree/main/waf/cloudflare). These details matter at the edge:

- **Default user agents.** Besides Microsoft's `artex-enrich/*` and `norma/*`, it lists strings such as `artex-pentest/1.0`, `artex-verify/1.0` and `scopeweaver`, and those of related frameworks such as HexStrike and CyberStrikeAI. It describes `norma/0.4` as hard-coded in the library ARTEX uses to read web pages, which other software uses too, and Go's default `Go-http-client` as common in ARTEX builds, and in much else.
- **Probes.** Agents request deliberately nonexistent paths such as `/zzz-nonexistent-xyz123` to learn what a "not found" response looks like, and send OAuth callbacks with an invalid `state`. ThreatDefence also cites Wiz on a forged unsigned (`alg: none`) token sent to more than 60 single sign-on route variants within two minutes.
- **Rhythm.** Password-spray bursts of 20 to 60 minutes, about one second between attempts, and a new user agent for each burst.
- **Caveats.** The project calls every rule experimental and every match a lead, not a verdict. It challenges reported IP addresses instead of blocking them, because hosting addresses get reused, and warns that legitimate penetration testers use the same frameworks.

User agents are trivial to spoof, so these markers support hunting and never replace behavior-based controls. CERT-EU already reports that recent activity rarely carries them, and the FBI saw operators switch to friendly names after reconnaissance. A client that switches user agents every few minutes is a signal in itself. See [Hunt for Known ARTEX Defaults](/articles/cloudflare-l7-security-recommendations/#hunt-for-known-artex-defaults) and [Block Unsigned (alg: none) JWTs](/articles/cloudflare-l7-security-recommendations/#block-unsigned-alg-none-jwts).

### What It Means for Defenders

| **WHAT AOFS DO** | **WHAT IT MEANS** | **WHERE CLOUDFLARE HELPS** |
| --- | --- | --- |
| Many varied requests in a short time, then pauses while the model plans | Rules that judge one request at a time miss the pattern, and per-minute limits miss the pauses | Rate limiting by JA4, session or JWT claim over 10-minute and hourly windows; bot score; JA4 Signals; Precursor |
| Retry variations of the same technique | Exact-match signatures get fuzzed around | Attack Score, Attack Signature Detection, positive security with Application Profiles |
| Download API specs, source maps and diagnostic endpoints, then call routes directly | A published map lets the agent skip normal user flows | Rules that block public specs and `/actuator`; API Shield Discovery and sequence mitigation |
| Exploit well-known flaws, upload web shells | Fundamentals still work, if they run in Block mode | WAF managed rules, malicious uploads detection, schema validation |
| Password spraying and brute force | Credential hygiene decides the outcome | Leaked credentials detection, account takeover detections, rate limiting, Turnstile, origin-side resets |
| Hunt for `.env` files, keys and tokens | Anything exposed will be found and used | Sensitive-path rules, response rules, scoped and expiring API tokens |
| Move laterally after a foothold | Broad network access turns one bug into a breach | Access, the identity-gated edge, Tunnel, Gateway |
| Learn from error messages and block responses | Stack traces, SQL errors and rule-specific messages tell the agent what to try next | Custom error rules that replace error details; one generic block response; a real 404 for every missing path; rate limiting on error responses |
| Find and reuse an exception: a skip rule, an allowlist keyed on a User-Agent | One broad exception turns off every layer behind it | Exceptions keyed on IP lists or client certificates, scoped to one host and path, logged, with an owner and an end date |
| Probe public forms, such as support, contact and upload forms | Each submission looks like a normal post, and staff may open it later | Turnstile on every public form; Attack Score, which also inspects request bodies; tools that don't render submitted HTML |
| Abuse legitimate features: bulk email, admin flags, password resets | Each request looks valid, so signatures don't fire | Rate limiting on high-impact endpoints; Access in front of admin functions |
| Create accounts in bulk, enumerate users, read records one by one | Identity flows and lookups look valid one request at a time | Account Abuse Protection; Turnstile; per-session limits on record lookups; the same response for known and unknown accounts |
| Send data out with `boto`, `rclone` or webhook services | Inbound rules never see it, because the requests leave your network | Gateway egress policies and logs |
| Forge unsigned (`alg: none`) tokens and try them on sign-in routes | Real clients never send unsigned tokens | JWT Validation; a rule that blocks unsigned tokens on any plan |
| Default names: user agents such as `artex-enrich/*`, `norma/*` and `artex-pentest/1.0`, probe paths such as `/zzz-nonexistent-*`, `artex-*` Workers, `ArtexProbe` accounts | Trivial to change, and CERT-EU reports they are already rare; a client that keeps switching user agents is a signal in itself | Log and hunt on them, but don't build your defense on them |

Microsoft sums up the defense in three parts: reduce internet-facing exposure, secure credentials and secrets, and limit lateral movement paths. The rest of this article maps that to Cloudflare, layer by layer.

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

[Layered Mitigation Approach: Client, Network, Backend](/articles/cloudflare-layered-mitigation-approach/) covers these three layers on their own, for fraud and bots in general, with an example security rules logic flow.

Two more things sit beside this path:

- **Internal tools and admin panels** shouldn't be reachable on it at all for anonymous users. They belong behind Cloudflare Access, and ideally are only reachable through [private connectivity](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/).
- **A blue-team harness** watches the whole path and turns what it sees into reviewed rule changes.

The model maps onto both frameworks Cloudflare published this fall. Cloudforce One's **Modern Security Model** describes six pillars:

| **PILLAR** | **COVERED IN THIS ARTICLE BY** |
| --- | --- |
| Fortify the front gate: network controls, and a WAF with rate limits | Edge |
| Security station in the foyer: WAF anomaly detection | Edge |
| Identify phony visitors: bot defense and Turnstile | Client and edge |
| Remove the back door: Zero Trust Access and micro-segmentation | Internal tools and workforce |
| Inspect deliveries: OpenAPI schema validation, mTLS and default-deny | Client and edge |
| Neighborhood watch: Cloudforce One threat intelligence | Edge and harness |

[Adaptive application security for the AI era](https://blog.cloudflare.com/ai-era-framework/) arranges the same ideas into four stages:

1. Discover and prioritize risks.
2. Govern access and agent behavior.
3. Protect applications at runtime.
4. Investigate, respond and learn.

Its central argument applies directly here. Attackers will always move faster than manual updates, so detection, intelligence and response have to work as one connected system, not as separate tools.

---

## Layer 1: Know Your Clients

### Separate Browsers from APIs and Mobile Apps

The most useful first step is also the simplest. Decide, for every hostname and path, which kind of client is supposed to call it:

- **Browsers** load HTML, run JavaScript and can display a challenge. Client-side signals and challenges work here.
- **Mobile apps and API clients** call JSON endpoints. They cannot solve a challenge, so a challenge action only breaks them. They have to prove their identity another way.
- **Automated agents** are a third group. Good ones identify themselves through [verified bots](https://blog.cloudflare.com/verified-bots-accountability/) and Web Bot Auth. ARTEX does not.

Where you can, put each group on its own hostname, such as `www.` and `api.`. Then apply the [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis) and [Block Fallthrough API Requests](/articles/cloudflare-l7-security-recommendations/#block-fallthrough-api-requests) patterns. With a clean split, every later layer can apply the right tool: challenges for browsers, tokens and schemas for APIs.

### Mobile Apps and APIs: Attestation and JWT Validation

For native apps and APIs, every request should carry proof that it comes from your genuine app or an authorized client, and Cloudflare should verify that proof before anything reaches the origin:

1. **Attest the app.** The app uses its platform's attestation service, [Apple App Attest](https://developer.apple.com/documentation/devicecheck) or [Google Play Integrity](https://developer.android.com/google/play/integrity). Your authentication backend issues tokens only to attested installs.
2. **Issue short-lived JWTs.** Your backend or identity provider signs JWTs with a short lifetime and only the [claims](https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/?field-category=JWT+validation) you need, such as subject, audience, and a device or attestation claim.
3. **Validate at the edge.** [API Shield JWT Validation](https://developers.cloudflare.com/api-shield/security/jwt-validation/) checks every request against your JSON Web Key Set (JWKS). Token configurations don't fetch keys from a JWKS URL themselves, so update them when your identity provider rotates keys, or [sync them with a Worker](https://developers.cloudflare.com/api-shield/security/jwt-validation/jwt-worker/) on a Cron Trigger.
   - WAF custom rules then act on the validation results (`cf.api_gateway.tokens.presented` and `cf.api_gateway.tokens.valid`), and on the verified claims in `http.request.jwt.claims`. A request that presents a broken token is a strong signal: real clients rarely send one, while tools testing forged or replayed tokens do. See [Enforce JWT Validation](/articles/cloudflare-l7-security-recommendations/#enforce-jwt-validation).
   - Rate limiting rules can [count by a JWT claim](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/#requirements-for-using-claims-inside-a-json-web-token-jwt), so limits follow the user instead of a shared mobile-carrier IP. See [User-Specific JWT Claim Mitigation](/articles/cloudflare-l7-security-recommendations/#user-specific-jwt-claim-mitigation) and [Rate Limit API Clients by Key or Token](/articles/cloudflare-l7-security-recommendations/#rate-limit-api-clients-by-key-or-token).

Then add:

- **mTLS, optionally.** For apps and IoT devices you control, [client certificates](https://developers.cloudflare.com/ssl/client-certificates/configure-your-mobile-app-or-iot-device/) add a second proof at the transport level. See [Mutual TLS Authentication](/articles/cloudflare-l7-security-recommendations/#mutual-tls-authentication).
- **Positive security.** [Schema validation](https://developers.cloudflare.com/api-shield/security/schema-validation/) and learned [Application Profiles](https://developers.cloudflare.com/waf/detections/application-profiles/) flag requests that don't match how the API is used. That is exactly the kind of variation an agent produces while probing. See [Enforce a Positive Security Model with Application Profiles](/articles/cloudflare-l7-security-recommendations/#enforce-a-positive-security-model-with-application-profiles) and the [announcement](https://blog.cloudflare.com/application-profiles/).
- **No public map.** Agents download OpenAPI specs, Swagger UI and source maps, then call the high-value routes they describe directly. Don't serve them to the Internet unless a partner needs them. See [Block Public API Specs and Diagnostic Endpoints](/articles/cloudflare-l7-security-recommendations/#block-public-api-specs-and-diagnostic-endpoints).
- **Expected order of calls.** [Sequence mitigation](https://developers.cloudflare.com/api-shield/security/sequence-mitigation/) (closed beta, Enterprise) enforces the normal order of requests in sensitive flows, for example sign in, read the account, then change it. An agent working from a downloaded spec tends to skip straight to the last step.
- **Fingerprints as signals, not identities.** Allowing your own app by its TLS fingerprint is tempting. Cloudflare's documentation [cautions against relying on it](https://developers.cloudflare.com/bots/concepts/feedback-loop/#recommendations-after-submitting-a-false-positive) for apps that may be abused. Treat JA3 and JA4 as signals, not proof.

### Browsers: Client-Side Signals with Turnstile and Precursor

Browsers can prove more about themselves. An agent driving a headless browser has to keep up the act for a whole session.

**[Turnstile](https://developers.cloudflare.com/turnstile/)** protects the actions bots target most: sign-in, sign-up, password reset and checkout.

- **Always validate server-side.** Check every token on your server with [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
- **Pre-clearance.** With [pre-clearance](https://developers.cloudflare.com/cloudflare-challenges/concepts/clearance/#pre-clearance-support-in-turnstile), a solved widget also issues a `cf_clearance` cookie. WAF rules on the same zone can then trust that session.
- **WebViews.** Turnstile also [runs inside mobile WebViews](https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/), which helps hybrid apps.
- **Every public form, not only identity pages.** In one case Cloudflare observed, an AI tool sent dozens of entries through a public support form, each one a different probe: cloud metadata URLs to test whether a back-end system would fetch them, script tags, file uploads, extra fields to test mass assignment, and made-up bearer tokens. Add Turnstile to contact, support, feedback and upload forms, rely on [Attack Score](https://developers.cloudflare.com/waf/detections/attack-score/), which also inspects request bodies, and make sure the tools your staff use to read submissions don't render the HTML in them.

**[Account Abuse Protection](https://developers.cloudflare.com/bots/account-abuse-protection/)** (Early Access for Bot Management Enterprise customers) watches sign-in and sign-up endpoints labeled `cf-log-in` and `cf-sign-up`.

- **Detections.** It flags bulk account creation and disposable email domains, with fields you can use in rules. See [Mitigate Disposable Emails on SignUps](/articles/cloudflare-l7-security-recommendations/#mitigate-disposable-emails-on-signups).
- **Investigation.** A dashboard shows activity per hashed user ID, including which recognized AI assistants sign in or sign up on behalf of which accounts.

**[Precursor](https://developers.cloudflare.com/cloudflare-challenges/precursor/)** goes further. Instead of a single check, its script collects client-side signals continuously across the session.

- **Monitor mode first.** Start in Monitor mode to see the signals.
- **Then Armed mode.** In Armed mode the signals influence the bot score and challenge clearance. Precursor can lower or revoke `cf_clearance` mid-session when a supposed human stops behaving like one. Make sure to [exclude APIs](https://developers.cloudflare.com/cloudflare-challenges/precursor/#use-precursor-with-apis).
- **It replaces JavaScript Detections (JSD).** In Armed mode, Precursor replaces [JavaScript Detections](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/).
- **Precursor Interstitial.** An optional interstitial establishes a verified session for sensitive paths.
- **Background reading.** Cloudflare explains the approach in [Introducing Precursor](https://blog.cloudflare.com/introducing-precursor/) and [Unveiling good and bad behaviors on the Agentic Internet](https://blog.cloudflare.com/good-and-bad-agentic-behaviors/).

**Good agents identify themselves.**

- [Verified bots](https://developers.cloudflare.com/bots/concepts/bot/verified-bots/), including agents that sign their requests with [Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/), can be allowed explicitly. See [Allow Verified Bots](/articles/cloudflare-l7-security-recommendations/#allow-verified-bots).
- [BotBase](https://developers.cloudflare.com/bots/botbase/) is a directory of known bots and agents.
- Anything that doesn't identify itself is scored like any other client.

---

## Layer 2: The Edge – Signals, Rules and Code

### Close the Side Doors First

Every control in this layer can be undone by one broad exception. When attacks get past well-built rules, the cause is often a skip rule placed above them, or an allowlist keyed on something the client controls. An agent that reads your error pages simply tries common scanner and partner user agents until one gets a free pass, and the requests it sends then are invisible to the rules they skipped.

- **Never trust what the client writes.** Don't base an exception on the User-Agent, the Referer, a custom header, a cookie or a query string, and don't match paths with `contains`: `contains "/health"` also matches `/admin/health-export`. ASNs and countries are too broad: allowing your cloud provider's network to let your own servers in also lets in everyone who rents a server there.
- **Use signals the client can't fake.** Your own [IP lists](https://developers.cloudflare.com/waf/tools/lists/custom-lists/), client certificates (`cf.tls_client_auth.cert_verified and not cf.tls_client_auth.cert_revoked`, because `cert_verified` is also true for a revoked certificate) or verified bots.
- **Skip narrowly.** Scope each exception to the exact host and path, [skip](https://developers.cloudflare.com/waf/custom-rules/skip/options/) only the components it needs, turn on logging of matching requests, and put an owner and an end date in the description. If one rule misfires on one client, add an exclusion to that rule instead of skipping everything.
- **Look beyond zone custom rules.** Account-level rulesets, Access Bypass policies and IP Access rules count too. An IP Access rule with the _Allow_ action skips custom, rate limiting and managed rules, and allowed requests don't appear in Security Events. See [Order of Execution (Phases)](/articles/cloudflare-l7-security-recommendations/#order-of-execution-phases).
- **Review monthly.** Delete exceptions for finished tests and retired partners.

### Order of Execution

Rules run in a [fixed order of phases](https://developers.cloudflare.com/ruleset-engine/reference/phases-list/). This simplified view shows only the security-relevant phases:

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

Two consequences matter for the rest of this article:

- **A [terminating action](https://developers.cloudflare.com/ruleset-engine/rules-language/actions/) ends evaluation.** A request that a custom rule blocks never reaches the later phases.
- **The WAF can't see headers added for the origin.** They are added after the WAF has already decided, so write WAF rules against the underlying fields, not against those headers.

[Order of Execution (Phases)](/articles/cloudflare-l7-security-recommendations/#order-of-execution-phases) covers the details.

### Detection Signals

Cloudflare evaluates every request against a set of [detections](https://developers.cloudflare.com/waf/detections/). It exposes the results as fields you can use in rules, analytics and logs. Against agentic attacks, combining signals matters more than any single one:

| **SIGNAL** | **EXAMPLE FIELDS** | **WHY IT MATTERS HERE** |
| --- | --- | --- |
| [Bot score](https://developers.cloudflare.com/bots/concepts/bot-score/), [detection IDs](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/) and [JA4](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/) | `cf.bot_management.score`, `cf.bot_management.detection_ids`, `cf.bot_management.ja4` | Identifies automation, and gives a client key that stays stable when the IP rotates. [JA4 Signals](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/signals-intelligence/), such as `browser_ratio_1h`, describe a fingerprint across Cloudflare's network. Use them in Security Analytics, logs and Workers; rule expressions can't reference them |
| [Account Abuse Protection](https://developers.cloudflare.com/bots/account-abuse-protection/) | `cf.fraud_detection.disposable_email`, `cf.fraud.detection_ids` | Flags throwaway sign-ups and bulk account creation |
| [Attack Score](https://developers.cloudflare.com/waf/detections/attack-score/) | `cf.waf.score`, `cf.waf.score.class` | Machine-learning scoring that generalizes across payload variations, a good match for agents that retry variants |
| [Attack Signature Detection](https://developers.cloudflare.com/waf/detections/attack-signature-detection/) | `cf.waf.signature.request.categories`, `cf.waf.signature.request.confidence` | Runs every signature on every request, so detection no longer depends on [choosing log or block](https://blog.cloudflare.com/attack-signature-detection/) |
| [Leaked credentials](https://developers.cloudflare.com/waf/detections/leaked-credentials/) | `cf.waf.credential_check.password_leaked`, `cf.waf.credential_check.username_and_password_leaked` | Exposes password spraying and credential stuffing that use known-leaked secrets |
| [Account takeover detections](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/account-takeover-detections/) | `cf.bot_management.detection_ids` with `201326592` (login failures) or `201326593` (login attempts) | Flags a suspicious volume of login failures or attempts from one software and network combination. Non-standard login endpoints may not be detected automatically |
| [Application Profiles](https://developers.cloudflare.com/waf/detections/application-profiles/) | `cf.schema_validation.learned.violated`, `cf.schema_validation.uploaded.violated` | Flags requests that deviate from learned or uploaded API behavior |
| [Malicious uploads](https://developers.cloudflare.com/waf/detections/malicious-uploads/) | `cf.waf.content_scan.has_malicious_obj` | Catches web shells and malware in uploaded files |
| [Threat intelligence](https://developers.cloudflare.com/waf/detections/threat-intelligence/) | `cf.intel.ip.datasets` (`waf`, `ddos`), `cf.intel.ip.attacker_names`, `cf.intel.ip.target_industries` | Matches client IPs seen in threat activity in the past seven days against Cloudforce One data. Needs a Cloudforce One subscription |
| [AI Security for Apps](https://developers.cloudflare.com/waf/detections/ai-security-for-apps/) (formerly Firewall for AI) | `cf.llm.prompt.injection_score`, `cf.llm.prompt.pii_detected` | Protects your own LLM endpoints from prompt injection and PII leakage |
| [Precursor](https://developers.cloudflare.com/cloudflare-challenges/precursor/) | Influences bot score and challenge clearance | Adds continuous client-side evidence for browser sessions |

> **Signals are not verdicts.** Microsoft advises moving the WAF from detection to prevention mode after tuning. On Enterprise plans, start rules in Log mode, check [Security Analytics](https://developers.cloudflare.com/waf/analytics/security-analytics/), then switch to Block. The [Log action](https://developers.cloudflare.com/ruleset-engine/rules-language/actions/) isn't available on other plans: there, filter Security Analytics by the rule's conditions to see what it would match, and start with a narrow expression. [Rollout Approach and Choosing an Action](/articles/cloudflare-l7-security-recommendations/#rollout-approach-and-choosing-an-action) describes how.

### The Security Rules Toolbox

Each rule type answers a different question:

- **[WAF custom rules](https://developers.cloudflare.com/waf/custom-rules/)** combine any of the signals above with request attributes. Use them to allow known good clients, enforce JWTs on API hostnames, and challenge low bot scores on browser hostnames.
- **[Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/)** are where behavioral detection happens.
  - They can [count](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/) by IP, JA4, header, cookie, JWT claim and other characteristics.
  - A counting expression can include response codes. That turns one of the hunting heuristics, many 4xx responses from one client in a minute, into an enforceable rule. See [Rate Limit Clients Generating Errors](/articles/cloudflare-l7-security-recommendations/#rate-limit-clients-generating-errors).
  - Count over longer windows too. Agents pause between bursts while the model plans, which keeps per-minute rates low; 10-minute and hourly windows catch the total. Business plans count over up to 10 minutes, Enterprise up to 65,535 seconds.
  - [Counters are kept per data center](https://developers.cloudflare.com/waf/rate-limiting-rules/request-rate/), so traffic spread across many locations can stay below the threshold everywhere. Set thresholds from what one location sees, and key on what the tool can't rotate cheaply: JA4, an API key, a session cookie or a JWT claim.
  - Complexity-based rate limiting lets the origin assign a cost to each request.
  - Put limits on high-impact endpoints too: those that send email or notifications, reset passwords, change users and roles, or return customer records. GTIG saw ARTEX abuse exactly these features, with requests that each looked valid. The FBI recommends alerting on sequential lookups and unusually high numbers of records accessed per session.
  - For APIs, [Volumetric Abuse Detection](https://developers.cloudflare.com/api-shield/security/volumetric-abuse-detection/) recommends a per-session threshold for each saved endpoint, based on your own traffic.
- **[API Shield JWT Validation](https://developers.cloudflare.com/api-shield/security/jwt-validation/)** and [schema validation](https://developers.cloudflare.com/api-shield/security/schema-validation/) enforce the positive security model for APIs.
- **[WAF managed rules](https://developers.cloudflare.com/waf/managed-rules/)** cover known vulnerabilities, and Cloudflare keeps them updated. Run them in `Default` or `Block` action mode once tuned. For a [fresh CVE](https://developers.cloudflare.com/waf/change-log/), they are often your fastest compensating control.
- **[Response custom rules](https://developers.cloudflare.com/waf/response-firewall/)** run in the response phase, `http_response_firewall_custom`. They act on what the origin returns before it reaches the client.
- **[Sensitive Data Detection](https://developers.cloudflare.com/waf/managed-rules/reference/sensitive-data-detection/)** flags sensitive data in responses. That matters when an agent is hunting for exposed secrets.
- **[Custom error rules](https://developers.cloudflare.com/rules/custom-errors/)** replace error responses, including the origin's, with content you define. A generic body for 4xx and 5xx errors keeps stack traces and SQL errors from an agent that learns from them. Fix verbose errors at the origin too.
  - They also replace Cloudflare's own WAF block pages, rate limiting responses and challenge pages, unless the expression excludes them with `cf.response.error_type`. A replaced challenge page breaks unless it keeps the challenge placeholder.
  - Use one short, generic custom response across your block rules for the same reason. A distinctive message tells an agent which rule it hit and what to change.

Rule-by-rule examples, including expressions, are in the [WAF Custom Rules](/articles/cloudflare-l7-security-recommendations/#waf-custom-rules) and [Rate Limiting Rules](/articles/cloudflare-l7-security-recommendations/#rate-limiting-rules) sections of the L7 article. These map directly to ARTEX behavior:

- [Block Access to Sensitive Files and Paths](/articles/cloudflare-l7-security-recommendations/#block-access-to-sensitive-files-and-paths)
- [Block Public API Specs and Diagnostic Endpoints](/articles/cloudflare-l7-security-recommendations/#block-public-api-specs-and-diagnostic-endpoints)
- [Mitigate likely Malicious Payloads](/articles/cloudflare-l7-security-recommendations/#mitigate-likely-malicious-payloads)
- [Rate Limit Login Failures per JA4](/articles/cloudflare-l7-security-recommendations/#rate-limit-login-failures-per-ja4)
- [Serve Generic Error Responses](/articles/cloudflare-l7-security-recommendations/#serve-generic-error-responses)
- [Block Unsigned (alg: none) JWTs](/articles/cloudflare-l7-security-recommendations/#block-unsigned-alg-none-jwts)
- [Hunt for Known ARTEX Defaults](/articles/cloudflare-l7-security-recommendations/#hunt-for-known-artex-defaults)

### Use Cloudforce One Threat Intelligence

Your rules see one site. Cloudforce One sees attack activity across Cloudflare's network, and with a Cloudforce One subscription, [WAF custom and rate limiting rules can act on it](https://developers.cloudflare.com/waf/detections/threat-intelligence/). When a request comes from an IP address involved in threat activity in the past seven days, the `cf.intel.ip.*` fields hold the dataset that flagged it (`waf` or `ddos`), known threat actor names, targeted industries, and source and target countries. All of them are arrays:

```text
# Log first (Enterprise): which named threat actors already reach you?
any(cf.intel.ip.attacker_names[*] != "")

# Block flagged web attackers that also send an attack payload
any(cf.intel.ip.datasets[*] == "waf") and cf.waf.score lt 20
```

- **Combine before you block.** IP addresses are shared through NAT, proxies and cloud providers, so a real customer can sit behind a flagged one. Pair every match with a second signal, such as Attack Score or bot score.
- **Expect silent expiry.** An IP address ages out seven days after its last observed activity, and rules stop matching it without notice. Don't rely on threat intelligence alone.
- **Mind the case.** Datasets are lowercase, country codes and actor names uppercase, and industries title case, such as `Banking & Financial Services`.
- **Start in Log.** The [get started guide](https://developers.cloudflare.com/waf/detections/threat-intelligence/get-started/) creates a rule in Log first and switches it to Block or Managed Challenge once the matches look right.
- **Add Managed IP Lists.** On Enterprise, managed lists cover known open proxies, anonymizers, VPNs, malware sources and botnet command-and-control servers. None is specific to ARTEX, but they describe what operators often hide behind. Combine them with bot score on identity pages. See [Mitigate known Open Proxies, Anonymizers, VPNs, Malware, and Botnets](/articles/cloudflare-l7-security-recommendations/#mitigate-known-open-proxies-anonymizers-vpns-malware-and-botnets).

### Hunt for the Behavior

Rules decide one request at a time. Hunting looks at what one client did over time, in [Security Analytics](https://developers.cloudflare.com/waf/analytics/security-analytics/), [Log Explorer](https://developers.cloudflare.com/observability/logs/log-explorer/) or your SIEM.

- **A burst of misses, then one hit.** Look for successful (`200`) responses to `.env`, `.git`, `.sql`, `.bak`, `.zip`, `phpinfo`, `phpmyadmin` or `swagger` paths. A run of 404s followed by one 200 means something was served. Treat it as an incident: remove the file, rotate every secret in it, and keep the logs before you clean up.
- **Spread, not only volume.** A sweep can be a tiny share of a zone's traffic and never trip a volume alert. What gives it away is the number of distinct paths, user agents and missing-page responses from one JA4 or IP address. Rules can't count distinct values, but your SIEM can. For example, on Logpush HTTP request logs (`JA4` needs Bot Management):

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

- **Feed findings back into rules.** Adapt the syntax and thresholds to your SIEM and a normal week, and exclude verified bots and your own scanners. A JA4 behind a sweep belongs in a rate limiting rule, or in a custom rule paired with a bot score. Check its [JA4 Signals](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/signals-intelligence/) first: a low `browser_ratio_1h`, a high `heuristic_ratio_1h` or a low `paths_rank_1h` point to automation. Never act on a JA4 only because it looks unfamiliar; popular browsers share one fingerprint across millions of users.
- **Get the logs out.** Since September 30, 2026, [Logpush](https://developers.cloudflare.com/logs/logpush/pricing/) is available on all plans with usage-based pricing, and [Transformers](https://developers.cloudflare.com/logs/logpush/transformers/) filter, redact and reshape records with SQL before delivery.

### Programmable Logic: Snippets and Workers

When a rule action isn't enough, run code at the edge. Cloudflare's guide on [when to use Snippets vs Workers](https://developers.cloudflare.com/rules/snippets/when-to-use/) gives a good rule of thumb:

- **Snippets** handle lightweight request and response logic: header changes, JWT checks, routing and custom responses. The guide even includes an example that [slows down suspicious requests](https://developers.cloudflare.com/rules/snippets/when-to-use/#slow-down-requests).
- **Workers** handle anything that needs state, [bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/) or AI. Examples are decoy endpoints, per-session counters in Durable Objects, and enrichment calls.
  - Several security providers recommend honeypots, decoys and tarpits to consume an autonomous agent's time and budget. A Worker is a natural place to serve them, though out-of-the-box solutions like [AI Labyrinth](https://developers.cloudflare.com/bots/additional-configurations/ai-labyrinth/) exist too.
  - A decoy `/.env` holding a key that never works is touched only by tools that read and act on what your site returns, which makes any use of that key a near-certain alert.

> **Mind the subrequest gap.** When a Worker or Snippet uses [`fetch()`](https://developers.cloudflare.com/workers/runtime-apis/fetch/) to call a proxied hostname in the same zone, WAF custom and managed rules do not evaluate that subrequest ([feature interoperability](https://developers.cloudflare.com/waf/feature-interoperability/#key-interaction-rules)). Don't route untrusted input through a Worker on the assumption that the WAF will inspect the subrequest.

---

## Layer 3: The Origin – Act on Forwarded Signals

The edge sees signals the origin cannot, apart from a few that Cloudflare adds as [request headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/) by default. The origin knows things the edge cannot: who the user is, whether the password was correct, and what the account may do. [Transform Rules](https://developers.cloudflare.com/rules/transform/), [Managed Transforms](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/), and [Cloud Connectors](https://developers.cloudflare.com/rules/cloud-connector/) connect the two by adding signal headers to requests that pass the edge.

### Leaked Credentials: Reset Instead of Block

Turn on [leaked credentials detection](https://developers.cloudflare.com/waf/detections/leaked-credentials/) and the [Add leaked credentials checks header](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#add-leaked-credentials-checks-header) Managed Transform. Cloudflare then adds `Exposed-Credential-Check` to authentication requests in which it detected leaked credentials:

| **VALUE** | **MEANING** | **AVAILABLE ON** |
| --- | --- | --- |
| `1` | Previously leaked username and password | Pro and above |
| `2` | Previously leaked username | Enterprise |
| `3` | Similar combination of a previously leaked username and password | Enterprise |
| `4` | Previously leaked password | All plans |

The header carries a single result, even when several of the [leaked credentials fields](https://developers.cloudflare.com/waf/detections/leaked-credentials/#leaked-credentials-fields) are true. Free plans only learn whether the password leaked, so they only ever see `4`.

Blocking these requests at the edge would also lock out legitimate users who reused a password elsewhere. The better response comes after the password check, where only the application can act:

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

This only works if every sign-in request passes through your Cloudflare zone, which leads to the origin lockdown below.

At the edge, combine leaked credentials with [account takeover detections](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/account-takeover-detections/) (Bot Management) in a rate limiting rule, so a tool cycling through breached pairs is slowed while a single customer with a reused password is not. See [Account Takeover (ATO) Detections](/articles/cloudflare-l7-security-recommendations/#account-takeover-ato-detections) and [Rate Limit Credential Stuffing](/articles/cloudflare-l7-security-recommendations/#rate-limit-credential-stuffing).

### Other Signals Worth Forwarding

- **Bot signals.** The **Add bot protection headers** Managed Transform sends `cf-bot-score`, `cf-verified-bot`, `cf-ja3-hash` and `cf-ja4`. The application can apply its own logic to them, for example requiring step-up authentication for sensitive actions when the bot score is low.
- **Your own headers.** [Request Header Transform Rules](https://developers.cloudflare.com/rules/transform/request-header-modification/) can add further headers with values from request fields, for correlation in your application logs. They run after the WAF, so write WAF rules against the underlying fields, not these headers.

### Give Agents Nothing to Learn

An agent uses every response as context for its next request. Some of what it learns only the application can hide:

- **The same answer for every account.** Sign-in, sign-up and password reset should respond the same way whether or not the account exists, and for a wrong username and a wrong password. Otherwise an agent can enumerate accounts with requests that each look valid. Custom error rules can't make this distinction for you.
- **No details for anonymous users.** The FBI recommends keeping stack traces, compiler messages, SQL errors, internal paths and framework details out of unauthenticated responses, and keeping them in internal logs. [Custom error rules](/articles/cloudflare-l7-security-recommendations/#serve-generic-error-responses) replace them at the edge; remove them at the origin too.
- **A real 404 for every missing path.** Agents request a path that can't exist, such as `/zzz-nonexistent-xyz123`, to learn what "not found" looks like, then treat any different answer as a real page. Return a genuine 404 status, not a 200 "page not found" page or a redirect to the home page. That also lets a rate limiting rule count the misses. Don't try to match the probe path itself; the tool can change it at will.
- **No version banners.** The **Remove "X-Powered-By" headers** [Managed Transform](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#remove-x-powered-by-headers) removes that header. A [Response Header Transform Rule](https://developers.cloudflare.com/rules/transform/response-header-modification/) removes others, such as `X-AspNet-Version`.

### Lock the Origin and Guard the Secrets

- **No alternate path, and only through your account.** Connect the origin with [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/), or require [Authenticated Origin Pulls (mTLS)](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/) with your own [zone-level](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/set-up/zone-level/) or [per-hostname](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/set-up/per-hostname/) certificate. Then every request, and every forwarded signal, has passed your own zone. See [Origin Server Protection](/articles/cloudflare-l7-security-recommendations/#origin-server-protection).
  - The certificate used by global AOP is shared by all Cloudflare accounts, and Cloudflare's IP ranges are shared by all customers. Both prove that a request crossed Cloudflare's network, not that it crossed your account. Another account's zone or Worker could reach your origin and set headers such as `Exposed-Credential-Check` or `cf-bot-score` itself. The [identity-gated edge reference architecture](https://developers.cloudflare.com/reference-architecture/architectures/identity-gated-edge/) makes the same point, and suggests Dedicated CDN Egress IPs where an IP allowlist must identify your deployment.
- **Answer only for the hostnames you proxy.** Configure origins and load balancers to serve only the public hostnames you proxy through Cloudflare, and to reject everything else, including the cloud load balancer's own DNS name. Remove DNS records that point straight at an origin, such as `origin.` or `direct.` names, and apply the same restrictions to failover pools, other ports and IPv6 listeners.
- **Assume someone is looking for your secrets.** ARTEX reads `.env` files, keys and tokens.
  - Block requests for sensitive files at the edge.
  - Keep secrets out of the web root.
  - Rotate anything that was ever exposed.
  - Prefer short-lived credentials, such as OIDC federation for CI/CD, to static keys. Scan repositories, container images and pipelines for secrets. GTIG recommends both.
- **Treat Cloudflare API tokens as your most sensitive secrets.** In the incidents Cloudforce One investigated, attackers didn't break through the edge. They started in a hyperscaler environment and pivoted into Cloudflare with static, non-expiring CI/CD tokens, including an account token without IP restrictions.
  - Retire the [Global API Key](https://developers.cloudflare.com/fundamentals/api/get-started/keys/#limitations). It has every permission its user has, on every resource the user can reach, and it can't be restricted to IP addresses or set to expire. Move scripts and integrations to API tokens, then roll the key so that old copies stop working.
  - Scope [API tokens](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) to the minimum permissions and resources.
  - Set an expiration and client IP address filtering.
  - Keep production, test and development in separate accounts, or at least behind separate tokens, so one leaked credential can't reach all of them.
  - Require single sign-on and security keys for dashboard users, and review who holds the Super Administrator role.
  - Watch the [audit logs](https://developers.cloudflare.com/fundamentals/account/account-security/audit-logs/) for unexpected changes, such as new Workers scripts, new API tokens or bulk database reads. See [Mitigate Unauthorized Cloudflare Workers](/articles/cloudflare-l7-security-recommendations/#mitigate-unauthorized-cloudflare-workers) and [API Token Management](/articles/cloudflare-l7-security-recommendations/#api-token-management).

---

## Internal Tools and Admin Panels: the Identity-Gated Edge

Admin panels, internal dashboards and staging sites are favorite targets for an agent that has found a hostname. They often have weaker authentication and more privileges than the public app. The [identity-gated edge reference architecture](https://developers.cloudflare.com/reference-architecture/architectures/identity-gated-edge/) answers this by removing anonymous access altogether:

- **Access before the application.** [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) evaluates every request against identity-aware policies before it reaches the application's HTTP interface. An unauthenticated agent never reaches the login page, let alone a bug that runs before authentication.
- **Machines and agents authenticate too.** Services use [service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/). CLIs and AI agents can use [Managed OAuth](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/), a standard OAuth flow in front of the app.
  - Service token secrets now have a scannable format. When GitHub secret scanning finds one in a public repository, [Access disables the token](https://developers.cloudflare.com/changelog/post/2026-11-11-leaked-service-token-recovery/) and emails the account administrators.
- **No alternate origin path.** The application is reachable only through a [connectivity option](https://developers.cloudflare.com/cloudflare-one/networks/connectivity-options/), such as Tunnel where `cloudflared` can validate the Access JWT, or through an origin that is locked to Cloudflare only, or through [private connectivity](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/) only.
  - Since version 2026.10.0, `cloudflared` can [normalize URL paths](https://developers.cloudflare.com/changelog/post/2026-11-12-cloudflared-matrix-path-parameters/) before it matches ingress rules that require the Access JWT, so path tricks can't reach a rule that skips validation. Version 2026.11.0 also handles semicolon-delimited path parameters. New releases turn this on by default from February 8, 2027. Upgrade to 2026.11.0 or later, turn it on now with `--disable-path-normalization=false`, and test your path-based routing, including paths that contain semicolons.
- **Phishing-resistant MFA.** Require security keys or [passkeys](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/) at your identity provider, and enforce them in Access policies. CISA and Cloudforce One both recommend phishing-resistant authentication.
- **Control planes too.** GTIG's first layer is protecting admin APIs, consoles, deployment endpoints and CI/CD. Put the ones you host behind Access. Many third-party consoles accept an IP allowlist instead. There, Gateway [dedicated egress IPs](https://developers.cloudflare.com/cloudflare-one/traffic-controls/egress-policies/dedicated-egress-ips/) admit only traffic that passed your Gateway policies, such as traffic from managed devices.
  - For changes made through cloud APIs, [Cloud Workload Security](https://developers.cloudflare.com/cloudflare-one/cloud-workload-security/) (beta) runs as a proxy in your environment. It checks Cloudflare, AWS and Google Cloud API calls, for example from Terraform or a CI/CD pipeline, against your policies before they take effect, such as blocking a request that would make an R2 bucket public.

The architecture lists four requirements worth copying into your own design reviews:

1. Only authorized callers reach the app.
2. There is no alternate path to the origin.
3. Identity is checked at the application boundary.
4. Configuration changes cannot silently expose the app.

Patching and authorization inside the application remain your job. See also [Restrict Access to Admin Areas and Internal Applications](/articles/cloudflare-l7-security-recommendations/#restrict-access-to-admin-areas-and-internal-applications).

---

## Protecting the Workforce: Zero Trust and SASE in Brief

ARTEX's later stages target the organization behind the application: credential theft, lateral movement over SSH and WinRM, and abuse of cloud identities. CISA's advice is to reduce exposure, apply least privilege and segment networks. [Cloudflare One](https://developers.cloudflare.com/cloudflare-one/), Cloudflare's SASE platform, puts that into practice:

- **Per-application access instead of network-level VPN access.** Access grants each user only the applications their role needs, including [SSH](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/use-cases/ssh/) and [RDP](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/use-cases/rdp/) targets. That removes the broad network access an agent relies on to move laterally.
- **Check the device, not just the user.** [Posture checks](https://developers.cloudflare.com/cloudflare-one/reusable-components/posture-checks/) require a managed, healthy device. They use signals from the Cloudflare One Client (formerly WARP) or from your endpoint security tools.
- **Control egress.** [Gateway](https://developers.cloudflare.com/cloudflare-one/traffic-controls/) applies DNS, network and HTTP policies to traffic you route through Cloudflare One. Only allow the destinations each server needs.
- **Isolate risky browsing.** [Browser Isolation (RBI)](https://developers.cloudflare.com/cloudflare-one/remote-browser-isolation/) runs untrusted sites in a remote browser instead of on the endpoint.
- **Find exposed data and secrets.** [DLP](https://developers.cloudflare.com/cloudflare-one/data-loss-prevention/) inspects traffic for sensitive data. [CASB](https://developers.cloudflare.com/cloudflare-one/integrations/cloud-and-saas/) finds misconfigured and unsanctioned SaaS applications.

For a broader introduction, see [Cloudflare Zero Trust](/articles/cloudflare-for-teams/).

### Watch Outbound Traffic Too

Every edge control in this article inspects traffic that arrives at your zone. Response custom rules are no exception: they inspect your origin's response to an inbound request. When a compromised server or CI runner copies your data to someone else's storage with `rclone` or `boto`, or posts results to a webhook service, the request goes from your network straight to that destination. It never reaches your zone's WAF, so hunt for it in egress logs:

- **Send server traffic through Gateway.** Servers can run the [Cloudflare One Client in headless mode](https://developers.cloudflare.com/cloudflare-one/tutorials/deploy-client-headless-linux/). Hosts that can't run the client can egress through a [Cloudflare Mesh](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-mesh/) node (beta, formerly WARP Connector).
- **Hunt in the HTTP logs.** [Gateway HTTP logs](https://developers.cloudflare.com/cloudflare-one/insights/logs/dashboard-logs/gateway-logs/) record the user agent of each request, and [Logpush](https://developers.cloudflare.com/logs/logpush/logpush-job/datasets/account/gateway_http/) sends them to your SIEM. Look for user agents that contain `rclone`, `Boto3` or `Botocore` on hosts with no reason to use those tools.
- **Keep inspection exceptions narrow.** Gateway sees headers only on traffic it [decrypts](https://developers.cloudflare.com/cloudflare-one/traffic-controls/http-policies/tls-decryption/). Tools such as Boto3 use their own certificate store and fail on decrypted traffic. A common fix is a Do Not Inspect policy for `*.amazonaws.com`, which hides exactly the requests you are hunting. Where a host legitimately needs the tool, [add the certificate to the tool](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/user-side-certificates/manual-deployment/) instead.
- **Alert on new kinds of destinations.** GTIG recommends watching egress to webhook services, out-of-band testing (OAST) infrastructure, tunneling platforms, public file-transfer services, and AI platforms a workload doesn't need. ARTEX used webhook.site to fetch scripts and return results. The FBI adds outbound connections to LLM APIs and unfamiliar LLM proxies or resellers, and lists LLM proxy software such as CLIProxyAPI and New API among the indicators to report. Tunneling tools such as Chisel, which LuaN1aoAgent ships with, belong on the same watch list. ThreatDefence lists IP geolocation lookups such as `api.db-ip.com` and callback services such as `oast.me` and `dnslog.cn`. Gateway's DNS and HTTP logs show these destinations.
- **Block by destination, not by user agent.** `rclone` and `boto` both let the operator change the user agent. Egress policies that allow only the destinations each server needs stop the upload either way.
- **Check your cloud audit logs.** Cloud providers usually record the user agent of API calls, including storage access when you log it. That shows stolen access keys being used from `boto` or `rclone`.

---

## Find Your Flaws First

Agents test everything, every time, and chain low-severity findings into a breach. The FBI recommends adding automated penetration testing of your own, and CERT-EU recommends using AI for defense, with a person overseeing critical decisions. On Cloudflare:

- **In your code.** Cloudflare's open-source [security-audit skill](https://blog.cloudflare.com/new-security-audit-skill/) runs in coding agents such as Claude Code, Codex and OpenCode on the model you already use. It reviews code unit by unit, verifies each finding against the source, and tries to chain weaknesses the way an attacker would. Run its diff review on every pull request, and a full audit before a release.
- **With production context.** [Vulnerability Discovery and Remediation](https://blog.cloudflare.com/vulnerability-discovery-remediation/) (early access, part of Cloudforce One Managed Defense) prioritizes findings with production traffic and security signals, proposes code patches, and prepares edge mitigations when it is safe to.
- **In your APIs.** API Shield's [Vulnerability Scanner](https://developers.cloudflare.com/api-shield/security/vulnerability-scanner/) (open beta, through the API) tests endpoints for broken object level authorization (BOLA), using one set of credentials for a resource's owner and another for an attacker.
- **In your Cloudflare configuration.** [Security Insights](https://developers.cloudflare.com/security/security-insights/) scans every account and zone by default for misconfigurations and other risks: Free accounts every 7 days, Pro and Business every 3 days, Enterprise daily.

Start with what an attacker can reach today, and with anything that breaks a chain leading to it. Low-severity findings no longer wait safely in a backlog, because agents chain them.

---

## The Blue-Team Harness: Agentic SecOps on Cloudflare

Attackers run agents in a loop, and defenders cannot answer every iteration by hand. But a defensive agent that deploys rules on its own judgment is a new risk. A hallucinated field, a mis-scoped expression or a prompt injection hidden in a log line could block your own customers.

Cloudflare's answer is described in [Building an evidence-grounded agentic security operations harness on Cloudflare](https://blog.cloudflare.com/agentic-security-operations/). The harness is code that controls three things: what the models see, what they may claim, and what can happen next. Cloudflare runs this harness itself, as part of its Managed Defense service (early beta). There it pairs frontier models with Clef, an open-source decision model running on Workers AI.

The principles carry over to a harness you build yourself on the same Developer Platform.

### What the Harness Is

The harness is an ordinary application, not an autonomous agent. It is agentic where that helps, with specialist models analyzing evidence, and deterministic everywhere else. In practice, it's three Workers, one Workflow, a Durable Object, a D1 SQLite database and an R2 object storage bucket, in one repository:

- **Code runs the loop.** Deterministic TypeScript decides what to collect, what to send to a model, what counts as a valid answer and what may happen next.
- **The model is one function inside the loop.** Evidence goes in, structured claims come out. It has no tools, no network access and no credentials.
- **A person makes every production decision.** Nothing is written without their signed approval.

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

**Zero Wire.** [Zero Wire](https://radar.cloudflare.com/zero-wire) on Cloudflare Radar publishes briefings on critical vulnerabilities in Internet-facing software ([announcement](https://blog.cloudflare.com/zero-wire/)), each with recommended actions, the WAF rules that cover it and a read-only assessment prompt for an AI agent. Radar also publishes them as a [JSON Feed](https://radar.cloudflare.com/zero-wire/feed?format=json), which the harness reads when an analyst opens a case for a briefing. The briefing's prompt becomes input to the exposure check, never an instruction. As Zero Wire itself points out, a WAF mitigation only covers the traffic that passes through it, so patch as well.

> **The reference implementation is open source.** [cf-ai-agentic-secops-harness](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness) is a working version of this harness, with tests, that ships report-only. Its [ARCHITECTURE.md](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness/blob/main/ARCHITECTURE.md) walks through each stage as the code runs it, the rule templates, the project layout, and how to scale, debug and extend it.

### What Not to Automate

- **No unattended blocks.** Every change needs a person's approval, and promotion from Log to Block needs another.
- **No ruleset `PUT`.** A `PUT` replaces every rule in a ruleset, so patch single rules instead.
- **No deletions without an explicit yes,** and no edits to rules that a Cloudflare product manages.
- **No token within the model's reach.** Models see evidence. Only the broker holds API tokens, and it writes only with a signed approval for the exact request.
- **No high-impact action from untrusted input.** The FBI warns that hidden prompts in emails, invoices and tickets can make an organization's own AI tools take unauthorized actions. The FBI and CERT-EU both advise that systems reading untrusted content shouldn't change records or configuration without a person's approval. Alerts, log lines and threat briefings are untrusted input too.
- **Expiry on temporary rules.** Emergency rules are reviewed or removed on a schedule.
- **Limits on the harness itself.** The broker caps changes per zone per hour, and the harness alerts on its own errors.
- **Pre-approved containment only for named people.** CISA recommends designating authorized users for pre-approved, tested containment actions. The FBI goes further and recommends that core containment, such as revoking credentials and isolating systems, runs automatically. In the harness, that means a short list of tested rule templates and an Access group, never a model's decision.

---

## Build It with Your Agent

The quickest start is the reference implementation. Clone [cf-ai-agentic-secops-harness](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness), run its tests, and follow its README to deploy it to a test zone. It ships report-only: no managed zones, no proposals and a read-only broker until you change that, one stage at a time.

To build your own instead, use the **Agentic SecOps Harness Build Spec**. It is a Markdown instruction file for coding agents such as Claude Code, Codex, Cursor or OpenCode, and it guides the agent through building the harness described above in your own Cloudflare account:

- **Preflight checks come first.** The agent checks its MCP servers, the Wrangler login, and which security products are enabled on your test zone. It then adapts the build to what it finds.
- **It is read-only by default.** The scaffold collects evidence and writes reports before it may propose anything. Write paths are added only after you approve a written plan.
- **Guardrails are built in.** They include:
  - three Workers split by privilege, with API tokens only in the broker
  - a dry run before every Rulesets API write
  - signed `waitForEvent` approvals, bound to the exact request
  - a per-zone Durable Object lock
  - [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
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

> **Note.** Build against a test zone first. Keep the harness's first weeks read-only: evidence and reports, no proposals. Turn on proposals once its findings match what your team would have concluded. Adapt the spec's conventions, such as rule naming, templates and observation windows, to your own.

> **Disclaimer.** The build spec is provided "as is", without warranty of any kind, for general educational purposes only. It is not affiliated with, endorsed by, or representative of Cloudflare or any other organization, and it is not professional security advice.
>
> AI agents can misread instructions, invent fields or values, and act on stale or incomplete data. Every change must be reviewed and approved by a qualified person who understands its impact on your traffic.
>
> By using the spec, directly or through an AI agent, you accept full responsibility for any configuration applied to your Cloudflare account and for its consequences. These include blocked legitimate traffic, outages, security gaps, data loss and costs. See also the [Disclaimer](#disclaimer) below.

---

## Mapping to CISA, FBI, CERT-EU, Microsoft and Google Recommendations

| **RECOMMENDATION** | **SOURCE** | **ON CLOUDFLARE** |
| --- | --- | --- |
| Inventory and limit internet-facing assets, including partner portals and mobile backends; use compensating controls where exposure must remain | CISA, FBI, CERT-EU, Microsoft | API Shield Discovery; Access and Tunnel for internal apps; origins locked to your account; WAF managed rules |
| Apply the fundamentals without exceptions: no default passwords, dormant accounts or broad allowlists | CERT-EU | Skip rule and allowlist audit; Access in front of admin interfaces |
| Move enterprise applications behind Zero Trust access | FBI | Access, the identity-gated edge |
| Prioritize the highest-risk vulnerabilities (BOD 26-04); patch internet-facing systems within a day | CISA, CERT-EU | Zero Wire intake in the harness; managed rules and WAF Attack Score as compensating controls while you patch |
| Phishing-resistant MFA; eliminate legacy authentication | CISA, CERT-EU, Microsoft, Google | Identity provider and Access policies; leaked credentials detection with resets at the origin; account takeover detections |
| Switch the WAF to prevention mode after tuning | Microsoft | Managed rules, WAF Attack Score and signatures in Block after a Log phase (Enterprise) or a review in Security Analytics |
| Restrict admin APIs, consoles, publishing interfaces, backups and CI/CD to trusted networks and admin paths | FBI, Google | Access for the control planes you host; dedicated egress IPs for third-party allowlists; Cloud Workload Security for risky cloud API changes |
| Least privilege and short-lived credentials for appliances, service principals and workloads | CISA, FBI, CERT-EU, Google | Scoped, expiring, IP-filtered API tokens; no Global API Key; separate accounts per environment; Access service tokens |
| Scan code, pipelines and images for secrets; rotate what is exposed | FBI, CERT-EU, Google | Rules that block requests for `.env` and similar files; secret scanning revokes leaked Cloudflare API tokens and Access service tokens |
| Test your own systems with automation; fix low-severity findings before they are chained | FBI, CERT-EU | Security-audit skill; Vulnerability Discovery and Remediation; API Shield Vulnerability Scanner; Security Insights |
| Segment networks; limit lateral movement | CISA, Microsoft, Google | Per-application Access instead of VPN; device posture checks |
| Restrict and monitor outbound connections from servers | FBI, Microsoft, Google | Gateway egress policies; Gateway logs to hunt for `boto`, `rclone`, webhook services, tunneling tools and LLM APIs |
| Keep detailed errors out of unauthenticated responses | FBI, Google | Custom error rules; generic block responses; real 404s for missing paths; fixes at the origin |
| Rate limits and abuse controls on high-impact APIs; alert on high records-per-session | FBI, Google | Rate limiting rules on email, password reset, account-change and lookup endpoints; Volumetric Abuse Detection |
| Keep AI that reads untrusted content from taking high-impact actions without approval | FBI, CERT-EU | The harness: a model without tools or tokens, and a signed human approval for every write |
| Honeypots, decoys and tarpits | Microsoft | Workers and Snippets that serve decoys, such as a canary `/.env`, and delays |
| Monitor for high-volume bursts and behavioral change; detect sequences, not single indicators | CISA, FBI, CERT-EU, Google | Rate limiting by JA4 or session over short and long windows; SIEM queries on spread; Security Events alerts feeding the harness |
| Treat IP indicators as historical; corroborate before blocking | FBI | Hunt with them in Security Analytics and logs; Cloudforce One threat intelligence that ages out after seven days; enforce on behavior |
| Centralize logs in a SIEM protected from tampering | CISA, CERT-EU | Logpush, now on all plans, with Transformers |
| Rehearsed playbooks; designated people for pre-approved containment, including over holidays | CISA, CERT-EU | Harness approvals bound to an Access group; pre-approved rule templates |
| Report incidents early, even minor ones | FBI, CERT-EU | Cloudforce One incident response; IC3 for US organizations; your CSIRT, such as CERT-EU for EU institutions |

---

## Getting Started Checklist

**Clients**

- [Inventory](https://developers.cloudflare.com/api-shield/security/api-discovery/) every hostname and [label](https://developers.cloudflare.com/api-shield/management-and-monitoring/endpoint-labels/) it as browser, API, mobile or internal.
- For APIs and mobile apps:
  - set up a JWT Validation token configuration, and keep its keys in sync with your identity provider
  - write a rule that rejects missing or invalid tokens on API hostnames
  - plan tokens that are bound to attestation
- For browsers:
  - add Turnstile to sign-in, sign-up, password reset and checkout, and to every other public form
  - run Precursor in Monitor mode, then selectively switch it to Armed

**Edge**

- Audit skip rules, IP Access rules and allowlists first. No exception keyed on a User-Agent; each scoped to one host and path, logged, with an owner and an end date.
- Apply the baseline from [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/): managed rules in Block, an Attack Score rule and a bot score rule.
- Add rate limiting rules for authentication endpoints and for clients that generate errors, keyed on JA4 or a session identifier, over minutes and over hours. Set thresholds per data center.
- Add account takeover detections to your login rules and, with Cloudforce One, threat intelligence fields to your attack rules. Log both first.
- Block requests for sensitive files, API specs, source maps and diagnostic endpoints. Review response custom rules and Sensitive Data Detection.
- Rate limit high-impact endpoints, such as email, password reset, account changes and record lookups.
- Replace detailed origin errors with custom error rules that leave Cloudflare's block and challenge responses alone. Use one generic block response.
- Log requests with known framework defaults, such as user agents, probe paths and request headers, as an early warning, not as protection. Block unsigned (`alg: none`) JWTs.

**Origin**

- Enable leaked credentials detection and its Managed Transform, and handle the header in your sign-in flow.
- Return the same response for existing and unknown accounts, and a real 404 for every missing path.
- Lock the origin to your Cloudflare account with Tunnel, or with Authenticated Origin Pulls and your own certificate. Answer only for the hostnames you proxy.
- Retire the Global API Key. Rotate exposed secrets. Scope API tokens, set their expiration and filter them by IP. Separate production, test and development, and require SSO and security keys for dashboard users.

**Internal and workforce**

- Put every admin panel and internal tool behind Access and a Tunnel, including the control planes you host. Upgrade `cloudflared` to 2026.11.0 or later and turn on path normalization for tunnels that validate the Access JWT.
- Require phishing-resistant MFA.
- Replace network-level VPN access with per-application access.
- Route server and CI egress through Gateway. Hunt its HTTP logs for `rclone` and `boto` user agents, and keep Do Not Inspect exceptions narrow.

**Hunt and test**

- Search for `200` responses to sensitive paths, such as `.env`, `.git` and backups. Treat any hit as an incident.
- Alert on spread from one JA4 or IP address: distinct paths, user agents and the share of 403 and 404 responses.
- Run the security-audit skill on every pull request, and scan your APIs for BOLA.
- Before a holiday, keep an on-call team with pre-delegated authority, and agree which systems can go offline.

**Harness**

- Start read-only: a broker with read methods only, evidence collection and reports. The [reference implementation](https://github.com/DavidJKTofan/cf-ai-agentic-secops-harness) starts this way.
- Add dry runs and signed approvals. Deploy in Log first (Enterprise plans); on other plans, keep the harness report-only and apply its findings by hand.
- Send logs to your SIEM with Logpush and Transformers.
- Repeat the [AI Agent Playbook for WAF Reviews](/articles/cloudflare-l7-security-recommendations/#ai-agent-playbook-for-waf-reviews) on a schedule.

> **Facing an active incident?** Cloudforce One responds to incidents through the [Under Attack hotline](https://www.cloudflare.com/under-attack-hotline/). In the US, also report suspected ARTEX activity to the FBI at [ic3.gov](https://www.ic3.gov/). EU institutions, bodies and agencies report to [CERT-EU](https://cert.europa.eu/). Report early, even when an incident looks minor.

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
