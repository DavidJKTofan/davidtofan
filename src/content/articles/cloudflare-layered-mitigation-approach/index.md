---
title: "Layered Mitigation Approach: Client, Network, Backend"
date: 2026-12-16
modified: 2026-12-17
description: "How to combine client, network and backend signals with Cloudflare to mitigate fraud and agentic attacks, with an example security rules logic flow."
tags: ["application security", "cloudflare"]
type: "article"
---

Fraud and agentic attacks rarely give themselves away in a single request, and no single control stops them. A bot score, a challenge and application logic each see only part of the picture. This article describes how to combine them into one layered approach with Cloudflare, and ends with an example security rules logic flow.

It builds on two other articles:

- [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/) holds the individual WAF rules, expressions and settings. This article links to its sections instead of repeating them.
- [Defending Against Agentic AI Attacks with Cloudflare](/articles/defending-against-agentic-ai-attacks-cloudflare/) applies the [same model](/articles/defending-against-agentic-ai-attacks-cloudflare/#the-layered-model-client--edge--origin) to autonomous attack frameworks such as ARTEX, and adds identity-gated access for internal tools and an agentic SecOps harness.

Some features mentioned require Enterprise add-ons, such as [Bot Management](https://developers.cloudflare.com/bots/plans/bm-subscription/), [API Shield](https://developers.cloudflare.com/api-shield/) and [Advanced Rate Limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/#availability).

---

## TL;DR

- **Classify the client first.** Browsers, native apps and internal tools need different controls. A rule built for browser traffic shouldn't decide about your own mobile app, and admin or partner tools belong behind an identity gate.
- **Don't trust a single signal.** Let the verified bots and trusted callers you want through first. Then weigh the bot score against detection IDs, Attack Score and Application Profiles instead of blocking on the score alone, and rate limit every lane.
- **Hold apps and APIs to a positive security model.** Attestation-backed, short-lived JWTs validated at the edge replace guesswork, so the heuristics only have to work for browsers.
- **Use client-side signals in browsers.** Turnstile with Siteverify on identity flows, pre-clearance for the web app's API calls, and Precursor across the session.
- **Let the network aggregate.** Count by session, JWT claim, TLS fingerprints or Clearance UUID instead of IP address, and enforce rules on both requests and responses.
- **Let the backend decide and report back.** Forward signal headers to the application, and have it return headers that Cloudflare counts or blocks on.

---

## The Three Layers

Every request crosses three layers that can contribute to a decision:

1. **Client**: what kind of client this is, and what it can prove.
2. **Network**: what Cloudflare's edge observes about this request, this client and the wider Internet, and the policy it enforces in both directions (request and response).
3. **Backend**: who the user is, what the account may do, and what the action is worth.

Each layer sees what the others can't. Combined, they allow strict controls where they are safe, and decisions in context where they are not.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 424" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Layered mitigation across client, network and backend. Clients: web browsers provide client-side signals from Turnstile, Precursor and JavaScript Detections, and can solve challenges. Native apps and APIs follow a positive security model and prove their identity with attestation-backed JWTs and mTLS. On Cloudflare's network, requests pass through signals, aggregation and request rules, then optional Snippets and Workers. The request reaches the backend with signal headers and the Siteverify result. The application combines them with the account, the session and the value of the action to allow, step up, review or reset, and sends signals back in response headers, for example x-auth-result: failed. Response rules on Cloudflare's network block, log, count or replace responses before the client receives the response, a challenge or a block. Response information also updates the counters that act on the client's next request.">
<title>Layered mitigation across client, network and backend</title>
<style>.lm-t{fill:currentColor;font-size:14px;font-weight:600}.lm-s{fill:currentColor;font-size:12px;opacity:.7}.lm-e{fill:currentColor;font-size:11.5px;opacity:.75}.lm-c{fill:#f6821f;font-size:11.5px;font-weight:600}.lm-k{fill:currentColor;font-size:11px;font-weight:600;letter-spacing:.07em;opacity:.55}.lm-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.lm-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.lm-dbox{fill:none;stroke:currentColor;stroke-opacity:.45;stroke-width:1.2;stroke-dasharray:4 3}.lm-cf{fill:#f6821f;fill-opacity:.08;stroke:#f6821f;stroke-width:1.5}.lm-cfd{fill:#f6821f;fill-opacity:.04;stroke:#f6821f;stroke-width:1.4;stroke-dasharray:5 3}.lm-cfgrp{fill:#f6821f;fill-opacity:.03;stroke:#f6821f;stroke-opacity:.65;stroke-width:1.2;stroke-dasharray:6 4}.lm-ln{fill:none;stroke:currentColor;stroke-opacity:.6;stroke-width:1.3}.lm-lc{fill:none;stroke:#f6821f;stroke-width:1.6}.lm-la{fill:none;stroke:#f6821f;stroke-width:1.4;stroke-dasharray:4 3}</style>
<defs><marker id="lm1a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.6"/></marker><marker id="lm1c" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="#f6821f"/></marker></defs>
<text x="16" y="22" class="lm-k">1 · CLIENT</text>
<text x="224" y="22" class="lm-kc">2 · CLOUDFLARE NETWORK</text>
<text x="588" y="22" class="lm-k">3 · BACKEND</text>
<rect x="8" y="40" width="184" height="92" rx="6" class="lm-box"/>
<text x="100" y="62" text-anchor="middle" class="lm-t">Web browsers</text>
<text x="100" y="82" text-anchor="middle" class="lm-s">client-side signals</text>
<text x="100" y="100" text-anchor="middle" class="lm-c">Turnstile · Precursor · JSD</text>
<text x="100" y="119" text-anchor="middle" class="lm-s">challenges work here</text>
<rect x="8" y="148" width="184" height="92" rx="6" class="lm-box"/>
<text x="100" y="170" text-anchor="middle" class="lm-t">Native apps &amp; APIs</text>
<text x="100" y="190" text-anchor="middle" class="lm-s">positive security model</text>
<text x="100" y="208" text-anchor="middle" class="lm-c">attestation → JWT · mTLS</text>
<text x="100" y="227" text-anchor="middle" class="lm-s">no challenges, no JSD</text>
<rect x="8" y="318" width="184" height="58" rx="6" class="lm-dbox"/>
<text x="100" y="342" text-anchor="middle" class="lm-t">Client receives</text>
<text x="100" y="361" text-anchor="middle" class="lm-s">response · challenge · block</text>
<path d="M192,86 H214" class="lm-ln" marker-end="url(#lm1a)"/>
<path d="M192,194 H214" class="lm-ln" marker-end="url(#lm1a)"/>
<rect x="216" y="32" width="304" height="356" rx="8" class="lm-cfgrp"/>
<rect x="228" y="42" width="272" height="50" rx="6" class="lm-cf"/>
<text x="364" y="63" text-anchor="middle" class="lm-t">Signals</text>
<text x="364" y="81" text-anchor="middle" class="lm-s">bot score · JA4 · Attack Score · intel</text>
<rect x="228" y="106" width="272" height="50" rx="6" class="lm-cf"/>
<text x="364" y="127" text-anchor="middle" class="lm-t">Aggregation</text>
<text x="364" y="145" text-anchor="middle" class="lm-s">counters by IP, JA4, session, JWT claim</text>
<rect x="228" y="170" width="272" height="50" rx="6" class="lm-cf"/>
<text x="364" y="191" text-anchor="middle" class="lm-t">Request rules</text>
<text x="364" y="209" text-anchor="middle" class="lm-s">custom · rate limiting · JWT · managed</text>
<rect x="228" y="234" width="272" height="50" rx="6" class="lm-cfd"/>
<text x="364" y="255" text-anchor="middle" class="lm-t">Snippets &amp; Workers</text>
<text x="364" y="273" text-anchor="middle" class="lm-s">custom logic, both directions</text>
<rect x="228" y="318" width="272" height="58" rx="6" class="lm-cf"/>
<text x="364" y="341" text-anchor="middle" class="lm-t">Response rules</text>
<text x="364" y="361" text-anchor="middle" class="lm-s">block or log · count · replace errors</text>
<path d="M364,92 V104" class="lm-lc" marker-end="url(#lm1c)"/>
<path d="M364,156 V168" class="lm-lc" marker-end="url(#lm1c)"/>
<path d="M364,220 V232" class="lm-lc" marker-end="url(#lm1c)"/>
<path d="M228,332 H222 V131 H226" class="lm-la" marker-end="url(#lm1c)"/>
<path d="M500,259 H578" class="lm-lc" marker-end="url(#lm1c)"/>
<text x="540" y="240" text-anchor="middle" class="lm-e">request +</text>
<text x="540" y="252" text-anchor="middle" class="lm-e">signals</text>
<rect x="580" y="40" width="172" height="250" rx="6" class="lm-box"/>
<text x="666" y="64" text-anchor="middle" class="lm-t">Application logic</text>
<text x="666" y="90" text-anchor="middle" class="lm-k">RECEIVES</text>
<text x="666" y="107" text-anchor="middle" class="lm-s">signal headers</text>
<text x="666" y="123" text-anchor="middle" class="lm-s">Siteverify result</text>
<text x="666" y="148" text-anchor="middle" class="lm-k">KNOWS</text>
<text x="666" y="165" text-anchor="middle" class="lm-s">account · session</text>
<text x="666" y="181" text-anchor="middle" class="lm-s">value of the action</text>
<text x="666" y="206" text-anchor="middle" class="lm-k">DECIDES</text>
<text x="666" y="223" text-anchor="middle" class="lm-s">allow · step up</text>
<text x="666" y="239" text-anchor="middle" class="lm-s">review · reset</text>
<text x="666" y="264" text-anchor="middle" class="lm-k">SENDS BACK</text>
<text x="666" y="280" text-anchor="middle" class="lm-c">x-auth-result: failed</text>
<path d="M666,290 V346 H503" class="lm-ln" marker-end="url(#lm1a)"/>
<text x="588" y="338" text-anchor="middle" class="lm-e">response + signals</text>
<path d="M228,362 H194" class="lm-lc" marker-end="url(#lm1c)"/>
<rect x="16" y="402" width="14" height="10" rx="2" class="lm-cf"/>
<text x="36" y="411" class="lm-e">Cloudflare</text>
<rect x="126" y="402" width="14" height="10" rx="2" class="lm-box"/>
<text x="146" y="411" class="lm-e">your clients and backend</text>
<path d="M316,407 H340" class="lm-la"/>
<text x="348" y="411" class="lm-e">response information updates counters for the next request</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">Each layer sees what the others can't. The client proves what it is, the network adds and aggregates signals and enforces rules in both directions, and the backend makes the final call and reports back.</figcaption>
</figure>

## Client: Separate Web from Mobile and APIs

Classify the client surface before trusting a score. Browsers, native apps and internal tools need different controls:

- **Separate the surfaces.** Serve browser and API traffic from their own hostnames or path prefixes, such as `www.` and `api.`, so every rule can target one surface. See [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis) and [Block Fallthrough API Requests](/articles/cloudflare-l7-security-recommendations/#block-fallthrough-api-requests).
- **Mobile apps and APIs: positive security model.** A native app can't run [JavaScript Detections](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/) or solve a challenge, and Bot Management [can be more sensitive to mobile traffic](https://developers.cloudflare.com/waf/custom-rules/use-cases/challenge-bad-bots/#adjust-for-mobile-traffic). Have the client prove its identity instead: the app attests itself with [Apple App Attest](https://developer.apple.com/documentation/devicecheck) or [Google Play Integrity](https://developer.android.com/google/play/integrity), your backend issues short-lived JWTs only to attested installs, and [JWT Validation](/articles/cloudflare-l7-security-recommendations/#enforce-jwt-validation) checks every request at the edge. Add [Schema Validation](https://developers.cloudflare.com/api-shield/security/schema-validation/) and, for clients you control, [mTLS](/articles/cloudflare-l7-security-recommendations/#mutual-tls-authentication). A request without a valid token is blocked, whatever its bot score.
- **Internal and partner tools: identity first.** Admin consoles, partner portals and file-transfer interfaces serve a known set of callers, so they don't need bot heuristics at all. Put them behind an [identity-gated edge](https://developers.cloudflare.com/reference-architecture/architectures/identity-gated-edge/): [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) authenticates every caller before the application, and [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) or a restricted origin connection leaves no path around it. The application still authorizes every action, because Access controls who gets in, not what each record allows (see [Internal Tools and Admin Panels](/articles/defending-against-agentic-ai-attacks-cloudflare/#internal-tools-and-admin-panels-the-identity-gated-edge)). Match the credential to the caller:
  - People sign in through your identity provider, with MFA.
  - Each service or autonomous agent gets its own [service token](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/) or [mTLS](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/mutual-tls-authentication/) certificate.
  - Agents that act for a user use [Managed OAuth](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/) (beta).
- **Then focus on the web.** Once app and API traffic is held to a positive model, and internal tools to an identity gate, the heuristic controls (bot score, challenges, client-side signals) only need to work for browsers, where they work best.
- **Browsers: client-side signals.** [Turnstile](/articles/cloudflare-l7-security-recommendations/#turnstile) protects sign-in, sign-up and password reset; validate every token server-side with [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/). With [pre-clearance](https://developers.cloudflare.com/cloudflare-challenges/concepts/clearance/#pre-clearance-support-in-turnstile), a solved widget also issues a `cf_clearance` cookie that later WAF challenges on the same zone honor. [Precursor](https://developers.cloudflare.com/cloudflare-challenges/precursor/) collects client-side signals throughout the session: in Armed mode they influence the bot score and can invalidate clearance mid-session. Start in Monitor mode. Sign-in pages in an app's WebView can [use Turnstile](https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/) too.

> _**Note**: allowing your own app by its JA3/JA4 fingerprint is tempting, but Cloudflare [advises against it](https://developers.cloudflare.com/bots/concepts/feedback-loop/#recommendations-after-submitting-a-false-positive) for apps that may be abused. A fingerprint identifies a TLS library, not your app._

## Network: Add, Aggregate and Enforce

Cloudflare's network adds signals that no single client or backend can produce. It enforces policy before a request reaches the backend, and again before a response reaches the client:

- **Signals.** [Bot score](https://developers.cloudflare.com/bots/concepts/bot-score/) and [detection IDs](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/), JA3/JA4 fingerprints, [WAF Attack Score](https://developers.cloudflare.com/waf/detections/attack-score/), [leaked credentials](https://developers.cloudflare.com/waf/detections/leaked-credentials/), [threat intelligence](https://developers.cloudflare.com/waf/detections/threat-intelligence/), and the JWT Validation results from the client layer. A bot score of 30 to 99 means the client looks like a human using a browser. It says nothing about intent, so keep evaluating.
- **Aggregation.** A single request rarely gives fraud away; a pattern does. [Rate limiting rules](/articles/cloudflare-l7-security-recommendations/#rate-limiting-rules) count by IP, JA4, header, cookie, [JWT claim](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/#requirements-for-using-claims-inside-a-json-web-token-jwt) or the [Clearance UUID](https://developers.cloudflare.com/cloudflare-challenges/concepts/clearance/#cf_clearance-cookies) (`http.request.clearance.uuid`), so a limit follows the session or the account instead of a shared IP address. [Sequence rules](https://developers.cloudflare.com/bots/additional-configurations/sequence-rules/) check the order of requests, and [JA4 Signals](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/signals-intelligence/) describe a fingerprint across Cloudflare's whole network.
- **Request-side enforcement.** [WAF custom rules](/articles/cloudflare-l7-security-recommendations/#waf-custom-rules), rate limiting rules, API Shield and [WAF managed rules](/articles/cloudflare-l7-security-recommendations/#waf-managed-rules) run in a [fixed order](/articles/cloudflare-l7-security-recommendations/#order-of-execution-phases) before anything reaches the backend.
- **Response-side enforcement.** [Response custom rules](https://developers.cloudflare.com/waf/response-firewall/) (three per zone, on every plan) block or log responses by status code, content type, headers and cookies. Rate limiting rules can [count by response code and headers](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/#increment-counter-when) (Business and above). [Custom error rules](/articles/cloudflare-l7-security-recommendations/#serve-generic-error-responses) replace verbose errors.
- **Custom logic.** When a rule isn't enough, [Snippets](https://developers.cloudflare.com/rules/snippets/when-to-use/) handle lightweight request and response logic, such as checking a token or setting a header. [Workers](https://developers.cloudflare.com/workers/) handle anything that needs state, [bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/) or a call to another service, such as Siteverify.

## Backend: Decide with Application Context

The backend knows what the network can't: whether the password was correct, how old the account is, how it usually behaves, and what the action is worth. Give it the network's signals, and let it report back:

- **Forward signals.** With Bot Management, the _Add bot protection headers_ [Managed Transform](https://developers.cloudflare.com/rules/transform/managed-transforms/reference/#add-bot-protection-headers) sends `cf-bot-score`, `cf-verified-bot`, `cf-ja3-hash` and `cf-ja4` to the origin. _Add leaked credentials checks header_ sends `Exposed-Credential-Check` (see [Mitigate Authentication Requests](/articles/cloudflare-l7-security-recommendations/#mitigate-authentication-requests)). [Request Header Transform Rules](https://developers.cloudflare.com/rules/transform/request-header-modification/) forward any other field, such as `cf.waf.score`. Siteverify returns the Turnstile result and, on Enterprise, an [Ephemeral ID](https://developers.cloudflare.com/turnstile/additional-configuration/ephemeral-id/) that links attempts from one device across IP addresses.
- **Decide with context.** Allow, require step-up MFA, hold a payment for review, or force a password reset. A signal that would cause false positives as a blanket edge rule becomes precise next to the account history: a low bot score on a page view and the same score on a first high-value transfer call for different responses.
- **Send signals back.** The backend can tell the network what it learned through a response header, and Cloudflare acts on it:
  - A rate limiting rule counts only the responses that carry the header, then challenges or blocks the client's next requests at the edge. For example, the backend sets `x-auth-result: failed` on a rejected sign-in, even when the status code is `200`. As the counting expression of a rule on `/login` keyed on IP or JA4:

    ```text
    (http.request.uri.path eq "/login" and http.request.method eq "POST" and any(http.response.headers["x-auth-result"][*] eq "failed"))
    ```

  - With [complexity-based rate limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/request-rate/#complexity-based-rate-limiting) (Enterprise with Advanced Rate Limiting), the backend scores what each request cost it, and Cloudflare enforces a budget per client.
  - A response custom rule blocks what should never leave. For example, the backend labels responses that contain internal data, and a rule blocks any such response on a public hostname: a safety net for a routing or authorization bug.

> _**Note**: these headers reach the client unless removed, so use names and values that reveal nothing useful. [Response Header Transform Rules](https://developers.cloudflare.com/rules/transform/response-header-modification/) run [before rate limiting](https://developers.cloudflare.com/ruleset-engine/reference/phases-list/#response-phases) reads response headers, so a header removed there never reaches the counter. Signal headers forwarded to the origin are only trustworthy when it accepts traffic exclusively from Cloudflare: see [Origin Server Protection](/articles/cloudflare-l7-security-recommendations/#origin-server-protection)._


## Example: Security Rules Logic Flow

The flow below puts the three layers together. It classifies the client surface first and puts internal and partner tools behind an identity gate. On the public web, it lets the verified bots and trusted callers you want through, then weighs the bot score against more signals. After that, it narrows by endpoint, session, account and value. Rate limiting applies in every lane.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 750" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Example security rules logic flow. An incoming request is first classified by client surface. Internal and partner tools, such as admin consoles and partner portals, sit behind an identity-gated edge: Cloudflare Access requires SSO with MFA for people and a service token or mTLS for services and agents, and Tunnel leaves no path to the origin around Access. Authorized callers are allowed and anonymous ones are denied. Web frontend: first check for trusted automation. Skip the verified bot categories you want, such as search engines, monitoring and feed fetchers, and your own services and partners identified by mTLS or an IP list. Block unwanted verified bots, such as AI training crawlers. Everything else gets a bot score. Scores 1 to 29 are combined with more signals, such as detection IDs, JA4 Signals, ASN, corporate proxy, Attack Score, leaked credentials and the schema profile, to allow, rate limit, challenge or block, because no single signal decides. Scores 30 to 99 continue to the endpoint check. Identity endpoints such as login, signup and password reset use Turnstile with server-side Siteverify and an ephemeral ID, then allow or block. Value endpoints such as payments and transfers use velocity checks with limits per session, account and action, then allow, step up or block. Other authenticated calls need recent client proof, a valid cf_clearance cookie checked by a challenge action, then allow, step up or block. Native app and API: do not reuse the web rules. First check for the genuine app through platform attestation and a short-lived JWT. App API calls use JWT Validation with schema checks and limits by claim, then allow or block. Logins in a WebView use Turnstile with Siteverify and an ephemeral ID, then allow or block. Rate limiting applies in every lane and caps operations per IP, JA4, session or JWT claim, including skipped verified bots and partners, because it runs after custom rules. Allowed requests reach the backend with forwarded signals, and the application makes the final call. Every block and challenge is logged for review and tuning.">
<title>Example security rules logic flow</title>
<style>.lf-t{fill:currentColor;font-size:13px;font-weight:600}.lf-t2{fill:currentColor;font-size:12.5px;font-weight:600}.lf-f{fill:currentColor;font-size:12px;font-weight:600}.lf-s{fill:currentColor;font-size:11px;opacity:.72}.lf-p{fill:currentColor;font-size:10.5px;font-weight:600}.lf-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.lf-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.lf-hd{fill:#f6821f;fill-opacity:.1;stroke:#f6821f;stroke-width:1.2}.lf-ft{fill:#f6821f;fill-opacity:.07}.lf-rl{fill:#f6821f;fill-opacity:.04;stroke:#f6821f;stroke-opacity:.8;stroke-width:1.2;stroke-dasharray:5 3}.lf-acc{fill:#f6821f}.lf-ln{fill:none;stroke:currentColor;stroke-opacity:.55;stroke-width:1.3}.lf-ok{fill:#1f9d55;fill-opacity:.16;stroke:#1f9d55;stroke-width:1.2}.lf-no{fill:#d64541;fill-opacity:.16;stroke:#d64541;stroke-width:1.2}.lf-up{fill:#e0a100;fill-opacity:.18;stroke:#d99a00;stroke-width:1.2}</style>
<defs><marker id="lf2a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.55"/></marker></defs>
<rect x="250" y="8" width="260" height="46" rx="6" class="lf-box"/>
<text x="380" y="26" text-anchor="middle" class="lf-kc">INCOMING REQUEST</text>
<text x="380" y="44" text-anchor="middle" class="lf-t">Which client surface is this?</text>
<path d="M380,54 V66 H239 V78" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M380,66 H621 V78" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M480,66 V261 H488" class="lf-ln" marker-end="url(#lf2a)"/>
<rect x="8" y="80" width="462" height="26" rx="4" class="lf-hd"/>
<text x="20" y="97" class="lf-kc">WEB FRONTEND</text>
<text x="458" y="97" text-anchor="end" class="lf-s">browser signals available</text>
<rect x="490" y="80" width="262" height="26" rx="4" class="lf-hd"/>
<text x="502" y="97" class="lf-kc">INTERNAL &amp; PARTNER</text>
<text x="740" y="97" text-anchor="end" class="lf-s">known identities</text>
<text x="12" y="124" class="lf-s">Verified bots and trusted callers first:</text>
<text x="494" y="124" class="lf-s">Admin consoles, partner portals:</text>
<rect x="8" y="134" width="180" height="66" rx="6" class="lf-box"/>
<text x="98" y="155" text-anchor="middle" class="lf-t">Trusted automation?</text>
<text x="98" y="173" text-anchor="middle" class="lf-s">verified bot category</text>
<text x="98" y="189" text-anchor="middle" class="lf-s">own services · partners</text>
<path d="M188,167 H228" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M214,167 V144 H228" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M214,167 V190 H228" class="lf-ln" marker-end="url(#lf2a)"/>
<text x="201" y="161" text-anchor="middle" class="lf-s">yes</text>
<rect x="230" y="134" width="240" height="20" rx="10" class="lf-ok"/>
<text x="350" y="148" text-anchor="middle" class="lf-p">search, monitoring, feeds → skip</text>
<rect x="230" y="157" width="240" height="20" rx="10" class="lf-ok"/>
<text x="350" y="171" text-anchor="middle" class="lf-p">own services, partners (mTLS) → skip</text>
<rect x="230" y="180" width="240" height="20" rx="10" class="lf-no"/>
<text x="350" y="194" text-anchor="middle" class="lf-p">AI training, unwanted → block</text>
<path d="M98,200 V212 H81 V222" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M98,212 H397 V222" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M239,212 V222" class="lf-ln" marker-end="url(#lf2a)"/>
<text x="104" y="209" class="lf-s">no</text>
<rect x="8" y="224" width="146" height="52" rx="6" class="lf-box"/>
<text x="81" y="245" text-anchor="middle" class="lf-t">Score 1</text>
<text x="81" y="263" text-anchor="middle" class="lf-s">definitely automated</text>
<rect x="166" y="224" width="146" height="52" rx="6" class="lf-box"/>
<text x="239" y="245" text-anchor="middle" class="lf-t">Score 2–29</text>
<text x="239" y="263" text-anchor="middle" class="lf-s">likely automated</text>
<rect x="324" y="224" width="146" height="52" rx="6" class="lf-box"/>
<text x="397" y="245" text-anchor="middle" class="lf-t">Score 30–99</text>
<text x="397" y="263" text-anchor="middle" class="lf-s">likely human, continue</text>
<path d="M81,276 V288" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M239,276 V288" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M397,276 V418" class="lf-ln" marker-end="url(#lf2a)"/>
<rect x="8" y="290" width="304" height="84" rx="6" class="lf-box"/>
<text x="20" y="310" class="lf-kc">MORE SIGNALS</text>
<text x="20" y="330" class="lf-t2">No single signal decides</text>
<text x="20" y="348" class="lf-s">detection IDs · JA4 Signals · ASN · corporate proxy</text>
<text x="20" y="364" class="lf-s">Attack Score · leaked credentials · schema profile</text>
<rect x="8" y="384" width="64" height="22" rx="11" class="lf-ok"/>
<text x="40" y="399" text-anchor="middle" class="lf-p">allow</text>
<rect x="80" y="384" width="78" height="22" rx="11" class="lf-up"/>
<text x="119" y="399" text-anchor="middle" class="lf-p">rate limit</text>
<rect x="166" y="384" width="76" height="22" rx="11" class="lf-up"/>
<text x="204" y="399" text-anchor="middle" class="lf-p">challenge</text>
<rect x="250" y="384" width="62" height="22" rx="11" class="lf-no"/>
<text x="281" y="399" text-anchor="middle" class="lf-p">block</text>
<rect x="490" y="134" width="262" height="66" rx="6" class="lf-box"/>
<text x="621" y="155" text-anchor="middle" class="lf-t">Identity-gated edge</text>
<text x="621" y="173" text-anchor="middle" class="lf-s">Access: SSO + MFA · service tokens · mTLS</text>
<text x="621" y="189" text-anchor="middle" class="lf-s">Tunnel: no origin path around Access</text>
<rect x="490" y="210" width="127" height="22" rx="11" class="lf-ok"/>
<text x="553.5" y="225" text-anchor="middle" class="lf-p">authorized → allow</text>
<rect x="625" y="210" width="127" height="22" rx="11" class="lf-no"/>
<text x="688.5" y="225" text-anchor="middle" class="lf-p">anonymous → deny</text>
<rect x="490" y="248" width="262" height="26" rx="4" class="lf-hd"/>
<text x="502" y="265" class="lf-kc">NATIVE APP &amp; API</text>
<text x="740" y="265" text-anchor="end" class="lf-s">app identity</text>
<text x="494" y="292" class="lf-s">Don't reuse the web rules. First:</text>
<rect x="490" y="302" width="262" height="52" rx="6" class="lf-box"/>
<text x="621" y="323" text-anchor="middle" class="lf-t">Genuine app?</text>
<text x="621" y="341" text-anchor="middle" class="lf-s">platform attestation → short-lived JWT</text>
<path d="M621,354 V418" class="lf-ln" marker-end="url(#lf2a)"/>
<polygon points="339,440 397,420 455,440 397,460" class="lf-box"/>
<text x="397" y="444" text-anchor="middle" class="lf-t2">Endpoint?</text>
<polygon points="563,440 621,420 679,440 621,460" class="lf-box"/>
<text x="621" y="444" text-anchor="middle" class="lf-t2">Endpoint?</text>
<path d="M397,460 V474 H81 V486" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M239,474 V486" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M397,474 V486" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M621,460 V474 H552 V486" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M621,474 H690 V486" class="lf-ln" marker-end="url(#lf2a)"/>
<rect x="8" y="488" width="146" height="102" rx="6" class="lf-box"/>
<text x="20" y="508" class="lf-kc">IDENTITY</text>
<text x="20" y="525" class="lf-s">login · signup · reset</text>
<text x="20" y="548" class="lf-t2">Turnstile</text>
<text x="20" y="565" class="lf-s">+ Siteverify on server</text>
<text x="20" y="581" class="lf-s">+ ephemeral ID</text>
<rect x="166" y="488" width="146" height="102" rx="6" class="lf-box"/>
<text x="178" y="508" class="lf-kc">VALUE</text>
<text x="178" y="525" class="lf-s">payment · transfer</text>
<text x="178" y="548" class="lf-t2">Velocity checks</text>
<text x="178" y="565" class="lf-s">limits per session,</text>
<text x="178" y="581" class="lf-s">account and action</text>
<rect x="324" y="488" width="146" height="102" rx="6" class="lf-box"/>
<text x="336" y="508" class="lf-kc">AUTHENTICATED</text>
<text x="336" y="525" class="lf-s">other protected calls</text>
<text x="336" y="548" class="lf-t2">Recent proof?</text>
<text x="336" y="565" class="lf-s">valid cf_clearance via</text>
<text x="336" y="581" class="lf-s">a challenge action</text>
<rect x="490" y="488" width="125" height="102" rx="6" class="lf-box"/>
<text x="502" y="508" class="lf-kc">APP API CALL</text>
<text x="502" y="525" class="lf-s">every API endpoint</text>
<text x="502" y="548" class="lf-t2">JWT Validation</text>
<text x="502" y="565" class="lf-s">+ schema checks</text>
<text x="502" y="581" class="lf-s">+ limits by claim</text>
<rect x="627" y="488" width="125" height="102" rx="6" class="lf-box"/>
<text x="639" y="508" class="lf-kc">WEBVIEW LOGIN</text>
<text x="639" y="525" class="lf-s">login · signup</text>
<text x="639" y="548" class="lf-t2">Turnstile</text>
<text x="639" y="565" class="lf-s">+ Siteverify</text>
<text x="639" y="581" class="lf-s">+ ephemeral ID</text>
<rect x="8" y="600" width="70" height="22" rx="11" class="lf-ok"/>
<text x="43" y="615" text-anchor="middle" class="lf-p">allow</text>
<rect x="84" y="600" width="70" height="22" rx="11" class="lf-no"/>
<text x="119" y="615" text-anchor="middle" class="lf-p">block</text>
<rect x="166" y="600" width="42" height="22" rx="11" class="lf-ok"/>
<text x="187" y="615" text-anchor="middle" class="lf-p">allow</text>
<rect x="215" y="600" width="48" height="22" rx="11" class="lf-up"/>
<text x="239" y="615" text-anchor="middle" class="lf-p">step up</text>
<rect x="270" y="600" width="42" height="22" rx="11" class="lf-no"/>
<text x="291" y="615" text-anchor="middle" class="lf-p">block</text>
<rect x="324" y="600" width="42" height="22" rx="11" class="lf-ok"/>
<text x="345" y="615" text-anchor="middle" class="lf-p">allow</text>
<rect x="373" y="600" width="48" height="22" rx="11" class="lf-up"/>
<text x="397" y="615" text-anchor="middle" class="lf-p">step up</text>
<rect x="428" y="600" width="42" height="22" rx="11" class="lf-no"/>
<text x="449" y="615" text-anchor="middle" class="lf-p">block</text>
<rect x="490" y="600" width="59" height="22" rx="11" class="lf-ok"/>
<text x="519.5" y="615" text-anchor="middle" class="lf-p">allow</text>
<rect x="556" y="600" width="59" height="22" rx="11" class="lf-no"/>
<text x="585.5" y="615" text-anchor="middle" class="lf-p">block</text>
<rect x="627" y="600" width="59" height="22" rx="11" class="lf-ok"/>
<text x="656.5" y="615" text-anchor="middle" class="lf-p">allow</text>
<rect x="693" y="600" width="59" height="22" rx="11" class="lf-no"/>
<text x="722.5" y="615" text-anchor="middle" class="lf-p">block</text>
<rect x="8" y="636" width="744" height="48" rx="4" class="lf-rl"/>
<text x="22" y="655" class="lf-kc">RATE LIMITING IN EVERY LANE</text>
<text x="740" y="655" text-anchor="end" class="lf-s">runs after custom rules: skip it only on purpose</text>
<text x="22" y="674" class="lf-s">Cap operations per IP, JA4, session or JWT claim, including skipped verified bots and partners that call too often.</text>
<rect x="8" y="696" width="744" height="46" rx="4" class="lf-ft"/>
<rect x="8" y="696" width="4" height="46" class="lf-acc"/>
<text x="22" y="715" class="lf-f">Allowed requests reach the backend with forwarded signals; the application makes the final call.</text>
<text x="22" y="733" class="lf-s">Log every block and challenge, review them in Security Analytics, and tune thresholds and exceptions.</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">An example decision flow: classify the client surface first, let trusted automation through, combine signals instead of trusting one, then narrow by endpoint. Thresholds, endpoints and actions are illustrative; adapt them to your own traffic.</figcaption>
</figure>

No signal is perfect on its own, and not every customer wants to block a bot score of 1 outright. Your own scripts, partner integrations and unverified monitoring tools are automated by design. A request without a `User-Agent` header [scores 1](https://developers.cloudflare.com/bots/concepts/bot-score/#notes-on-detection), and some corporate proxies strip that header. So the flow lets known automation through first, then weighs the score against other signals before it acts:

- **[Bot Management variables](https://developers.cloudflare.com/bots/reference/bot-management-variables/)**: [detection IDs](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/) name the heuristic that matched, JA4 and [JA4 Signals](https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/signals-intelligence/) describe the TLS client, `cf.bot_management.corporate_proxy` marks known corporate proxies and secure web gateways, and `cf.bot_management.signed_agent` marks agents that sign their requests with Web Bot Auth.
- **[Traffic detections](https://developers.cloudflare.com/waf/detections/)**: [Attack Score](https://developers.cloudflare.com/waf/detections/attack-score/), [leaked credentials](https://developers.cloudflare.com/waf/detections/leaked-credentials/), [malicious uploads](https://developers.cloudflare.com/waf/detections/malicious-uploads/) and [threat intelligence](https://developers.cloudflare.com/waf/detections/threat-intelligence/) score or classify every request without acting on it, so one rule can combine several of them.
- **A positive security model.** [Application Profiles](https://developers.cloudflare.com/waf/detections/application-profiles/) learn what a valid request to each operation looks like: path variables, query parameters, headers, cookies and body fields, with their types and ranges. A request that doesn't conform sets `cf.schema_validation.learned.violated`, whether or not it matches an attack signature. A release or a new client can cause violations too, so review them in Profile Analysis before you enforce. Customers with API Security already have Schema Profiles; other Enterprise customers can ask their account team about the closed beta. See [Enforce positive security with Cloudflare Application Profiles](https://blog.cloudflare.com/application-profiles/).
- **Request context**: hostname, path, method, ASN and country. A score that justifies a challenge on a sign-up form may only justify a log entry on a product page.

How each step maps to the recommendations in [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/):

| Step | Layers | Where to start |
| --- | --- | --- |
| Which client surface? | Network | Separate hostnames or paths, [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis), [Block Fallthrough API Requests](/articles/cloudflare-l7-security-recommendations/#block-fallthrough-api-requests) |
| Internal and partner tools | Client, network | [Identity-gated edge](https://developers.cloudflare.com/reference-architecture/architectures/identity-gated-edge/) and its [design guide](https://developers.cloudflare.com/reference-architecture/design-guides/identity-gated-edge/), [Restrict Access to Admin Areas and Internal Applications](/articles/cloudflare-l7-security-recommendations/#restrict-access-to-admin-areas-and-internal-applications) |
| Genuine app, app API calls | Client, network | Attestation-backed JWTs, [Enforce JWT Validation](/articles/cloudflare-l7-security-recommendations/#enforce-jwt-validation), [Block Unsigned (alg: none) JWTs](/articles/cloudflare-l7-security-recommendations/#block-unsigned-alg-none-jwts), [Rate Limit API Clients by Key or Token](/articles/cloudflare-l7-security-recommendations/#rate-limit-api-clients-by-key-or-token) |
| Verified bots and trusted callers | Network | [Allow Verified Bots](/articles/cloudflare-l7-security-recommendations/#allow-verified-bots) for the categories you want, [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis) for your own services and partners; Training set to _Block_ or _Disallow_ in [AI Crawler and Agent access policies](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/), or per crawler in [AI Crawl Control](https://developers.cloudflare.com/ai-crawl-control/features/manage-ai-crawlers/) |
| Bot score and more signals | Network | Everything else on browser hostnames, combined with [Bot Management variables](https://developers.cloudflare.com/bots/reference/bot-management-variables/), [traffic detections](https://developers.cloudflare.com/waf/detections/) and [Application Profiles](https://developers.cloudflare.com/waf/detections/application-profiles/) |
| Identity endpoints | Client, backend | [Turnstile](/articles/cloudflare-l7-security-recommendations/#turnstile), [Rate Limit Credential Stuffing](/articles/cloudflare-l7-security-recommendations/#rate-limit-credential-stuffing), [Account Takeover (ATO) Detections](/articles/cloudflare-l7-security-recommendations/#account-takeover-ato-detections) |
| Value endpoints | Network, backend | Limits per session cookie, JWT claim or Clearance UUID ([Cookie-based Rate Limiting](/articles/cloudflare-l7-security-recommendations/#cookie-based-rate-limiting)), [Sequence Rules](https://developers.cloudflare.com/bots/additional-configurations/sequence-rules/), velocity checks in the backend |
| Other authenticated calls | Client, network | Turnstile pre-clearance plus a challenge action, see [API / AJAX / XHR Requests](/articles/cloudflare-l7-security-recommendations/#api--ajax--xhr-requests) |
| Rate limiting, every lane | Network, backend | [Rate limiting best practices](https://developers.cloudflare.com/waf/rate-limiting-rules/best-practices/#limiting-the-number-of-operations), [Rate Limiting Rules](/articles/cloudflare-l7-security-recommendations/#rate-limiting-rules) |
| Every block and challenge | All | [Security Analytics](https://developers.cloudflare.com/waf/analytics/security-analytics/), [Bot Feedback Loop](https://developers.cloudflare.com/bots/concepts/feedback-loop/), [Rollout Approach and Choosing an Action](/articles/cloudflare-l7-security-recommendations/#rollout-approach-and-choosing-an-action) |

As WAF custom rules, the web and app branches become a short, ordered list. Fields such as the bot score, Attack Score and schema violations require Enterprise add-ons. The Access policies of the internal and partner lane live in Cloudflare One, not in this list.

1. **Skip** the verified bot categories you want, as in [Allow Verified Bots](/articles/cloudflare-l7-security-recommendations/#allow-verified-bots). List the [categories](https://developers.cloudflare.com/bots/concepts/bot/verified-bots/#legacy-categories) explicitly:

   ```text
   (http.host eq "www.example.com" and cf.verified_bot_category in {"Search Engine Crawler" "Search Engine Optimization" "Monitoring & Analytics" "Page Preview" "Feed Fetcher"})
   ```

   A rule on `cf.bot_management.verified_bot` alone would skip every verified bot, AI training crawlers included. It would also skip them past the AI Crawl Control block rule, which Cloudflare adds after your own custom rules. As the [skip option](https://developers.cloudflare.com/waf/custom-rules/skip/options/), choose _All remaining custom rules_ and leave rate limiting rules in place.

2. **Skip** your own services and partners, as in [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis). Identify them by something that is hard to fake, never by a header or user agent alone:

   ```text
   (http.host eq "www.example.com" and ip.src in $trusted_callers) or (http.host eq "partners-api.example.com" and cf.tls_client_auth.cert_verified and not cf.tls_client_auth.cert_revoked)
   ```

   An [IP list](https://developers.cloudflare.com/waf/tools/lists/custom-lists/) suits your own services, payment callbacks and monitoring. A client certificate ([mTLS](/articles/cloudflare-l7-security-recommendations/#mutual-tls-authentication)) suits partners whose IP addresses change. Narrow each condition to the paths and methods the caller needs, and again skip only the remaining custom rules.

3. **Block** the verified bots you don't want, such as AI training crawlers:

   ```text
   (cf.verified_bot_category eq "AI Crawler")
   ```

   Without a custom rule, set **Training** to _Block_ or _Disallow_ in [AI Crawler and Agent access policies](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/), on any plan. Those policies also cover matching unverified bots. _Disallow_ adds `robots.txt` directives and, with Bot Preference Sync, blocks training crawlers at the edge, except mixed-purpose crawlers that also power search. To decide crawler by crawler, use [AI Crawl Control](https://developers.cloudflare.com/ai-crawl-control/features/manage-ai-crawlers/).

4. **Block** app API requests without a valid token, with the exclusions explained in [Enforce JWT Validation](/articles/cloudflare-l7-security-recommendations/#enforce-jwt-validation):

   ```text
   (http.host eq "api.example.com" and not http.request.uri.path in {"/v1/token" "/v1/token/refresh"} and http.request.method ne "OPTIONS" and not any(cf.api_gateway.tokens.valid[*] == "<TOKEN_CONFIGURATION_ID>"))
   ```

5. **Block** when two signals agree, such as a likely bot that also sends a likely attack payload, or a request that doesn't fit the learned profile:

   ```text
   (http.host eq "www.example.com" and cf.bot_management.score lt 30 and (cf.waf.score le 50 or cf.schema_validation.learned.violated))
   ```

   On its own, an Attack Score between 21 and 50 can include false positives. Cloudflare recommends [combining it](https://developers.cloudflare.com/waf/detections/attack-score/#rule-recommendations) with another filter, such as the bot score, before you block.

6. **Managed Challenge** likely automated page views, except known corporate proxies:

   ```text
   (http.host eq "www.example.com" and cf.bot_management.score lt 30 and not cf.bot_management.corporate_proxy and not cf.bot_management.static_resource and not starts_with(http.request.uri.path, "/api/"))
   ```

   This replaces a blanket _Block_ on score 1. Block score 1 outright once Security Analytics shows that no legitimate traffic is left at that score after rules 1 and 2. Until then, a challenge lets a misclassified person through. Where a [detection ID](https://developers.cloudflare.com/bots/additional-configurations/detection-ids/) describes the traffic you want to stop, a rule on that ID is more precise than a score threshold.

7. **Managed Challenge** the web app's protected API calls:

   ```text
   (http.host eq "www.example.com" and starts_with(http.request.uri.path, "/api/account/"))
   ```

   Clients that hold a valid `cf_clearance` cookie at the Managed level or higher, from Turnstile pre-clearance at sign-in or from an earlier challenge, pass without noticing. The others receive `Cf-Mitigated: challenge`, and the frontend shows Turnstile before it retries the call. That is the step-up.

**Rate limiting rules** run [after custom rules](https://developers.cloudflare.com/waf/feature-interoperability/), so they also count the requests that rules 1 and 2 skipped. A skip exempts a client from the bot rules, not from limits. Use them to [limit the number of operations](https://developers.cloudflare.com/waf/rate-limiting-rules/best-practices/#limiting-the-number-of-operations) each client performs, not only to absorb floods:

- **Browsers**: searches, price lookups or sign-ups per session or IP address, against scraping and bulk account creation. Velocity on the value endpoints per session, JWT claim or Clearance UUID.
- **APIs**: calls per JWT claim or API key, and [complexity-based limits](https://developers.cloudflare.com/waf/rate-limiting-rules/request-rate/#complexity-based-rate-limiting) where the backend scores what each call costs.
- **Verified bots and partners**: a ceiling for clients that are welcome but call too often, such as SEO crawlers. For example, match `(cf.verified_bot_category eq "Search Engine Optimization")` and count per IP address. On Enterprise, the _Block_ action can [throttle](https://developers.cloudflare.com/waf/rate-limiting-rules/parameters/#with-the-following-behavior) requests above the rate instead of blocking for a fixed duration, so the crawler slows down rather than disappears.

Counting by IP address works on every plan. Counting by ASN, cookie, header, JWT claim or Clearance UUID requires Enterprise with Advanced Rate Limiting. The backend's Siteverify call enforces Turnstile on the identity endpoints.

> _**Note**: never write a rule that only checks whether a `cf_clearance` cookie is present. Anyone can send a cookie with that name. A challenge action lets Cloudflare validate the cookie, its expiry and its clearance level._

---

## Rolling It Out

Introduce each piece like any other security rule: baseline in Security Analytics, log where the plan allows it, then challenge or rate limit, and enforce once false positives are under control. [Rollout Approach and Choosing an Action](/articles/cloudflare-l7-security-recommendations/#rollout-approach-and-choosing-an-action) describes the steps and which action fits which signal. For a broader list of bot controls, see the [Bot Mitigation Checklist](/articles/cloudflare-l7-security-recommendations/#bot-mitigation-checklist).

---

## Security and Performance Matter Too!

A layered approach starts from a well-configured account and zone. See [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/) and [General Application Performance Recommendations](/articles/cloudflare-l7-performance-recommendations/). For autonomous attack frameworks, see [Defending Against Agentic AI Attacks with Cloudflare](/articles/defending-against-agentic-ai-attacks-cloudflare/).

---

## Disclaimer

Educational purposes only.

This blog post is independently created and is not affiliated with, endorsed by, or necessarily representative of the views or opinions of any organizations or services mentioned herein.

Product names, features and their availability reflect Cloudflare's public documentation at the time of writing, and they change over time. Always check the [Cloudflare Developer Documentation](https://developers.cloudflare.com/) before relying on them.

The guidelines provided in this post are intended for general educational purposes. Rule expressions, thresholds, endpoints and actions are examples: customize them to fit your specific use cases and traffic patterns, and understand their potential impact before you deploy them.

The author of this post is not responsible for any misconfigurations, errors, or unintended consequences that may arise from implementing the guidelines or recommendations discussed herein. You assume full responsibility for any actions taken based on this content and for ensuring that configurations are appropriate for your specific environment.

This blog post was partially drafted and refined with AI assistance.
