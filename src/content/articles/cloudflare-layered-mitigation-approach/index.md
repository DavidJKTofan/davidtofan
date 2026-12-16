---
title: "Layered Mitigation Approach: Client, Network, Backend"
date: 2026-12-16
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

- **Classify the client first.** Browsers and native apps need different controls. A rule built for browser traffic shouldn't decide about your own mobile app.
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

Classify the client surface before trusting a score. Browsers and native apps need different controls:

- **Separate the surfaces.** Serve browser and API traffic from their own hostnames or path prefixes, such as `www.` and `api.`, so every rule can target one surface. See [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis) and [Block Fallthrough API Requests](/articles/cloudflare-l7-security-recommendations/#block-fallthrough-api-requests).
- **Mobile apps and APIs: positive security model.** A native app can't run [JavaScript Detections](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/) or solve a challenge, and Bot Management [can be more sensitive to mobile traffic](https://developers.cloudflare.com/waf/custom-rules/use-cases/challenge-bad-bots/#adjust-for-mobile-traffic). Have the client prove its identity instead: the app attests itself with [Apple App Attest](https://developer.apple.com/documentation/devicecheck) or [Google Play Integrity](https://developer.android.com/google/play/integrity), your backend issues short-lived JWTs only to attested installs, and [JWT Validation](/articles/cloudflare-l7-security-recommendations/#enforce-jwt-validation) checks every request at the edge. Add [Schema Validation](https://developers.cloudflare.com/api-shield/security/schema-validation/) and, for clients you control, [mTLS](/articles/cloudflare-l7-security-recommendations/#mutual-tls-authentication). A request without a valid token is blocked, whatever its bot score.
- **Then focus on the web.** Once API and app traffic is held to a positive model, the heuristic controls (bot score, challenges, client-side signals) only need to work for browsers, where they work best.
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

The flow below puts the three layers together. It classifies the client surface first and lets the verified bots you want through, then narrows by endpoint, session, account and value.

<figure style="margin: 2rem 0; overflow-x: auto;">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 582" preserveAspectRatio="xMidYMid meet" style="width:100%;min-width:600px;max-width:760px;height:auto;font-family:system-ui,sans-serif;display:block;margin:0 auto;" role="img" aria-label="Example security rules logic flow. An incoming request is first classified by client surface. Web frontend: first check whether the request comes from a verified bot. Skip the categories you want, such as search engines, monitoring and feed fetchers, and block unwanted ones, such as AI training crawlers. Requests that are not from a verified bot get a bot score check: block bot score 1, challenge or block scores 2 to 29, and send scores 30 to 99 on to the endpoint check. Identity endpoints such as login, signup and password reset use Turnstile with server-side Siteverify and an ephemeral ID, then allow or block. Value endpoints such as payments and transfers use velocity checks with limits per session, account and action, then allow, step up or block. Other authenticated calls need recent client proof, a valid cf_clearance cookie checked by a challenge action, then allow, step up or block. Native app and API: do not reuse the web rules. First check for the genuine app through platform attestation and a short-lived JWT. App API calls use JWT Validation with schema checks and limits by claim, then allow or block. Logins in a WebView use Turnstile with Siteverify and an ephemeral ID, then allow or block. Allowed requests reach the backend with forwarded signals, and the application makes the final call. Every block and challenge is logged for review and tuning.">
<title>Example security rules logic flow</title>
<style>.lf-t{fill:currentColor;font-size:13px;font-weight:600}.lf-t2{fill:currentColor;font-size:12.5px;font-weight:600}.lf-f{fill:currentColor;font-size:12px;font-weight:600}.lf-s{fill:currentColor;font-size:11px;opacity:.72}.lf-p{fill:currentColor;font-size:10.5px;font-weight:600}.lf-kc{fill:#f6821f;font-size:11px;font-weight:700;letter-spacing:.07em}.lf-box{fill:none;stroke:currentColor;stroke-opacity:.5;stroke-width:1.2}.lf-hd{fill:#f6821f;fill-opacity:.1;stroke:#f6821f;stroke-width:1.2}.lf-ft{fill:#f6821f;fill-opacity:.07}.lf-acc{fill:#f6821f}.lf-ln{fill:none;stroke:currentColor;stroke-opacity:.55;stroke-width:1.3}.lf-ok{fill:#1f9d55;fill-opacity:.16;stroke:#1f9d55;stroke-width:1.2}.lf-no{fill:#d64541;fill-opacity:.16;stroke:#d64541;stroke-width:1.2}.lf-up{fill:#e0a100;fill-opacity:.18;stroke:#d99a00;stroke-width:1.2}</style>
<defs><marker id="lf2a" markerWidth="8" markerHeight="6" refX="7.5" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6Z" fill="currentColor" fill-opacity="0.55"/></marker></defs>
<rect x="250" y="8" width="260" height="46" rx="6" class="lf-box"/>
<text x="380" y="26" text-anchor="middle" class="lf-kc">INCOMING REQUEST</text>
<text x="380" y="44" text-anchor="middle" class="lf-t">Which client surface is this?</text>
<path d="M380,54 V66 H239 V78" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M380,66 H621 V78" class="lf-ln" marker-end="url(#lf2a)"/>
<rect x="8" y="80" width="462" height="26" rx="4" class="lf-hd"/>
<text x="20" y="97" class="lf-kc">WEB FRONTEND</text>
<text x="458" y="97" text-anchor="end" class="lf-s">browser signals available</text>
<rect x="490" y="80" width="262" height="26" rx="4" class="lf-hd"/>
<text x="502" y="97" class="lf-kc">NATIVE APP &amp; API</text>
<text x="740" y="97" text-anchor="end" class="lf-s">app identity</text>
<text x="494" y="124" class="lf-s">Don't reuse the web rules. First:</text>
<text x="12" y="124" class="lf-s">Verified bots first, by category:</text>
<rect x="8" y="134" width="180" height="52" rx="6" class="lf-box"/>
<text x="98" y="155" text-anchor="middle" class="lf-t">Verified bot?</text>
<text x="98" y="173" text-anchor="middle" class="lf-s">cf.verified_bot_category</text>
<path d="M188,160 H210 V146 H228" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M210,160 V174 H228" class="lf-ln" marker-end="url(#lf2a)"/>
<text x="199" y="154" text-anchor="middle" class="lf-s">yes</text>
<rect x="230" y="135" width="240" height="22" rx="11" class="lf-ok"/>
<text x="350" y="150" text-anchor="middle" class="lf-p">search, monitoring, feeds → skip</text>
<rect x="230" y="163" width="240" height="22" rx="11" class="lf-no"/>
<text x="350" y="178" text-anchor="middle" class="lf-p">AI training, unwanted → block</text>
<path d="M98,186 V198 H81 V210" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M98,198 H397 V210" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M239,198 V210" class="lf-ln" marker-end="url(#lf2a)"/>
<text x="104" y="195" class="lf-s">no</text>
<rect x="8" y="212" width="146" height="52" rx="6" class="lf-box"/>
<text x="81" y="233" text-anchor="middle" class="lf-t">Score 1</text>
<text x="81" y="251" text-anchor="middle" class="lf-s">definitely automated</text>
<rect x="166" y="212" width="146" height="52" rx="6" class="lf-box"/>
<text x="239" y="233" text-anchor="middle" class="lf-t">Score 2–29</text>
<text x="239" y="251" text-anchor="middle" class="lf-s">likely automated</text>
<rect x="324" y="212" width="146" height="52" rx="6" class="lf-box"/>
<text x="397" y="233" text-anchor="middle" class="lf-t">Score 30–99</text>
<text x="397" y="251" text-anchor="middle" class="lf-s">likely human, continue</text>
<rect x="490" y="134" width="262" height="52" rx="6" class="lf-box"/>
<text x="621" y="155" text-anchor="middle" class="lf-t">Genuine app?</text>
<text x="621" y="173" text-anchor="middle" class="lf-s">platform attestation → short-lived JWT</text>
<path d="M81,264 V274" class="lf-ln" marker-end="url(#lf2a)"/>
<rect x="51" y="276" width="60" height="22" rx="11" class="lf-no"/>
<text x="81" y="291" text-anchor="middle" class="lf-p">block</text>
<path d="M239,264 V274" class="lf-ln" marker-end="url(#lf2a)"/>
<rect x="177" y="276" width="124" height="22" rx="11" class="lf-up"/>
<text x="239" y="291" text-anchor="middle" class="lf-p">challenge or block</text>
<path d="M397,264 V308" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M621,186 V308" class="lf-ln" marker-end="url(#lf2a)"/>
<polygon points="339,330 397,310 455,330 397,350" class="lf-box"/>
<text x="397" y="334" text-anchor="middle" class="lf-t2">Endpoint?</text>
<polygon points="563,330 621,310 679,330 621,350" class="lf-box"/>
<text x="621" y="334" text-anchor="middle" class="lf-t2">Endpoint?</text>
<path d="M397,350 V364 H81 V376" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M239,364 V376" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M397,364 V376" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M621,350 V364 H552 V376" class="lf-ln" marker-end="url(#lf2a)"/>
<path d="M621,364 H690 V376" class="lf-ln" marker-end="url(#lf2a)"/>
<rect x="8" y="378" width="146" height="102" rx="6" class="lf-box"/>
<text x="20" y="398" class="lf-kc">IDENTITY</text>
<text x="20" y="415" class="lf-s">login · signup · reset</text>
<text x="20" y="438" class="lf-t2">Turnstile</text>
<text x="20" y="455" class="lf-s">+ Siteverify on server</text>
<text x="20" y="471" class="lf-s">+ ephemeral ID</text>
<rect x="166" y="378" width="146" height="102" rx="6" class="lf-box"/>
<text x="178" y="398" class="lf-kc">VALUE</text>
<text x="178" y="415" class="lf-s">payment · transfer</text>
<text x="178" y="438" class="lf-t2">Velocity checks</text>
<text x="178" y="455" class="lf-s">limits per session,</text>
<text x="178" y="471" class="lf-s">account and action</text>
<rect x="324" y="378" width="146" height="102" rx="6" class="lf-box"/>
<text x="336" y="398" class="lf-kc">AUTHENTICATED</text>
<text x="336" y="415" class="lf-s">other protected calls</text>
<text x="336" y="438" class="lf-t2">Recent proof?</text>
<text x="336" y="455" class="lf-s">valid cf_clearance via</text>
<text x="336" y="471" class="lf-s">a challenge action</text>
<rect x="490" y="378" width="125" height="102" rx="6" class="lf-box"/>
<text x="502" y="398" class="lf-kc">APP API CALL</text>
<text x="502" y="415" class="lf-s">every API endpoint</text>
<text x="502" y="438" class="lf-t2">JWT Validation</text>
<text x="502" y="455" class="lf-s">+ schema checks</text>
<text x="502" y="471" class="lf-s">+ limits by claim</text>
<rect x="627" y="378" width="125" height="102" rx="6" class="lf-box"/>
<text x="639" y="398" class="lf-kc">WEBVIEW LOGIN</text>
<text x="639" y="415" class="lf-s">login · signup</text>
<text x="639" y="438" class="lf-t2">Turnstile</text>
<text x="639" y="455" class="lf-s">+ Siteverify</text>
<text x="639" y="471" class="lf-s">+ ephemeral ID</text>
<rect x="8" y="490" width="70" height="22" rx="11" class="lf-ok"/>
<text x="43" y="505" text-anchor="middle" class="lf-p">allow</text>
<rect x="84" y="490" width="70" height="22" rx="11" class="lf-no"/>
<text x="119" y="505" text-anchor="middle" class="lf-p">block</text>
<rect x="166" y="490" width="42" height="22" rx="11" class="lf-ok"/>
<text x="187" y="505" text-anchor="middle" class="lf-p">allow</text>
<rect x="215" y="490" width="48" height="22" rx="11" class="lf-up"/>
<text x="239" y="505" text-anchor="middle" class="lf-p">step up</text>
<rect x="270" y="490" width="42" height="22" rx="11" class="lf-no"/>
<text x="291" y="505" text-anchor="middle" class="lf-p">block</text>
<rect x="324" y="490" width="42" height="22" rx="11" class="lf-ok"/>
<text x="345" y="505" text-anchor="middle" class="lf-p">allow</text>
<rect x="373" y="490" width="48" height="22" rx="11" class="lf-up"/>
<text x="397" y="505" text-anchor="middle" class="lf-p">step up</text>
<rect x="428" y="490" width="42" height="22" rx="11" class="lf-no"/>
<text x="449" y="505" text-anchor="middle" class="lf-p">block</text>
<rect x="490" y="490" width="59" height="22" rx="11" class="lf-ok"/>
<text x="519.5" y="505" text-anchor="middle" class="lf-p">allow</text>
<rect x="556" y="490" width="59" height="22" rx="11" class="lf-no"/>
<text x="585.5" y="505" text-anchor="middle" class="lf-p">block</text>
<rect x="627" y="490" width="59" height="22" rx="11" class="lf-ok"/>
<text x="656.5" y="505" text-anchor="middle" class="lf-p">allow</text>
<rect x="693" y="490" width="59" height="22" rx="11" class="lf-no"/>
<text x="722.5" y="505" text-anchor="middle" class="lf-p">block</text>
<rect x="8" y="528" width="744" height="46" rx="4" class="lf-ft"/>
<rect x="8" y="528" width="4" height="46" class="lf-acc"/>
<text x="22" y="547" class="lf-f">Allowed requests reach the backend with forwarded signals; the application makes the final call.</text>
<text x="22" y="565" class="lf-s">Log every block and challenge, review them in Security Analytics, and tune thresholds and exceptions.</text>
</svg>
<figcaption style="text-align:center;font-size:0.85rem;opacity:0.65;margin-top:0.5rem;">An example decision flow: classify the client surface first, then narrow by endpoint. Thresholds, endpoints and actions are illustrative; adapt them to your own traffic.</figcaption>
</figure>

How each step maps to the recommendations in [General Application Security Recommendations](/articles/cloudflare-l7-security-recommendations/):

| Step | Layers | Where to start |
| --- | --- | --- |
| Which client surface? | Network | Separate hostnames or paths, [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis), [Block Fallthrough API Requests](/articles/cloudflare-l7-security-recommendations/#block-fallthrough-api-requests) |
| Genuine app, app API calls | Client, network | Attestation-backed JWTs, [Enforce JWT Validation](/articles/cloudflare-l7-security-recommendations/#enforce-jwt-validation), [Block Unsigned (alg: none) JWTs](/articles/cloudflare-l7-security-recommendations/#block-unsigned-alg-none-jwts), [Rate Limit API Clients by Key or Token](/articles/cloudflare-l7-security-recommendations/#rate-limit-api-clients-by-key-or-token) |
| Verified bots | Network | [Allow Verified Bots](/articles/cloudflare-l7-security-recommendations/#allow-verified-bots) for the categories you want; Training set to _Block_ or _Disallow_ in [AI Crawler and Agent access policies](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/), or per crawler in [AI Crawl Control](https://developers.cloudflare.com/ai-crawl-control/features/manage-ai-crawlers/) |
| Bot score | Network | Everything that isn't a verified bot, with the rules below, on browser hostnames only |
| Identity endpoints | Client, backend | [Turnstile](/articles/cloudflare-l7-security-recommendations/#turnstile), [Rate Limit Credential Stuffing](/articles/cloudflare-l7-security-recommendations/#rate-limit-credential-stuffing), [Account Takeover (ATO) Detections](/articles/cloudflare-l7-security-recommendations/#account-takeover-ato-detections) |
| Value endpoints | Network, backend | Limits per session cookie, JWT claim or Clearance UUID ([Cookie-based Rate Limiting](/articles/cloudflare-l7-security-recommendations/#cookie-based-rate-limiting)), [Sequence Rules](https://developers.cloudflare.com/bots/additional-configurations/sequence-rules/), velocity checks in the backend |
| Other authenticated calls | Client, network | Turnstile pre-clearance plus a challenge action, see [API / AJAX / XHR Requests](/articles/cloudflare-l7-security-recommendations/#api--ajax--xhr-requests) |
| Every block and challenge | All | [Security Analytics](https://developers.cloudflare.com/waf/analytics/security-analytics/), [Bot Feedback Loop](https://developers.cloudflare.com/bots/concepts/feedback-loop/), [Rollout Approach and Choosing an Action](/articles/cloudflare-l7-security-recommendations/#rollout-approach-and-choosing-an-action) |

As WAF custom rules, the web and app branches become a short, ordered list. The bot score fields require Enterprise Bot Management.

1. **Skip** the verified bot categories you want, and known clients such as partner APIs, as in [Allow Verified Bots](/articles/cloudflare-l7-security-recommendations/#allow-verified-bots) and [Allow APIs](/articles/cloudflare-l7-security-recommendations/#allow-apis). List the [categories](https://developers.cloudflare.com/bots/concepts/bot/verified-bots/#legacy-categories) explicitly:

   ```text
   (http.host eq "www.example.com" and cf.verified_bot_category in {"Search Engine Crawler" "Search Engine Optimization" "Monitoring & Analytics" "Page Preview" "Feed Fetcher"})
   ```

   A rule on `cf.bot_management.verified_bot` alone would skip every verified bot, AI training crawlers included. It would also skip them past the AI Crawl Control block rule, which Cloudflare adds after your own custom rules.

2. **Block** the verified bots you don't want, such as AI training crawlers:

   ```text
   (cf.verified_bot_category eq "AI Crawler")
   ```

   Without a custom rule, set **Training** to _Block_ or _Disallow_ in [AI Crawler and Agent access policies](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/), on any plan. Those policies also cover matching unverified bots. _Disallow_ adds `robots.txt` directives and, with Bot Preference Sync, blocks training crawlers at the edge, except mixed-purpose crawlers that also power search. To decide crawler by crawler, use [AI Crawl Control](https://developers.cloudflare.com/ai-crawl-control/features/manage-ai-crawlers/).

3. **Block** app API requests without a valid token, with the exclusions explained in [Enforce JWT Validation](/articles/cloudflare-l7-security-recommendations/#enforce-jwt-validation):

   ```text
   (http.host eq "api.example.com" and not http.request.uri.path in {"/v1/token" "/v1/token/refresh"} and http.request.method ne "OPTIONS" and not any(cf.api_gateway.tokens.valid[*] == "<TOKEN_CONFIGURATION_ID>"))
   ```

4. **Block** definitely automated browser traffic:

   ```text
   (http.host eq "www.example.com" and cf.bot_management.score eq 1)
   ```

5. **Managed Challenge** likely automated page views:

   ```text
   (http.host eq "www.example.com" and cf.bot_management.score lt 30 and not cf.bot_management.static_resource and not starts_with(http.request.uri.path, "/api/"))
   ```

6. **Managed Challenge** the web app's protected API calls:

   ```text
   (http.host eq "www.example.com" and starts_with(http.request.uri.path, "/api/account/"))
   ```

   Clients that hold a valid `cf_clearance` cookie at the Managed level or higher, from Turnstile pre-clearance at sign-in or from an earlier challenge, pass without noticing. The others receive `Cf-Mitigated: challenge`, and the frontend shows Turnstile before it retries the call. That is the step-up.

Rate limiting rules then handle velocity on the value endpoints, and the backend's Siteverify call enforces Turnstile on the identity endpoints.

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
