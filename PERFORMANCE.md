# SEO & Performance

Metadata, structured data, caching, headers and measured results. Overview: [README.md](README.md).

## Metatags

All pages include comprehensive SEO metatags via `BaseLayout.astro`:

- **Primary**: `<title>`, `<meta name="description">`, canonical URL (omitted on `noIndex` pages — see [Robots & Indexing](#robots--indexing)). The `<title>` gets ` | David Tofan` only when the result is 60 characters or fewer: Google cuts longer title links off and already shows the site name (from the `WebSite` markup) with each result
- **Open Graph**: `og:type`, `og:title`, `og:description`, `og:image`, `og:site_name`, `og:locale`
- **Twitter Cards**: `twitter:card`, `twitter:title`, `twitter:description`, `twitter:image`, `twitter:creator` — as `<meta name>`, which is what X specifies (Open Graph uses `property`)
- **Article-specific**: `article:published_time`, `article:modified_time`, `article:tag`
- **Keywords**: Generated from article tags

## Structured Data (JSON-LD)

- **Homepage** (every locale): a [`ProfilePage`](https://developers.google.com/search/docs/appearance/structured-data/profile-page) whose `mainEntity` is the author's `Person`, plus a `WebSite` node — Google reads `WebSite.name` on the root homepage to pick the [site name](https://developers.google.com/search/docs/appearance/site-names) shown in results
- **Articles**: `BlogPosting` schema with headline, description, author, mainEntityOfPage, datePublished, and dateModified
- **Projects**: `CreativeWork` with `mainEntityOfPage` set to the project's page on this site; its external website and repository go in `sameAs` (`codeRepository` is only valid on `SoftwareSourceCode`)
- **Listings and special pages**: page-specific JSON-LD where needed (`Blog`, `CollectionPage`, `BreadcrumbList`, `WebPage`, etc.). Certificate dates are converted to ISO 8601 (`2026-02`) because schema.org dates must be ISO
- **One author entity**: `src/lib/structuredData.ts` defines the author once, with `@id` `https://davidtofan.com/#person` and one set of `sameAs` profile URLs; every `author` field and the homepage `Person` use it, so they all declare the same entity. The `#person` / `#website` fragments are JSON-LD node identifiers, not links — they name the person and the site as distinct from the page at `/`, are never fetched, and follow the pattern of Google's own ProfilePage example (`"@id": "#main-author"`)
- **Person details**: `image` is the avatar (`src/assets/img/profile.png`) and `description` the localized role byline (`home.role`), as Google's ProfilePage guidelines ask — not the site's share banner, since a default image should not be used
- **Fallback**: `BaseLayout.astro` emits a default `Person` schema (now only on the 404 page), or accepts page-specific `structuredData` payloads when a route needs more precise semantics

## Sitemap & Robots

- **Sitemap**: Auto-generated via `@astrojs/sitemap` integration (`/sitemap-index.xml`)
- **Freshness**: every URL in the sitemap carries a `lastmod`, resolved in `src/lib/contentMetadata.js`:
  - **Articles / projects** — frontmatter `modified` when set, otherwise the original `date`
  - **Listing pages** (`/`, `/articles/`, `/projects/`, `/certificates/`) — derived from the newest entry each one lists, so they stay fresh automatically as content is added
  - **Static pages** — the explicit `lastModified` in `sitePageMetadata`; bump it by hand when editing one
  - **Drafts** are skipped, so an unpublished entry never makes a listing page look fresher than it is
- **Only `lastmod`**: no `changefreq` or `priority` — Google and Bing ignore both. Only the `xhtml` namespace (for the hreflang alternates) is declared; the plugin's default `image`, `news` and `video` namespaces are switched off
- **Exclusions**: the `filter` in `astro.config.mjs` drops every route in `noIndexRoutes` (the legal pages), so the sitemap never advertises a URL that is served `noindex`
- **robots.txt**: `public/robots.txt` — carries the crawl rules, the IETF AIPREF **Content Signals** declaration, the `License:` directive pointing at `/rsl.xml`, and a single `Sitemap:` line for the index (which lists every sitemap file)
- **Viewing it in a browser**: Chrome shows the sitemap as run-together text, because the hreflang `xhtml:link` elements switch off Chrome's XML tree view. Crawlers read the raw XML and are unaffected; use View Source to read it. Don't add an XSL stylesheet for this — [Chrome removes XSLT in Chrome 155](https://developer.chrome.com/docs/web-platform/deprecating-xslt) (17 Nov 2026)
- **Sitemap link**: Added to `<head>` for discovery

## Featured Thumbnail Images

Articles and projects can have a `featured.png` image in their folder for SEO link previews (og:image, twitter:image):

```
src/content/articles/my-article/
├── index.md
├── featured.png    # Used for og:image, twitter:image
└── img/            # Other article images

src/content/projects/my-project/
├── index.md
└── featured.png    # Used for og:image, twitter:image
```

The `prebuild` script (`scripts/copy-featured-images.mjs`) copies these to `public/articles/` and `public/projects/` during build. These folders are gitignored since the images are regenerated.

An entry **without** a `featured.png` (and no `image` in its frontmatter) falls back to the site thumbnail, `/website-thumbnail.png`, so it never advertises a 404 as its og:image or JSON-LD image. Pages are prerendered in `workerd`, which cannot read the filesystem, so `astro.config.mjs` lists the existing images in Node and injects them as `__FEATURED_IMAGES__` for `getContentImagePath()`. The build prints a `[featured-images]` warning naming every published entry that is using the fallback.

## Code Syntax Highlighting

- **Engine**: Shiki with `github-dark-default` theme
- **Config**: Word wrap enabled, language identifiers on all code blocks
- All markdown code blocks use explicit supported language identifiers (e.g., `bash`, `javascript`, `html`, `text`)
- For plain ASCII diagrams, prefer `text` instead of unsupported fence labels so Shiki does not warn and fall back to plaintext

## Measured results

Lighthouse 12 (headless Chromium, local `wrangler dev` build), and the same audit against the
deployed site for comparison:

| | perf | a11y | best-practices | SEO |
|:--|--:|--:|--:|--:|
| `/` — `GEO_PERSONALIZATION=TRUE` | 100 | 95 | 100 | 92 |
| `/` — `GEO_PERSONALIZATION=FALSE` | 100 | 95 | 100 | 92 |
| `/es/`, `/articles/`, an article page | 100 | 95 | 100 | 92 |

FCP 1.2 s · LCP 1.4 s · TBT 0 ms · CLS 0, identical in both flag states. Desktop CLS on the
long articles was 0.27 while the table of contents was positioned by JavaScript; it is 0 with
CSS `position: sticky`.

> Local numbers are not comparable to production: there is no network latency, and the
> Cloudflare Web Analytics beacon and AI Search snippet are injected at the edge, so they are
> absent locally. The meaningful comparison is the *audit list*, not the score — and no audit
> fails locally that does not also fail on the deployed site.

The three audits that do not reach 100 are all pre-existing and unrelated to the i18n work:

| Audit | Cause | Deliberate? |
|:--|:--|:--|
| `robots-txt` "unknown directive" | `Content-Signal:` and `License:` lines | **Yes** — IETF AIPREF and RSL directives Lighthouse's validator does not know |
| `color-contrast` | white text on `.btn-primary`; `text-surface-500` footer legal links | No — see below |
| `render-blocking-resources` | the single stylesheet | No — Lighthouse estimates 0 ms FCP/LCP savings |

`label-content-name-mismatch` (cards labelled via `aria-labelledby`) and the dark-mode blockquote
contrast failure (2.58:1) used to appear here too; both are fixed.

### Known: `.btn-primary` contrast

White text on `accent-500` is **3.68:1** on the default blue, below the 4.5:1 AA threshold for
normal text. Every regional ramp was generated to match that baseline rather than exceed it, so
all ten land between 3.68 and 3.90 — the shortfall is inherited from the original palette, not
introduced by regional theming:

```text
default #3b82f6  3.68     ES #cb6900  3.78     MX #ca5b8c  3.90
IT      #4d953d  3.70     DE #cc6164  3.85     FR #9a70c8  3.80
```

Moving `.btn-primary` to `accent-600` would clear AA in every region at once (worst case 5.17:1),
at the cost of slightly darker buttons sitewide. That is a design decision about the original
palette, so it is left as-is and recorded here rather than changed silently.

## Static Asset Headers (`public/_headers`)

Custom headers for Cloudflare Workers Static Assets:

- **Fingerprinted assets** (`/_astro/*`): `Cache-Control: public, max-age=31536000, immutable` (1 year)
- **Images & static files**: `Cache-Control: public, max-age=36000` (10 hours)
- **Security headers** (all HTML pages):
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- **Preview protection**: *not needed* — `workersDev: false` in `cloudflare.config.ts` means the Worker has no `*.workers.dev` URL and no Version/Preview URLs, so the site is reachable only on `davidtofan.com` (both are off on the deployed Worker as well). If that is ever turned on, see the note in `public/_headers`: host-scoped rules (`https://<worker>.<account>.workers.dev/*`) cannot be verified under `astro preview`, and an over-matching rule would `noindex` the production domain.

### Caching model (verified against production)

Three layers, each doing one job:

| Resource | `Cache-Control` | Set by | Edge |
|:--|:--|:--|:--|
| `/_astro/*` (fingerprinted) | `public, max-age=31536000, immutable` | `_headers` | `HIT` |
| Fonts (`.woff`, `.woff2`) | `public, max-age=31536000, immutable` | `_headers` | `HIT` |
| Images, `robots.txt`, manifest | `public, max-age=36000` | `_headers` | `HIT` |
| **Prerendered HTML** (incl. `/` by default) | `public, max-age=0, must-revalidate` | Workers Static Assets default | `HIT` |
| **`/` — only when the flag is on** | `private, no-cache, must-revalidate` | `src/pages/index.astro` | never cached |

The HTML line looks aggressive but is correct, and is Cloudflare's own default for Static
Assets. The two directives serve different consumers: the *browser* revalidates on every
navigation, so a deploy is visible immediately, while *Cloudflare* still answers from its edge
cache (`cf-cache-status: HIT`). Because every prerendered page carries an `ETag`, that
revalidation is a `304` from the nearest edge, not a re-download.

**With the flag on**, `/` is deliberately excluded from all shared caching: it is personalized
per visitor, so `private` keeps it out of the edge and `no-cache` forces revalidation. That does
mean the homepage costs a Worker invocation on every view rather than only on the first — the
price of resolving geolocation server-side instead of flashing it in after paint. In the default
state `/` is cached at the edge like every other page.

> **Tempting but unsafe**: adding `stale-while-revalidate` to HTML would remove the 304 round
> trip. There is no safe `_headers` rule for it here — HTML paths like `/articles/*` also match
> `/articles/<slug>/featured.png`, and duplicate `Cache-Control` values are *joined*, not
> overridden, producing exactly the breakage described below. Leave HTML on the default.

### Splats vs. placeholders (avoid duplicate headers)

Every rule that matches a request is applied, and duplicate header names are **joined with a
comma** — there is no "most specific rule wins". Two patterns behave very differently:

| Pattern | Matches | Use for |
|:--|:--|:--|
| `*` (splat) | greedily, **including `/`** | whole subtrees (`/_astro/*`, `/img/*.webp`) |
| `:name` (placeholder) | everything **except `/`** | a single segment (`/:file.png` = root level only) |

So `/*.png` does **not** mean "root-level PNGs" — it also matches `/_astro/<name>.<hash>.png`
and `/img/<dir>/<name>.png`. That previously produced conflicting values like:

```text
Cache-Control: public, max-age=31536000, immutable, public, max-age=36000
Content-Type: image/webp, image/webp, image/webp
```

Root-level rules therefore use `/:file.<ext>`, and each nested location has exactly one rule per
extension. When adding a rule, check it does not overlap an existing one, then verify with:

```bash
curl -sI http://localhost:4321/_astro/<some-fingerprinted-file>.png   # under npx astro preview
```

Each of `Cache-Control`, `Content-Type`, and `X-Content-Type-Options` should appear once, with a
single value.

> **Note**: `public/_headers` only applies to **static assets**. In the default state every
> route is prerendered, so all security headers come from there. When `GEO_PERSONALIZATION` is
> on, `/` is rendered on demand and is no longer an asset, so it sets the same `Link`,
> `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy` values itself via
> `Astro.response.headers` in `src/pages/index.astro` — **if you change one in `_headers`, change
> it there too, or the two states will disagree.** For additional headers, use Cloudflare
> [Transform Rules](https://developers.cloudflare.com/rules/transform/).

## Robots & Indexing

- **Default**: All pages have `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">` for full search engine indexing
- **noIndex option**: Pages passing `noIndex={true}` to `BaseLayout` get `noindex, nofollow` instead, and no `<link rel="canonical">` — a canonical says "index this URL", which contradicts `noindex` (and the 404 page's own URL redirects)
- **Legal pages**: `/ai-licensing-terms/`, `/disclaimer/`, and `/imprint/` are kept out of search results by three agreeing mechanisms — the `noIndex` prop, an `X-Robots-Tag: noindex, nofollow` header in `public/_headers`, and exclusion from the sitemap
- **Preview URLs**: none exist (`workersDev: false`), so no `X-Robots-Tag` rule is needed; see **Static Asset Headers** above

> **Why not `Disallow:` in robots.txt?** Disallowing a path stops crawlers from *fetching* it, which
> means they never read the `noindex` directive — so a linked URL can still end up in the index,
> listed without a description. Keeping these pages crawlable while serving `noindex` is what
> actually removes them from search results.

## Early Hints

Enable in Cloudflare Dashboard: **Speed > Optimization > Content Optimization > Early Hints**. Cloudflare automatically caches and sends 103 Early Hints based on Link headers.
