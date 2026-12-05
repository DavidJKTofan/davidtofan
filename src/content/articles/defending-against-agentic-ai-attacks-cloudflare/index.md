---
title: "Defending Against Agentic AI Attacks with Cloudflare"
date: 2026-12-05
description: "How a layered Cloudflare architecture and an evidence-grounded agentic SecOps harness help blue teams defend against ARTEX-style AI attacks."
tags: ["application security", "artificial intelligence", "zero trust", "cloudflare"]
type: "article"
---

In November 2026, three reports landed within days of each other:

- Microsoft Threat Intelligence published [what defenders need to know about ARTEX](https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/), an open-source agentic AI framework now used by state-sponsored and financially motivated threat actors.
- CISA issued an alert on [defending against agentic offensive frameworks (AOFs)](https://www.cisa.gov/news-events/alerts/2026/11/30/defending-against-malicious-use-agentic-offensive-frameworks) such as ARTEX, Cairn, PentAGI, HexStrike and Cyber Strike AI.
- Cloudflare's Cloudforce One described how [AI penetration testing orchestrators](https://blog.cloudflare.com/adapting-to-ai-penetration-testing-orchestrators/) are already scanning Cloudflare customers at scale.

The three agree on a reassuring point: these frameworks bring no new attack techniques. ARTEX chains the reconnaissance, injection, credential and lateral-movement techniques defenders already know. What changes is tempo and _creativity_. In Microsoft's words, _"the most reliable and durable signal of ARTEX activity is behavioral"_ – many varied requests in a short time, retries of the same technique, and next-stage actions at machine speed.

For a blue team, that changes two things:

- **Fundamentals have to be enforced everywhere.** That means reducing exposure, protecting credentials, requiring strong authentication and segmenting access. An agent will find the one place where they were only documented.
- **Defenders need automation of their own.** It has to be grounded in evidence, and a human still makes the decision.

This guide covers both, for Security Engineers who run applications behind Cloudflare:

- **A layered model.** It runs from the client, through Cloudflare's network, to the origin. It starts by telling browsers apart from APIs and mobile apps, adds identity-gated access for internal tools, and ends with a short section on protecting the workforce.
- **An evidence-grounded agentic SecOps harness.** It runs on Workers, Workflows and Durable Objects, and it turns alerts, [Zero Wire](https://radar.cloudflare.com/zero-wire) briefings and threat intelligence into WAF changes that are dry-run, approved by a person and rolled out in stages.

It deliberately doesn't repeat individual rule expressions. Those live in [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/), and this article links to the relevant sections throughout.

> **Using an AI agent?** Give it the _[Agentic SecOps Harness Build Spec](#build-it-with-your-agent)_. With it, the agent scaffolds the harness in your own Cloudflare account, step by step, and stays read-only until you approve a plan.

---

## TL;DR

- **Same techniques, machine speed.** ARTEX and similar frameworks automate known attacks. The durable signal is behavior, not user agents or signatures.
- **Know your clients first.** Browsers can run client-side checks with [Turnstile](https://developers.cloudflare.com/turnstile/) and [Precursor](https://developers.cloudflare.com/cloudflare-challenges/precursor/). Mobile apps and APIs prove themselves with attestation-backed JWTs, which [API Shield JWT Validation](https://developers.cloudflare.com/api-shield/security/jwt-validation/) checks at the edge.
- **Combine edge signals.** Bot score, JA4, WAF Attack Score, [attack signatures](https://blog.cloudflare.com/attack-signature-detection/), leaked credentials and schema violations feed WAF custom, rate limiting, JWT, managed and response rules. [Snippets and Workers](https://developers.cloudflare.com/rules/snippets/when-to-use/) take over where rules end.
- **Let the origin act.** Forward signals such as `Exposed-Credential-Check` via [Transform Rules](https://developers.cloudflare.com/rules/transform/), so the application can force a password reset or require step-up authentication.
- **Gate internal tools by identity.** Admin panels belong behind [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/), so anonymous traffic never reaches their login page.
- **Automate the defense, keep a human in charge.** A harness on Workers, Workflows and Durable Objects collects evidence and proposes narrow changes. The AI model sees only evidence, and only a separate broker Worker holds API tokens. Each change is dry-run and needs a signed approval before it deploys in Log mode.
- **Start with the build spec.** The [companion build spec](#build-it-with-your-agent) lets your coding agent scaffold the harness in your own Cloudflare account.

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

### What Cloudflare Sees

Cloudforce One's [Modern Security Model](https://blog.cloudflare.com/adapting-to-ai-penetration-testing-orchestrators/) post adds the view from Cloudflare's network:

- **Many frameworks at once.** More than 50 framework families attempted to scan Cloudflare customers in the three days before the post, from IP addresses that now number in the thousands.
- **A "hydra effect".** The original ARTEX repository was taken down on October 8, but its code lives on in more than 12,000 repositories and several hundred unique forks.
- **Fast growth.** Daily requests from AI pentest tools grew about 30x after October 1. As of November 12, ARTEX and its forks made up more than 60% of known orchestrators.
- **Mundane entry points.** In the incidents Cloudforce One responded to, attackers got in through static, non-expiring CI/CD tokens and an account-level API token without IP restrictions. Once inside, they deployed their own Worker scripts named `artex-*`.
- **Data leaves with ordinary tools.** For incident responders hunting ARTEX, Cloudforce One [suggests](https://x.com/Cloudforce_One/status/2129313199094972602) also looking for outbound requests with `boto` (the AWS SDK for Python) and `rclone` user agents. Both tools copy data to cloud storage, so these requests leave your servers instead of arriving at your zone. See [Watch Outbound Traffic Too](#watch-outbound-traffic-too).

[CISA](https://www.cisa.gov/news-events/alerts/2026/11/30/defending-against-malicious-use-agentic-offensive-frameworks) reaches the same conclusion: AOFs increase the speed and scale of intrusions, not the set of techniques. Its "Actions to Take" have three parts: reduce exposure, improve detection of automated intrusions, and rehearse incident response.

### What It Means for Defenders

| **WHAT AOFS DO** | **WHAT IT MEANS** | **WHERE CLOUDFLARE HELPS** |
| --- | --- | --- |
| Many varied requests in a short time | Rules that judge one request at a time miss the pattern, so count behavior per client | Rate limiting by JA4, session or JWT claim; bot score; Precursor |
| Retry variations of the same technique | Exact-match signatures get fuzzed around | Attack Score, Attack Signature Detection, positive security with Application Profiles |
| Exploit well-known flaws, upload web shells | Fundamentals still work, if they run in Block mode | WAF managed rules, malicious uploads detection, schema validation |
| Password spraying and brute force | Credential hygiene decides the outcome | Leaked credentials detection, rate limiting, Turnstile, origin-side resets |
| Hunt for `.env` files, keys and tokens | Anything exposed will be found and used | Sensitive-path rules, response rules, scoped and expiring API tokens |
| Move laterally after a foothold | Broad network access turns one bug into a breach | Access, the identity-gated edge, Tunnel, Gateway |
| Copy data out with `boto` and `rclone` | Inbound rules never see it, because the requests leave your network | Gateway egress policies and HTTP logs |
| Default user agents `artex-enrich/*` and `norma/*` | Useful for hunting today, trivial to change | Hunt on them, but don't build your defense on them |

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

Two more things sit beside this path:

- **Internal tools and admin panels** shouldn't be reachable on it at all for anonymous users. They belong behind Cloudflare Access, and optimally only available via [private connectivity](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/).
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
3. **Validate at the edge.** [API Shield JWT Validation](https://developers.cloudflare.com/api-shield/security/jwt-validation/) checks every request against your JSON Web Key Set (JWKS).
   - WAF custom rules then act on the validation results (`cf.api_gateway.tokens.presented` and `cf.api_gateway.tokens.valid`), and on the verified claims in `http.request.jwt.claims`.
   - Rate limiting rules can [count by a JWT claim](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/#requirements-for-using-claims-inside-a-json-web-token-jwt), so limits follow the user instead of a shared mobile-carrier IP. See [User-Specific JWT Claim Mitigation](/articles/cloudflare-l7-security-recommendations/#user-specific-jwt-claim-mitigation) and [Rate Limit API Clients by Key or Token](/articles/cloudflare-l7-security-recommendations/#rate-limit-api-clients-by-key-or-token).

Then add:

- **mTLS, optionally.** For apps and IoT devices you control, [client certificates](https://developers.cloudflare.com/ssl/client-certificates/configure-your-mobile-app-or-iot-device/) add a second proof at the transport level. See [Mutual TLS Authentication](/articles/cloudflare-l7-security-recommendations/#mutual-tls-authentication).
- **Positive security.** [Schema validation](https://developers.cloudflare.com/api-shield/security/schema-validation/) and learned [Application Profiles](https://developers.cloudflare.com/waf/detections/application-profiles/) flag requests that don't match how the API is used. That is exactly the kind of variation an agent produces while probing. See [Enforce a Positive Security Model with Application Profiles](/articles/cloudflare-l7-security-recommendations/#enforce-a-positive-security-model-with-application-profiles) and the [announcement](https://blog.cloudflare.com/application-profiles/).
- **Fingerprints as signals, not identities.** Allowing your own app by its TLS fingerprint is tempting. Cloudflare's documentation [cautions against relying on it](https://developers.cloudflare.com/bots/concepts/feedback-loop/#recommendations-after-submitting-a-false-positive) for apps that may be abused. Treat JA3 and JA4 as signals, not proof.

### Browsers: Client-Side Signals with Turnstile and Precursor

Browsers can prove more about themselves. An agent driving a headless browser has to keep up the act for a whole session.

**[Turnstile](https://developers.cloudflare.com/turnstile/)** protects the actions bots target most: sign-in, sign-up, password reset and checkout.

- **Always validate server-side.** Check every token on your server with [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
- **Pre-clearance.** With [pre-clearance](https://developers.cloudflare.com/cloudflare-challenges/concepts/clearance/#pre-clearance-support-in-turnstile), a solved widget also issues a `cf_clearance` cookie. WAF rules on the same zone can then trust that session.
- **WebViews.** Turnstile also [runs inside mobile WebViews](https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/), which helps hybrid apps.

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
- **The WAF can't see headers added for the origin.** They are added after the WAF has already decided. This is where the Response phase becomes relevant.

[Order of Execution (Phases)](/articles/cloudflare-l7-security-recommendations/#order-of-execution-phases) covers the details.

### Detection Signals

Cloudflare evaluates every request against a set of [detections](https://developers.cloudflare.com/waf/detections/). It exposes the results as fields you can use in rules, analytics and logs. Against agentic attacks, combining signals matters more than any single one:

| **SIGNAL** | **EXAMPLE FIELDS** | **WHY IT MATTERS HERE** |
| --- | --- | --- |
| [Bot score](https://developers.cloudflare.com/bots/concepts/bot-score/), [detection IDs](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/) and [JA4](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/) | `cf.bot_management.score`, `cf.bot_management.detection_ids`, `cf.bot_management.ja4` | Identifies automation, and gives a client key that stays stable when the IP rotates |
| [Attack Score](https://developers.cloudflare.com/waf/detections/attack-score/) | `cf.waf.score`, `cf.waf.score.class` | Machine-learning scoring that generalizes across payload variations, a good match for agents that retry variants |
| [Attack Signature Detection](https://developers.cloudflare.com/waf/detections/attack-signature-detection/) | `cf.waf.signature.request.categories`, `cf.waf.signature.request.confidence` | Runs every signature on every request, so detection no longer depends on [choosing log or block](https://blog.cloudflare.com/attack-signature-detection/) |
| [Leaked credentials](https://developers.cloudflare.com/waf/detections/leaked-credentials/) | `cf.waf.credential_check.password_leaked`, `cf.waf.credential_check.username_and_password_leaked` | Exposes password spraying and credential stuffing that use known-leaked secrets |
| [Application Profiles](https://developers.cloudflare.com/waf/detections/application-profiles/) | `cf.schema_validation.learned.violated`, `cf.schema_validation.uploaded.violated` | Flags requests that deviate from learned or uploaded API behavior |
| [Malicious uploads](https://developers.cloudflare.com/waf/detections/malicious-uploads/) | `cf.waf.content_scan.has_malicious_obj` | Catches web shells and malware in uploaded files |
| [Threat intelligence](https://developers.cloudflare.com/waf/detections/threat-intelligence/) | `cf.intel.ip.attacker_names`, `cf.intel.ip.datasets` | Matches the client IP against Cloudforce One data |
| [AI Security for Apps](https://developers.cloudflare.com/waf/detections/ai-security-for-apps/) (formerly Firewall for AI) | `cf.llm.prompt.injection_score`, `cf.llm.prompt.pii_detected` | Protects your own LLM endpoints from prompt injection and PII leakage |
| [Precursor](https://developers.cloudflare.com/cloudflare-challenges/precursor/) | Influences bot score and challenge clearance | Adds continuous client-side evidence for browser sessions |

> **Signals are not verdicts.** Microsoft advises moving the WAF from detection to prevention mode after tuning. Start rules in Log mode, check [Security Analytics](https://developers.cloudflare.com/waf/analytics/security-analytics/), then switch to Block. [Rollout Approach and Choosing an Action](/articles/cloudflare-l7-security-recommendations/#rollout-approach-and-choosing-an-action) describes how.

### The Security Rules Toolbox

Each rule type answers a different question:

- **[WAF custom rules](https://developers.cloudflare.com/waf/custom-rules/)** combine any of the signals above with request attributes. Use them to allow known good clients, enforce JWTs on API hostnames, and challenge low bot scores on browser hostnames.
- **[Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/)** are where behavioral detection happens.
  - They can [count](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/) by IP, JA4, header, cookie, JWT claim and other characteristics.
  - A counting expression can include response codes. That turns one of the hunting heuristics, many 4xx responses from one client in a minute, into an enforceable rule. See [Rate Limit Clients Generating Errors](/articles/cloudflare-l7-security-recommendations/#rate-limit-clients-generating-errors).
  - Complexity-based rate limiting lets the origin assign a cost to each request.
- **[API Shield JWT Validation](https://developers.cloudflare.com/api-shield/security/jwt-validation/)** and [schema validation](https://developers.cloudflare.com/api-shield/security/schema-validation/) enforce the positive security model for APIs.
- **[WAF managed rules](https://developers.cloudflare.com/waf/managed-rules/)** cover known vulnerabilities, and Cloudflare keeps them updated. Run them in `Default` or `Block` action mode once tuned. For a [fresh CVE](https://developers.cloudflare.com/waf/change-log/), they are often your fastest compensating control.
- **[Response custom rules](https://developers.cloudflare.com/waf/response-firewall/)** run in the response phase, `http_response_firewall_custom`. They act on what the origin returns before it reaches the client.
- **[Sensitive Data Detection](https://developers.cloudflare.com/waf/managed-rules/reference/sensitive-data-detection/)** flags sensitive data in responses. That matters when an agent is hunting for exposed secrets.

Rule-by-rule examples, including expressions, are in the [WAF Custom Rules](/articles/cloudflare-l7-security-recommendations/#waf-custom-rules) and [Rate Limiting Rules](/articles/cloudflare-l7-security-recommendations/#rate-limiting-rules) sections of the L7 article. Two of them map directly to ARTEX behavior:

- [Block Access to Sensitive Files and Paths](/articles/cloudflare-l7-security-recommendations/#block-access-to-sensitive-files-and-paths)
- [Mitigate likely Malicious Payloads](/articles/cloudflare-l7-security-recommendations/#mitigate-likely-malicious-payloads)

### Programmable Logic: Snippets and Workers

When a rule action isn't enough, run code at the edge. Cloudflare's guide on [when to use Snippets vs Workers](https://developers.cloudflare.com/rules/snippets/when-to-use/) gives a good rule of thumb:

- **Snippets** handle lightweight request and response logic: header changes, JWT checks, routing and custom responses. The guide even includes an example that [slows down suspicious requests](https://developers.cloudflare.com/rules/snippets/when-to-use/#slow-down-requests).
- **Workers** handle anything that needs state, [bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/) or AI. Examples are decoy endpoints, per-session counters in Durable Objects, and enrichment calls.
  - Several security providers recommend honeypots, decoys and tarpits to consume an autonomous agent's time and budget. A Worker is a natural place to serve them, though out-of-the-box solutions like [AI Labyrinth](https://developers.cloudflare.com/bots/additional-configurations/ai-labyrinth/) exist too.

> **Mind the subrequest gap.** When a Worker or Snippet uses [`fetch()`](https://developers.cloudflare.com/workers/runtime-apis/fetch/) to call a proxied hostname in the same zone, WAF custom and managed rules do not evaluate that subrequest ([feature interoperability](https://developers.cloudflare.com/waf/feature-interoperability/#key-interaction-rules)). Don't route untrusted input through a Worker on the assumption that the WAF will inspect the subrequest.

---

## Layer 3: The Origin – Act on Forwarded Signals

The edge sees signals the origin cannot, though some signals like ([request headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/)) are added. The origin knows things the edge cannot: who the user is, whether the password was correct, and what the account may do. [Transform Rules](https://developers.cloudflare.com/rules/transform/), [Managed Transforms](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/), and [Cloud Connectors](https://developers.cloudflare.com/rules/cloud-connector/) connect the two by adding signal headers to requests that pass the edge.

### Leaked Credentials: Reset Instead of Block

Turn on [leaked credentials detection](https://developers.cloudflare.com/waf/detections/leaked-credentials/) and the [Add leaked credentials checks header](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#add-leaked-credentials-checks-header) Managed Transform. Cloudflare then adds `Exposed-Credential-Check` to authentication requests in which it detected leaked credentials:

| **VALUE** | **MEANING** |
| --- | --- |
| `1` | Previously leaked username and password detected |
| `2` | Previously leaked username detected |
| `3` | Similar combination of previously leaked username and password detected |
| `4` | Previously leaked password detected |

Blocking these requests at the edge would also lock out legitimate users who reused a password elsewhere. The better response comes after the password check, where only the application can act:

```ts
// After the password check succeeds – any framework, any language.
const check = request.headers.get("Exposed-Credential-Check"); // "1"–"4" or null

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

This only works if every sign-in request passes through Cloudflare, which leads to the origin lockdown below.

### Other Signals Worth Forwarding

- **Bot signals.** The **Add bot protection headers** Managed Transform sends `cf-bot-score`, `cf-verified-bot`, `cf-ja3-hash` and `cf-ja4`. The application can apply its own logic to them, for example requiring step-up authentication for sensitive actions when the bot score is low.
- **Your own headers.** [Request Header Transform Rules](https://developers.cloudflare.com/rules/transform/request-header-modification/) can add further headers with values from request fields, for correlation in your application logs. They run after the WAF, so write WAF rules against the underlying fields, not these headers.

### Lock the Origin and Guard the Secrets

- **No alternate path.** Connect the origin with [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/), or require [Authenticated Origin Pulls (mTLS)](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/). Then every request, and every forwarded signal, has passed the edge. See [Origin Server Protection](/articles/cloudflare-l7-security-recommendations/#origin-server-protection).
- **Assume someone is looking for your secrets.** ARTEX reads `.env` files, keys and tokens.
  - Block requests for sensitive files at the edge.
  - Keep secrets out of the web root.
  - Rotate anything that was ever exposed.
- **Treat Cloudflare API tokens as your most sensitive secrets.** The incidents Cloudforce One investigated began with static CI/CD tokens and an account token without IP restrictions.
  - Scope [API tokens](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) to the minimum permissions and resources.
  - Set an expiration and client IP address filtering.
  - Watch the [audit logs](https://developers.cloudflare.com/fundamentals/account/account-security/audit-logs/) for unexpected changes, such as new Workers scripts. See [Mitigate Unauthorized Cloudflare Workers](/articles/cloudflare-l7-security-recommendations/#mitigate-unauthorized-cloudflare-workers) and [API Token Management](/articles/cloudflare-l7-security-recommendations/#api-token-management).

---

## Internal Tools and Admin Panels: the Identity-Gated Edge

Admin panels, internal dashboards and staging sites are favorite targets for an agent that has found a hostname. They often have weaker authentication and more privileges than the public app. The [identity-gated edge reference architecture](https://developers.cloudflare.com/reference-architecture/architectures/identity-gated-edge/) answers this by removing anonymous access altogether:

- **Access before the application.** [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) evaluates every request against identity-aware policies before it reaches the application's HTTP interface. An unauthenticated agent never reaches the login page, let alone a bug that runs before authentication.
- **Machines and agents authenticate too.** Services use [service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/). CLIs and AI agents can use [Managed OAuth](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/), a standard OAuth flow in front of the app.
- **No alternate origin path.** The application is reachable only through a [connectivity option](https://developers.cloudflare.com/cloudflare-one/networks/connectivity-options/), such as Tunnel where `cloudflared` can validate the Access JWT, or through an origin that is locked to Cloudflare only, or through [private connectivity](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/) only.
- **Phishing-resistant MFA.** Require security keys or [passkeys](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/) at your identity provider, and enforce them in Access policies. CISA and Cloudforce One both recommend phishing-resistant authentication.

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

Every edge control in this article inspects traffic that arrives at your zone. Response custom rules are no exception: they inspect your origin's response to an inbound request. When a compromised server or CI runner copies your data to someone else's storage with `rclone` or `boto`, the request goes from your network straight to that storage. It never reaches your zone's WAF, so hunt for it in egress logs:

- **Send server traffic through Gateway.** Servers can run the [Cloudflare One Client in headless mode](https://developers.cloudflare.com/cloudflare-one/tutorials/deploy-client-headless-linux/). Hosts that can't run the client can egress through a [Cloudflare Mesh](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-mesh/) node (beta, formerly WARP Connector).
- **Hunt in the HTTP logs.** [Gateway HTTP logs](https://developers.cloudflare.com/cloudflare-one/insights/logs/dashboard-logs/gateway-logs/) record the user agent of each request, and [Logpush](https://developers.cloudflare.com/logs/logpush/logpush-job/datasets/account/gateway_http/) sends them to your SIEM. Look for user agents that contain `rclone`, `Boto3` or `Botocore` on hosts with no reason to use those tools.
- **Keep inspection exceptions narrow.** Gateway sees headers only on traffic it [decrypts](https://developers.cloudflare.com/cloudflare-one/traffic-controls/http-policies/tls-decryption/). Tools such as Boto3 use their own certificate store and fail on decrypted traffic. A common fix is a Do Not Inspect policy for `*.amazonaws.com`, which hides exactly the requests you are hunting. Where a host legitimately needs the tool, [add the certificate to the tool](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/user-side-certificates/manual-deployment/) instead.
- **Block by destination, not by user agent.** Both tools let the operator change the user agent. Egress policies that allow only the destinations each server needs stop the upload either way.
- **Check your cloud audit logs.** Cloud providers usually record the user agent of API calls, including storage access when you log it. That shows stolen access keys being used from `boto` or `rclone`.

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

| **COMPONENT** | **ROLE** | **SECRETS** |
| --- | --- | --- |
| Gateway [Worker](https://developers.cloudflare.com/workers/), public | Receives alerts by webhook, Zero Wire submissions and scheduled reviews. Serves the approval UI behind Access and reads the approver from [`ctx.access`](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), never from a form field. Signs each decision | Webhook secret, approval signing key |
| Orchestrator Worker, private | Runs each case as a [Workflow](https://developers.cloudflare.com/workflows/) instance: collect, analyze, validate, propose. Pauses for approvals with [`step.waitForEvent`](https://developers.cloudflare.com/workflows/build/events-and-parameters/) | None |
| Broker Worker, private | The only path to the Cloudflare API. Exposes fixed read methods, a dry run and `apply()` over [RPC](https://developers.cloudflare.com/workers/runtime-apis/rpc/). Checks policy and approvals, and keeps one [Durable Object](https://developers.cloudflare.com/durable-objects/) lock per zone | Read token, write token, approval signing key |
| [R2](https://developers.cloudflare.com/r2/) | Evidence packages and raw API responses, never overwritten | – |
| [D1](https://developers.cloudflare.com/d1/) | Cases, the evidence index, prepared requests, approvals and the audit trail | – |
| [AI Gateway](https://developers.cloudflare.com/ai-gateway/) and models | [Workers AI](https://developers.cloudflare.com/workers-ai/) through the `AI` binding, or external models, with logging, rate limiting and fallback | Keys for external providers, if any, [stored in AI Gateway](https://developers.cloudflare.com/ai-gateway/configuration/bring-your-own-keys/) |
| Logs | [Logpush](https://developers.cloudflare.com/logs/logpush/) with [Transformers](https://developers.cloudflare.com/logs/logpush/transformers/) delivers them to R2 or your SIEM | – |

The orchestrator and the broker have no routes or custom domains, and both set `workers_dev` and `preview_urls` to `false`. They can only be reached through the [service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) that the other Workers declare. Each Worker deploys, scales and is tested on its own.

### Why the Model Never Sees a Secret

"The model never sees the tokens" is only worth something if the architecture enforces it. A system prompt that says "never reveal the token" enforces nothing. Five controls do:

1. **The tokens live in another Worker.** Cloudflare API tokens are [secrets](https://developers.cloudflare.com/workers/configuration/secrets/) of the broker only. The orchestrator, where every model call happens, has no token binding, so its environment contains nothing to leak.
2. **The model has no tools.** One file, `analyze/model.ts`, calls the model. It passes text in and gets JSON back, with no function calling, no `fetch` and no MCP. A successful prompt injection can only produce a wrong answer, and the validator rejects wrong answers.
3. **Prompts contain evidence, nothing else.** `model.ts` receives evidence summaries, never `env`, request headers or session data. Collectors strip `Authorization` headers, cookies and JWTs before evidence is stored. AI Gateway can [log every prompt and response](https://developers.cloudflare.com/ai-gateway/observability/logging/), which helps with debugging and is one more reason a prompt must never contain a secret. [AI Gateway DLP](https://developers.cloudflare.com/ai-gateway/features/dlp/) can flag or block prompts that do.
4. **The answer is data, not commands.** Code parses the output against a schema, checks every citation and allow-lists every classification. The model can suggest a rule template, but code decides whether it applies, validates the parameters and renders the expression.
5. **Every write needs a human signature.** When an engineer decides, the gateway signs the decision with an HMAC. The signature covers the case, the proposal, the stage, the approver, an expiry and the SHA-256 hash of the exact API request the engineer reviewed. Before it writes, the broker verifies the signature with [Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) and recomputes the hash. The orchestrator never holds the signing key, so it can neither forge an approval nor change a request after it was approved.

> **What the split does not cover.** Anyone who can deploy the broker can change what it does. Treat deploy rights like production access: code review, a CI token scoped to these three Workers, and alerts on Workers changes in the [audit logs](https://developers.cloudflare.com/fundamentals/account/account-security/audit-logs/). If you keep the tokens in [Secrets Store](https://developers.cloudflare.com/secrets-store/) instead of Worker secrets, remember that [account roles](https://developers.cloudflare.com/secrets-store/access-control/) and [permissions](https://developers.cloudflare.com/workers/authorization/workers/), not individual Workers, decide who can bind a secret.

### Stage by Stage

1. **Intake.** A trigger reaches the gateway. It can be:
   - a [Security Events alert](https://developers.cloudflare.com/waf/reference/alerts/) delivered by [webhook](https://developers.cloudflare.com/notifications/get-started/configure-webhooks/)
   - an analyst submitting a [Zero Wire](https://blog.cloudflare.com/zero-wire/) briefing
   - a scheduled review from a [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
   - a [Threat Events](https://developers.cloudflare.com/security-center/cloudforce-one/#analyze-threat-events) saved-view alert

   The gateway verifies the source and calls `openCase()` on the orchestrator. The orchestrator drops duplicates of a case that is already open, and starts a Workflow instance for a new one.
2. **Collect.** One collector per source calls a read method on the broker and stores the raw response in R2, with its SHA-256 hash. The collectors pull:
   - the incident window from [GraphQL](https://developers.cloudflare.com/analytics/graphql-api/features/data-sets/) datasets such as `firewallEventsAdaptive` and `httpRequestsAdaptiveGroups`
   - the current rules and their versions from the [Rulesets API](https://developers.cloudflare.com/ruleset-engine/rulesets-api/)
   - intelligence on the most active clients
3. **Analyze.** Specialist prompts look at the package from different angles: traffic patterns, application context and threat intelligence. They return structured claims that cite evidence IDs. This is the only stage that calls a model.
4. **Validate.** Code checks every citation and classification and drops anything uncited. If too little remains, the case closes as "insufficient evidence".
5. **Propose.** Code picks the narrowest template that addresses the validated finding, such as a rate limiting rule keyed on JA4, a custom rule for one path, or a managed rule override. The proposal includes:
   - the rationale and the evidence references
   - the expected impact
   - the exact API request, and the current rule definition for rollback
6. **Dry-run.** The broker sends that exact request to the Rulesets API with [`?dry_run=true`](https://developers.cloudflare.com/ruleset-engine/rulesets-api/dry-run/). The API runs the same validation and persists nothing.
7. **Approve.** The Workflow waits. The engineer reviews the proposal and the request in the gateway's Access-protected UI. The gateway signs the decision and calls `decide()` on the orchestrator, which passes it to the waiting instance.
8. **Deploy in Log.** The broker verifies the signature and the request hash, checks its policy and takes the zone's lock. It then confirms that nobody changed the ruleset since the proposal, and applies the rule. Where the rule type supports it, the first action is Log.
9. **Observe, then promote or roll back.** After an observation window, the harness reports matches and potential false positives. Promotion to Block and a rollback are both prepared and dry-run in advance, and either one needs a second signed decision. A rollback disables the rule the harness added, or restores the recorded previous definition.
10. **Learn.** Confirmed false positives become narrow exceptions. [Temporary rules (_Time-based Rules_)](/articles/cloudflare-l7-security-recommendations/#waf-custom-rules) get an expiration date. Lessons go into the harness's playbook. This closes the investigate, respond and learn loop from the [AI-era framework](https://blog.cloudflare.com/ai-era-framework/).

### Project Layout

Each big function lives in its own file, and each Worker in its own folder. A change to the analysis code cannot touch the write path, and a new evidence source is one new file:

```text
secops-harness/                      one repository, three Workers
├── packages/shared/                 types and the approval format, used by all three
│   ├── types.ts                     CaseParams, EvidenceItem, Claim, RuleChange
│   └── approval.ts                  sign and verify decisions (Web Crypto HMAC)
├── workers/gateway/                 public · no Cloudflare API tokens
│   ├── wrangler.jsonc               route, Access, Cron Trigger, binding to the orchestrator
│   └── src/
│       ├── index.ts                 router only
│       ├── intake/webhook.ts        verifies the notification secret
│       ├── intake/zero-wire.ts      analyst form: CVE ID and briefing URL
│       ├── intake/schedule.ts       periodic reviews
│       └── ui/approvals.ts          shows the exact request, signs the decision
├── workers/orchestrator/            private · no secrets
│   ├── wrangler.jsonc               Workflow, D1, R2, AI, binding to the broker
│   └── src/
│       ├── index.ts                 RPC entrypoint: openCase, getCase, decide
│       ├── workflow.ts              SecOpsCase: the order of stages, nothing else
│       ├── collect/                 one file per evidence source
│       │   ├── security-events.ts
│       │   ├── rules.ts
│       │   ├── intel.ts
│       │   ├── zero-wire.ts
│       │   └── impact.ts            matches of a deployed rule
│       ├── evidence-store.ts        R2 objects, SHA-256 hashes, D1 index
│       ├── analyze/
│       │   ├── model.ts             the only file that calls a model
│       │   └── specialists/         one prompt and output schema per angle
│       ├── validate.ts              schema, citations, allow-lists
│       └── propose/
│           ├── index.ts             picks the narrowest template
│           └── templates/           one file per rule template, with parameter checks
└── workers/cf-api/                  private · the only holder of API tokens
    ├── wrangler.jsonc               secrets, Durable Object, no routes
    └── src/
        ├── index.ts                 RPC entrypoint: read methods, dryRun, apply
        ├── read.ts                  fixed, allow-listed read calls
        ├── write.ts                 the one function that sends Rulesets API writes
        ├── policy.ts                managed zones, phases, rule ownership, change budget
        └── zone-lock.ts             ZoneChangeLock Durable Object
```

### Example Code

> **Workers, not Snippets.** The harness needs [bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/): Workflows, Durable Objects, D1, R2, Workers AI, service bindings and secrets. [Cloudflare Snippets](https://developers.cloudflare.com/rules/snippets/when-to-use/) are built for lightweight request logic and don't support bindings, so every component here is a Worker.

> **Illustrative only.** These examples show the shape of the harness, not a complete implementation. Generate `Env` with `wrangler types`, and check every API call against the documentation before you rely on it.

The configuration shows where privilege lives. The orchestrator binds storage, the model and the broker, but has no secrets. The broker has the secrets and a Durable Object, and nothing makes it reachable from the Internet:

```jsonc
// workers/orchestrator/wrangler.jsonc – no secrets, not reachable from the Internet
{
  "name": "secops-orchestrator",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "workers_dev": false,
  "preview_urls": false,
  "observability": { "enabled": true },
  "workflows": [{ "name": "secops-case", "binding": "SECOPS_CASE", "class_name": "SecOpsCase" }],
  "services": [{ "binding": "CF_API", "service": "secops-cf-api" }],
  "ai": { "binding": "AI" },
  "d1_databases": [{ "binding": "DB", "database_name": "secops", "database_id": "<D1_ID>" }],
  "r2_buckets": [{ "binding": "EVIDENCE", "bucket_name": "secops-evidence" }],
  "vars": { "AI_GATEWAY_ID": "secops" }
}
```

```jsonc
// workers/cf-api/wrangler.jsonc – the only Worker with Cloudflare API tokens
{
  "name": "secops-cf-api",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "workers_dev": false,
  "preview_urls": false,
  "observability": { "enabled": true },
  "durable_objects": { "bindings": [{ "name": "ZONE_LOCK", "class_name": "ZoneChangeLock" }] },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["ZoneChangeLock"] }],
  "vars": { "MANAGED_ZONES": "<ZONE_ID>,<ZONE_ID>" }
  // Secrets, set with `wrangler secret put`: CF_READ_TOKEN, CF_WRITE_TOKEN, APPROVAL_KEY
}
```

The shared types define what the analysis may use and what the broker may send. Each evidence item records where it came from and whether it was actually checked:

```ts
// packages/shared/types.ts (excerpt)
type EvidenceStatus =
  | "match" // checked: the data supports the finding
  | "no_match" // checked: nothing found
  | "absence_supported" // checked: the data supports absence
  | "not_checked"; // not collected – never read as "no match"

interface EvidenceItem {
  id: string; // crypto.randomUUID(); models cite this ID
  caseId: string;
  source: "security_analytics" | "rulesets_api" | "intel" | "threat_events" | "zero_wire";
  request: string; // exact query or endpoint, so it can be replayed
  sourceVersion: string; // e.g. the ruleset version at collection time
  collectedAt: string; // ISO 8601
  status: EvidenceStatus;
  summary: Record<string, unknown>; // compact, redacted facts: the only part a model reads
  r2Key: string; // raw response in R2, never sent to a model
  sha256: string; // integrity of the stored object
}

// A Rulesets API write, prepared by propose/ and shown to the approver exactly as it will be sent.
interface RuleChange {
  caseId: string;
  proposalId: string;
  stage: "log" | "block" | "rollback";
  zoneId: string;
  rulesetId: string;
  ruleId?: string; // set: PATCH this rule; unset: POST a new rule
  baseVersion: string; // ruleset version the proposal was built on
  body: string; // exact JSON, with ref "secops-<proposalId>" and a [secops-harness] description
}

type WriteResult = { dryRun: boolean; version?: string; ruleId?: string };
```

The only model call in the whole system. It receives a specialist definition and evidence, and returns untrusted JSON:

```ts
// workers/orchestrator/src/analyze/model.ts – the only file that calls a model.
// It never receives `env`, request headers or credentials.
import type { EvidenceItem, Specialist } from "@secops/shared";

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"; // supports JSON Mode

export async function askModel(ai: Ai, gatewayId: string, specialist: Specialist, evidence: EvidenceItem[]) {
  const facts = evidence.map(({ id, source, status, summary }) => ({ id, source, status, summary }));
  return ai.run(
    MODEL,
    {
      messages: [
        { role: "system", content: specialist.prompt }, // versioned prompt file
        { role: "user", content: JSON.stringify(facts) }, // redacted evidence only
      ],
      response_format: { type: "json_schema", json_schema: specialist.schema }, // claims with evidence IDs
      // No `tools`: the model cannot call anything.
    },
    { gateway: { id: gatewayId } }, // logging, rate limits and fallback in AI Gateway
  ); // Untrusted output: validate.ts decides what survives.
}
```

The Workflow only defines the order of stages. Every Cloudflare API call goes through the broker's service binding, and nothing is written before a signed decision arrives:

```ts
// workers/orchestrator/src/workflow.ts – the order of stages, nothing else.
import { WorkflowEntrypoint, WorkflowEvent, WorkflowStep } from "cloudflare:workers";
import type { Approval, CaseParams } from "@secops/shared";
import { collectEvidence, measureImpact } from "./collect";
import { analyze } from "./analyze";
import { validateClaims } from "./validate";
import { propose, promotionOf, rollbackOf } from "./propose";

const write = { retries: { limit: 3, delay: "30 seconds", backoff: "exponential" } } as const;

export class SecOpsCase extends WorkflowEntrypoint<Env, CaseParams> {
  async run(event: WorkflowEvent<CaseParams>, step: WorkflowStep) {
    const c = event.payload;
    const api = this.env.CF_API; // service binding to the broker; this Worker holds no tokens

    // Evidence first. Steps return R2 keys, hashes and IDs, not large payloads.
    const pkg = await step.do("collect evidence", () => collectEvidence(this.env, c));
    const claims = await step.do("analyze", () => analyze(this.env, pkg)); // the only AI step
    const valid = await step.do("validate", () => validateClaims(this.env, pkg, claims));
    if (!valid.ok) return { outcome: "insufficient_evidence" };

    // Code renders the change; the API validates it without persisting anything.
    const change = await step.do("propose", () => propose(this.env, c, valid.findings));
    await step.do("dry run", () => api.dryRun(change));

    // Nothing is written until a person signs. No answer in time means no change.
    const log = await this.decision(step, "approve log", "approve_log", "4 hours");
    if (!log) return { outcome: "not_approved" };
    const deployed = await step.do("deploy in log", write, () => api.apply(change, log));

    await step.sleep("observation window", "1 hour");
    const impact = await step.do("measure impact", () => measureImpact(this.env, c, deployed));

    // Second decision: Block or roll back. Both are prepared and dry-run before anyone decides.
    const block = promotionOf(change, deployed);
    const undo = rollbackOf(change, deployed);
    await step.do("dry run next", () => Promise.all([api.dryRun(block), api.dryRun(undo)]));
    const next = await this.decision(step, "block or roll back", "next_stage", "24 hours");
    if (next?.stage === "block") await step.do("promote to block", write, () => api.apply(block, next));
    if (next?.stage === "rollback") await step.do("roll back", write, () => api.apply(undo, next));
    return { outcome: next?.stage ?? "logging_only", impact };
  }

  // A signed decision from the gateway. A timeout throws, which counts as "no".
  private async decision(step: WorkflowStep, name: string, type: string, timeout: "4 hours" | "24 hours") {
    try {
      const { payload } = await step.waitForEvent<Approval>(name, { type, timeout });
      return payload.decision === "approve" ? payload : null;
    } catch {
      return null;
    }
  }
}
```

Decisions are signed by the gateway and verified by the broker. The orchestrator only passes them along:

```ts
// packages/shared/approval.ts – the gateway signs, the broker verifies. The orchestrator has no key.
import type { RuleChange } from "./types";

export type Approval = {
  caseId: string;
  proposalId: string;
  stage: "log" | "block" | "rollback";
  decision: "approve" | "reject";
  requestSha256: string; // the exact API request the approver saw
  approver: string; // from the Access identity, never from a form field
  expiresAt: string; // ISO 8601
  sig: string; // HMAC-SHA256 over every field above
};

const enc = new TextEncoder();
const toHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const fields = (a: Omit<Approval, "sig">) =>
  enc.encode([a.caseId, a.proposalId, a.stage, a.decision, a.requestSha256, a.approver, a.expiresAt].join("\n"));
const key = (secret: string, use: KeyUsage) =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [use]);

export async function requestDigest(c: RuleChange): Promise<string> {
  const text = [c.zoneId, c.rulesetId, c.ruleId ?? "new", c.body].join("\n");
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

export async function signApproval(secret: string, a: Omit<Approval, "sig">): Promise<Approval> {
  return { ...a, sig: toHex(await crypto.subtle.sign("HMAC", await key(secret, "sign"), fields(a))) };
}

export async function verifyApproval(secret: string, a: Approval): Promise<boolean> {
  return crypto.subtle.verify("HMAC", await key(secret, "verify"), fromHex(a.sig), fields(a));
}
```

The broker is the only code that can change a zone. It checks policy, the signature, the expiry and the request hash before it takes the zone's lock:

```ts
// workers/cf-api/src/index.ts – the only Worker that holds Cloudflare API tokens.
import { WorkerEntrypoint } from "cloudflare:workers";
import { requestDigest, verifyApproval, type Approval } from "@secops/shared/approval";
import type { RuleChange } from "@secops/shared";
import { assertAllowed, assertNoDrift } from "./policy";
import { rulesetsRequest } from "./write";
export { ZoneChangeLock } from "./zone-lock";

export default class CfApi extends WorkerEntrypoint<Env> {
  // Read methods (read.ts) take validated parameters and use CF_READ_TOKEN.

  async dryRun(change: RuleChange) {
    assertAllowed(this.env, change); // managed zones and phases, harness-owned rules, change budget
    return rulesetsRequest(this.env.CF_WRITE_TOKEN, change, { dryRun: true });
  }

  async apply(change: RuleChange, approval: Approval) {
    assertAllowed(this.env, change);
    // The approval must be genuine, current, positive and for exactly this request.
    if (!(await verifyApproval(this.env.APPROVAL_KEY, approval))) throw new Error("invalid signature");
    if (Date.parse(approval.expiresAt) < Date.now()) throw new Error("approval expired");
    if (approval.decision !== "approve" || approval.stage !== change.stage) throw new Error("wrong decision");
    if (approval.proposalId !== change.proposalId) throw new Error("wrong proposal");
    if (approval.requestSha256 !== (await requestDigest(change))) throw new Error("request changed after approval");

    const zone = this.env.ZONE_LOCK.get(this.env.ZONE_LOCK.idFromName(change.zoneId));
    const prior = await zone.applied(approval.sig);
    if (prior) return prior; // a retried step after a successful write
    if (!(await zone.acquire(change.caseId))) throw new Error("zone busy"); // the step retries later
    try {
      await assertNoDrift(this.env, change); // the ruleset still has the proposal's base version
      const result = await rulesetsRequest(this.env.CF_WRITE_TOKEN, change, { dryRun: false });
      await zone.record(approval.sig, result);
      return result;
    } finally {
      await zone.release(change.caseId);
    }
  }
}
```

If someone changed the ruleset after the proposal, the drift check stops the write and the case needs a fresh proposal. If the broker fails between the write and the record, the retry stops at the same check and alerts a person instead of writing twice.

Every write goes through one function. It sends the approved body byte for byte, first with `dry_run=true` and, after approval, without it:

```ts
// workers/cf-api/src/write.ts – the one function that sends Rulesets API writes.
import type { RuleChange, WriteResult } from "@secops/shared";

const API = "https://api.cloudflare.com/client/v4";

export async function rulesetsRequest(token: string, c: RuleChange, { dryRun }: { dryRun: boolean }): Promise<WriteResult> {
  // New rule: POST to the ruleset. Existing rule: PATCH that rule. Never PUT, never DELETE.
  const path = `/zones/${c.zoneId}/rulesets/${c.rulesetId}/rules${c.ruleId ? `/${c.ruleId}` : ""}`;
  const res = await fetch(`${API}${path}${dryRun ? "?dry_run=true" : ""}`, {
    method: c.ruleId ? "PATCH" : "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: c.body, // exactly what the approver saw
  });
  if (!res.ok) throw new Error(`Rulesets API ${res.status}: ${await res.text()}`); // 429 and 5xx: the step retries
  if (dryRun) return { dryRun: true }; // a successful dry run returns result: null
  const { result } = await res.json<{ result: { version: string; rules: { id: string; ref: string }[] } }>();
  const ref = JSON.parse(c.body).ref as string;
  return { dryRun: false, version: result.version, ruleId: result.rules.find((r) => r.ref === ref)?.id };
}
```

A Durable Object per zone makes sure that two cases never change the same zone at once, and that each approval is used only once:

```ts
// workers/cf-api/src/zone-lock.ts – one instance per zone (idFromName(zoneId)).
import { DurableObject } from "cloudflare:workers";
import type { WriteResult } from "@secops/shared";

type Lock = { caseId: string; until: number };

export class ZoneChangeLock extends DurableObject<Env> {
  // One case changes a zone at a time. The lock expires if its holder disappears.
  async acquire(caseId: string, ttlMs = 15 * 60_000): Promise<boolean> {
    const lock = await this.ctx.storage.get<Lock>("lock");
    if (lock && lock.caseId !== caseId && lock.until > Date.now()) return false;
    await this.ctx.storage.put("lock", { caseId, until: Date.now() + ttlMs });
    return true;
  }

  async release(caseId: string): Promise<void> {
    const lock = await this.ctx.storage.get<Lock>("lock");
    if (lock?.caseId === caseId) await this.ctx.storage.delete("lock");
  }

  // A retried step gets the recorded result back instead of a second write.
  async applied(sig: string) {
    return this.ctx.storage.get<WriteResult>(`applied:${sig}`);
  }

  async record(sig: string, result: WriteResult): Promise<void> {
    await this.ctx.storage.put(`applied:${sig}`, result);
  }
}
```

### Scaling, Debugging and Extending

Each part is a documented Developer Platform primitive used as intended, and the risky parts are small and isolated.

**Scaling**

- **One Workflow instance per case.** Cases run independently and retry step by step. An instance that waits for an approval is in the `waiting` state, which doesn't count toward [Workflows concurrency limits](https://developers.cloudflare.com/workflows/reference/limits/). A case can wait hours for a person without holding up the others.
- **Steps pass references, not payloads.** Step results are size-limited and stored for replay, so collectors write raw responses to R2 and return only keys and hashes.
- **Intake absorbs bursts.** `openCase()` drops duplicates of an open case, keyed on zone and signal type in D1. If alerts arrive in storms, put a [Queue](https://developers.cloudflare.com/queues/) between intake and the orchestrator.
- **The broker owns the API budget.** The Cloudflare API allows [1,200 requests per five minutes per user](https://developers.cloudflare.com/fundamentals/api/reference/limits/), counted across the dashboard, API keys and API tokens. The broker is the one place to cache reads per case and back off on HTTP 429, and Workflow step retries with exponential backoff do the rest.
- **Changes serialize per zone, not globally.** Each zone has its own Durable Object, so many zones can change in parallel.

**Debugging**

- **Every step is recorded.** `wrangler workflows instances describe secops-case <ID> --step-output` shows what each step returned. `pause`, `restart` and `terminate` handle a stuck case ([Wrangler commands](https://developers.cloudflare.com/workflows/reference/wrangler-commands/)).
- **One case, one ID.** Every log line is structured JSON with `caseId`, `step` and `proposalId`. With [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) enabled on all three Workers, you can follow one case through all of them.
- **Analysis is replayable.** Evidence packages never change. Run `analyze/` against last month's packages with a new prompt or model, and compare the claims before you ship the change. Prompt changes then get regression tests like any other code.
- **Model calls are visible.** AI Gateway logs show each prompt, response, latency and error.

**Extending**

- A new evidence source is one file in `collect/`, plus one read method in the broker.
- A new analysis angle is one prompt and schema in `analyze/specialists/`.
- A new kind of change is one template in `propose/templates/`, plus a policy entry in the broker.
- Pure modules such as validation, templates and policy get fast unit tests. The Workflow gets [Vitest Workflow tests](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/#workflows). Each Worker ships on its own, with [versions and gradual deployments](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/).

> **Start read-only.** For the first weeks, deploy the broker with read methods only and without the write token. The harness collects evidence and writes reports. Add `dryRun()` next, then `apply()` in Log, then promotion. Take each step only once the harness's output matches what your team would have concluded.

### Feeding the Harness: Zero Wire and Threat Intelligence

#### Zero Wire

[Zero Wire](https://radar.cloudflare.com/zero-wire) on Cloudflare Radar is a public hub of briefings on critical vulnerabilities in Internet-facing software ([announcement](https://blog.cloudflare.com/zero-wire/)). Each briefing:

- explains the issue in plain language and says what to do now
- links evidence such as CISA's Known Exploited Vulnerabilities catalog
- charts WAF managed rule matches across Cloudflare's network
- states whether a WAF rule is available, without enabling anything for you
- includes a ready-made prompt that an AI agent can use to assess your exposure read-only

At the time of writing, no API or machine-readable feed for Zero Wire is documented. The harness therefore takes it in through intake triggered by an analyst:

1. An engineer picks a briefing from "Needs attention" and submits its CVE ID and URL.
2. The harness snapshots the briefing into the evidence package. Its read-only prompt becomes the starting point for the exposure check.
3. Collectors check whether the relevant managed rule is enabled and with which action, and whether it has matched traffic on your zones. They also check whether your inventory runs the affected technology.
4. If you are exposed, the proposal is a compensating control, typically setting the relevant managed rule to Block. It comes with an expiration date and a reminder to patch. As Zero Wire itself points out, a WAF mitigation only covers the traffic that passes through it.

#### Threat Intelligence

The [Intel APIs](https://developers.cloudflare.com/security-center/intel-apis/) enrich the evidence package:

- **IP, ASN and domain intelligence** for the most active clients: `/accounts/{account_id}/intel/ip`, `/intel/asn/{asn}` and `/intel/domain`.
- **Cloudforce One [Threat Events](https://developers.cloudflare.com/security-center/cloudforce-one/)** for actor and campaign context: `/accounts/{account_id}/cloudforce-one/events`.
- **On the request path,** the [threat intelligence detection](https://developers.cloudflare.com/waf/detections/threat-intelligence/) fields add the same context to individual requests.

#### Logs

CISA recommends centralizing logs in a separate SIEM that is protected from tampering.

- **Delivery.** [Logpush](https://developers.cloudflare.com/logs/logpush/) delivers HTTP request and firewall event logs to R2 or your SIEM.
- **Filtering and redaction.** [Transformers](https://developers.cloudflare.com/logs/logpush/transformers/) filter, reshape and redact the logs before export.
- **Fail-closed.** Transformers never send a batch that wasn't transformed ([announcement](https://blog.cloudflare.com/transformers-on-logpush/)).

#### Interactive Investigation

For ad-hoc questions, analysts can use the [Cloudflare API MCP server](https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/) or the [Cloudflare `cf` CLI](https://blog.cloudflare.com/cloudflare-cf-cli-launch). The first reaches the whole Cloudflare API through a few Code Mode tools, the same setup as the [AI Agent Playbook for WAF Reviews](/articles/cloudflare-l7-security-recommendations/#ai-agent-playbook-for-waf-reviews).

Keep the two paths separate. Exploration may be model-driven, but the harness's write path is fixed code.

### What Not to Automate

- **No unattended blocks.** Every change needs an (human-in-the-loop) approval, and promotion from Log to Block needs another.
- **No ruleset `PUT`.** A `PUT` replaces every rule in a ruleset, so patch single rules instead.
- **No deletions without an explicit yes,** and no edits to rules that a Cloudflare product manages.
- **No token within the model's reach.** Models see evidence. Only the broker holds API tokens, and it writes only with a signed approval for the exact request.
- **Expiry on temporary rules.** Emergency rules are reviewed or removed on a schedule.
- **Limits on the harness itself.** The broker caps changes per zone per hour, and the harness alerts on its own errors.
- **Pre-approved containment only for named people.** CISA recommends designating authorized users for pre-approved, tested containment actions. In the harness, that means a short list of rule templates and an Access group, never a model's decision.

---

## Build It with Your Agent

The **Agentic SecOps Harness Build Spec** is a Markdown instruction file for coding agents such as Claude Code, Codex, Cursor or OpenCode. It guides the agent through building the harness described above in your own Cloudflare account:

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

## Mapping to CISA and Microsoft Recommendations

| **RECOMMENDATION** | **SOURCE** | **ON CLOUDFLARE** |
| --- | --- | --- |
| Limit internet-facing assets; use compensating controls where exposure must remain | CISA, Microsoft | Access and Tunnel for internal apps; origin lockdown; WAF managed rules |
| Prioritize the highest-risk vulnerabilities (BOD 26-04) | CISA | Zero Wire intake in the harness; managed rules and WAF Attack Score as a compensating control |
| Phishing-resistant MFA; eliminate legacy authentication | CISA, Microsoft | Identity provider and Access policies; leaked credentials detection with resets at the origin |
| Switch the WAF to prevention mode after tuning | Microsoft | Managed rules, WAF Attack Score and signatures in Block after a Log phase |
| Least privilege for public-facing appliances and service principals | CISA | Scoped, expiring, IP-filtered API tokens; Access service tokens |
| Segment networks; limit lateral movement | CISA, Microsoft | Per-application Access instead of VPN; device posture checks |
| Restrict outbound connections from servers | Microsoft | Gateway egress policies; Gateway HTTP logs to hunt for `boto` and `rclone` |
| Honeypots, decoys and tarpits | Microsoft | Workers and Snippets that serve decoys and delays |
| Monitor for high-volume bursts | CISA | Rate limiting by JA4 or session; Security Events alerts feeding the harness |
| Centralize logs in a SIEM protected from tampering | CISA | Logpush with Transformers |
| Rehearsed playbooks; designated people for pre-approved containment | CISA | Harness approvals bound to an Access group; pre-approved rule templates |

---

## Getting Started Checklist

**Clients**

- [Inventory](https://developers.cloudflare.com/api-shield/security/api-discovery/) every hostname and [label](https://developers.cloudflare.com/api-shield/management-and-monitoring/endpoint-labels/) it as browser, API, mobile or internal.
- For APIs and mobile apps:
  - set up a JWT Validation token configuration
  - write a rule that rejects missing or invalid tokens on API hostnames
  - plan tokens that are bound to attestation
- For browsers:
  - add Turnstile to sign-in, sign-up, password reset and checkout
  - run Precursor in Monitor mode, then selectively switch it to Armed

**Edge**

- Apply the baseline from [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/): managed rules in Block, an Attack Score rule and a bot score rule.
- Add rate limiting rules for authentication endpoints and for clients that generate errors, keyed on JA4 or a session identifier.
- Block requests for sensitive files. Review response custom rules and Sensitive Data Detection.

**Origin**

- Enable leaked credentials detection and its Managed Transform, and handle the header in your sign-in flow.
- Lock the origin to Cloudflare.
- Rotate exposed secrets. Scope API tokens, set their expiration and filter them by IP.

**Internal and workforce**

- Put every admin panel and internal tool behind Access and a Tunnel.
- Require phishing-resistant MFA.
- Replace network-level VPN access with per-application access.
- Route server and CI egress through Gateway. Hunt its HTTP logs for `rclone` and `boto` user agents, and keep Do Not Inspect exceptions narrow.

**Harness**

- Start read-only: a broker with read methods only, evidence collection and reports.
- Add dry runs and signed approvals. Deploy in Log first.
- Send logs to your SIEM with Logpush and Transformers.
- Repeat the [AI Agent Playbook for WAF Reviews](/articles/cloudflare-l7-security-recommendations/#ai-agent-playbook-for-waf-reviews) on a schedule.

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
