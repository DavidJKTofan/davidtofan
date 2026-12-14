# Legal & AI Licensing

Overview: [README.md](README.md).

Three standalone pages carry the site's legal and machine-readable licensing layer. All three are
served `noindex, nofollow` and excluded from the sitemap — they exist to be *read*, not ranked.

| Route | Source | Purpose |
|:--|:--|:--|
| `/disclaimer/` | `src/pages/disclaimer.astro` | Personal opinions, no professional advice, no warranty, limitation of liability, third-party and referral links |
| `/imprint/` | `src/pages/imprint.astro` | Site owner, contact, referral-link disclosure, and the GDPR Art. 13 privacy notice |
| `/ai-licensing-terms/` | `src/pages/ai-licensing-terms.astro` | Prose terms for AI crawlers, retrieval, and training |

`/disclaimer/` and `/imprint/` are linked from the footer. `/ai-licensing-terms/` is discovered by
machines instead, through three channels that all point at the same terms:

- `Link: <…>; rel="describedby"` and `rel="license"` response headers (`public/_headers`), mirrored
  as `<link>` tags in `BaseLayout.astro`
- the `License:` directive and `Content-Signal: search=yes, ai-input=yes, ai-train=no` declaration in
  `public/robots.txt`, repeated as a `Content-Signal` response header on every HTML page (`public/_headers`,
  mirrored in `src/pages/index.astro`). Cloudflare's Markdown for Agents keeps that origin header on the
  converted Markdown; without it, the Markdown would carry its default `ai-train=yes`
- `public/rsl.xml` — the [RSL 1.0](https://rslstandard.org/rsl) machine-readable license document

Every indexable page also carries a short **"Note for AI agents"** at the top of `<body>` in
`BaseLayout.astro`: canonical URL, Markdown URL, the AI Search MCP endpoint, the Content Signals and a
request to attribute and link. It is visually hidden and `aria-hidden` (the pattern Cloudflare's docs
use), so humans and screen readers never meet it, but HTML-to-Markdown conversion keeps it as a quote at
the top of the Markdown copy (`/…/index.md` or `Accept: text/markdown`, both converted at the edge, not
in this repo). A `<link rel="alternate" type="text/markdown">` in `<head>` advertises the same URL. The
note sits in a `<div data-nosnippet>` so Google never quotes it in a search snippet or AI Overview
(Google honours the attribute only on `div`, `span` and `section`). Each Markdown copy is served with a
`Link: <…/>; rel="canonical"` header pointing at its HTML page (a zone response-header Transform Rule,
not in this repo), so search engines treat it as a duplicate of the HTML rather than a page of its own. The
note states facts and preferences only; keep it that way, since anything that tells an agent what to say
is a prompt injection. If the Content Signals change, update `CONTENT_SIGNAL` there too.

## Editing the legal pages

1. Edit the `.astro` page.
2. Bump `lastModified` for that route in `sitePageMetadata` (`src/lib/contentMetadata.js`) — it feeds
   the "Last updated" line and the page's JSON-LD `dateModified`.
3. If the licensing *stance* changed, update `public/robots.txt` and `public/rsl.xml` to match, since
   they restate the same terms for machines.

Adding another legal page means: create the page with `noIndex={true}`, add it to `sitePageMetadata`
and `noIndexRoutes` in `src/lib/contentMetadata.js`, and add an `X-Robots-Tag` block for it in
`public/_headers`.

> **Note**: The jurisdiction in `/disclaimer/` is deliberately kept generic ("the author's country of
> residence in the European Union") rather than naming a country. The imprint likewise gives a name
> and an email address only.

## Privacy notice

The GDPR Art. 13 privacy notice lives in `/imprint/` under the `#privacy` anchor rather than on its
own page — Art. 12(1) requires it to be "easily accessible", not separately hosted, and the imprint
already carries the controller identity and contact that Art. 13(1)(a) asks for. If the site ever
gains a contact form, newsletter, account system, or third-party analytics, split it into its own
`/privacy` page: the notice will grow past what belongs inside an imprint.

Everything the site stores in the visitor's browser:

| Name | Where | Written when | Lifetime |
|:--|:--|:--|:--|
| `dt-lang` | cookie | the visitor picks a language | 30 days |
| `dt-region` | cookie | the visitor picks a language — **flag on:** also by `/`, from `request.cf.country` | 30 days |
| `dt-lang-offer` | cookie | **flag on only:** the visitor accepts or dismisses the language offer on `/` | 30 days |
| `lang`, `region` | `localStorage` | the visitor picks a language (copies of the cookies) | until cleared |
| `theme` | `localStorage` | the visitor picks a theme that differs from the OS | until cleared |

Cloudflare adds its own security cookies (`__cf_bm` and similar) at the edge; none come from this
repo. Web Analytics is cookieless.

**Why there is no cookie banner.** [ePrivacy Art. 5(3)](https://www.cloudflare.com/learning/privacy/what-is-eprivacy-directive/ ) requires consent before anything is stored on
a visitor's device, except where it is strictly necessary for a service the visitor explicitly
asked for. Cloudflare's security cookies qualify, and so does everything in the table as long as
it is written *only* on an explicit choice — which holds with the flag off. With it on, `dt-region`
is also written without a choice; see [Turning it on](DEPLOYMENT.md#turning-it-on).

**Keeping it in sync.** Cookie names and the 30-day lifetime are imported from
`src/i18n/regions.ts`, and the geolocation wording follows the same build-time
`__GEO_PERSONALIZATION__` constant as `/`, so renaming a cookie or flipping the flag updates the
notice on its own. Anything *new* does not: a new cookie, storage key, third-party script, or use
of a request signal (`request.cf`, a header, a browser API) needs a line in
`src/pages/imprint.astro` and a bumped `lastModified`.
