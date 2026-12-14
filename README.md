# David Tofan - Personal Website

Personal website built with [Astro](https://astro.build) and deployed on [Cloudflare Workers](https://workers.cloudflare.com).

## Tech Stack

- **Framework**: [Astro 7](https://astro.build) with TypeScript
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com) via `@tailwindcss/vite` with the Typography plugin
- **Deployment**: [Cloudflare Workers](https://workers.cloudflare.com) with the official `@astrojs/cloudflare` adapter (v15), built and deployed with the [Cloudflare CLI (`cf`)](https://developers.cloudflare.com/cf/) from `cloudflare.config.ts`
- **Search**: [Cloudflare AI Search](https://developers.cloudflare.com/ai-search/) modal via Web Components
- **Analytics**: [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/) — cookieless; enabled via dashboard *automatic setup*, so the beacon is injected at the edge and does **not** appear anywhere in this repo
- **Content**: Markdown with Zod validation (Content Collections), rendered by [Sätteri](https://satteri.bruits.org/), Astro's built-in Markdown processor, with two in-repo plugins (external links, scrollable tables)
- **Fonts**: System font stack (no external CDN dependencies)
- **Design**: [Canva](https://www.canva.com)
- **Stock Images**: [Unsplash](https://unsplash.com) (Travel project)
- **AI Coding**: [Anthropic Claude](https://anthropic.com)

## Project Structure

```
src/
├── assets/img/           # Optimized images (logo, profile)
├── components/           # Reusable UI components
│   ├── ArticleCard.astro
│   ├── CertificateCard.astro
│   ├── Footer.astro
│   ├── Header.astro
│   ├── LanguagePicker.astro  # Language dropdown, beside the theme toggle
│   ├── LocaleOffer.astro     # Dismissible "also available in …" line on /
│   ├── ProjectCard.astro
│   ├── ReadingProgress.astro
│   ├── ScrollToTop.astro
│   ├── TableOfContents.astro
│   ├── agent-ready-guide/  # Interactive components for the AI-agent-ready guide
│   └── pages/            # Page bodies shared by every locale's thin route
│       ├── Articles.astro
│       ├── Certificates.astro
│       ├── Home.astro
│       ├── NotFound.astro
│       └── Projects.astro
├── config/
│   └── site.ts           # Site config (name, URLs, nav, AI Search)
├── content/              # Markdown content
│   ├── articles/         # Blog articles
│   │   └── [slug]/
│   │       ├── index.md
│   │       ├── featured.png
│   │       └── img/      # Article images
│   └── projects/
│       └── [slug]/
│           └── index.md
├── data/
│   └── certificates.json # Certificates data
├── i18n/                 # Language layer (no third-party i18n dependency)
│   ├── regions.ts        # country→language, accent profiles, timezone fallback
│   ├── ui.ts             # UI string dictionary for the 5 locales
│   └── utils.ts          # useTranslations, Accept-Language resolution
├── layouts/
│   └── BaseLayout.astro  # Main layout with SEO
├── lib/
│   ├── certificates.ts     # Certificate utilities
│   ├── contentMetadata.js  # Sitemap lastmod map, static page metadata, noindex routes
│   ├── readingTime.ts      # Reading time estimation
│   └── structuredData.ts   # Shared JSON-LD nodes (author, WebSite, ProfilePage)
├── pages/
│   ├── 404.astro
│   ├── index.astro               # Prerendered by default; the only route that
│   │                              # can become on-demand (GEO_PERSONALIZATION)
│   ├── certificates.astro
│   ├── ai-licensing-terms.astro  # Legal — AI/crawler licensing (noindex)
│   ├── disclaimer.astro          # Legal — disclaimer (noindex)
│   ├── imprint.astro             # Legal — site identification + privacy notice (noindex)
│   ├── articles/
│   │   ├── index.astro
│   │   ├── [...slug].astro
│   │   └── ai-agent-ready-website-cloudflare-guide/
│   │       └── index.astro       # Custom-designed landing page for that guide
│   ├── projects/
│   │   ├── index.astro
│   │   └── [...slug].astro
│   └── {es,de,it,zh}/            # Literal locale folders, as Astro's i18n
│       ├── index.astro           # guide requires. Each file is three lines,
│       ├── articles/index.astro  # rendering the shared component in
│       ├── projects/index.astro  # components/pages/
│       └── certificates.astro
├── styles/
│   └── global.css
├── types/
│   └── index.ts          # Shared TypeScript types
├── env.d.ts
└── content.config.ts     # Content collection schemas
```

`src/config/site.ts` also contains the AI Search feature flag and endpoint configuration.

Notable files outside `src/`:

| Path | Purpose |
|:--|:--|
| `cloudflare.config.ts` | Worker configuration for `cf` and the adapter: name, compatibility date, custom domain, bindings, and the `GEO_PERSONALIZATION` flag |
| `public/robots.txt` | Crawl rules, IETF AIPREF Content Signals, `License:` directive, sitemaps |
| `public/rsl.xml` | RSL 1.0 machine-readable license document |
| `public/_headers` | Cache, security, `Link`, and `X-Robots-Tag` headers for Static Assets |
| `public/_redirects` | Content aliases, `/sitemap.xml`, and legacy Hugo `/post/<slug>/` URLs (301s) |
| `scripts/copy-featured-images.mjs` | `prebuild` — copies `featured.png` into `public/` |
| `scripts/update-deps.sh` | Dependency upgrade + verification harness |

## Commands

```bash
npm install             # Install dependencies
npm run dev             # cf dev: runs astro dev on Cloudflare's local runtime (localhost:4321)
npm run build           # Copy featured images, then cf build (astro build + Build Output + types)
npm run preview         # Build, then serve the production build locally (astro preview, workerd)
npm run deploy          # Build, then cf deploy --prebuilt to Cloudflare Workers
npm run generate-types  # Regenerate .cloudflare/types/index.d.ts without building
```

`cf build` writes the deploy-ready **Build Output** to `.cloudflare/output/v1/` (gitignored), not
`dist/`: `workers/default/assets/` holds the static site and `workers/default/worker.config.json`
the resolved Worker settings that `cf deploy` uploads. `npm run deploy` deploys that output with
`--prebuilt`, because a bare `cf deploy` runs `astro build` itself and would skip the `prebuild`
step that copies the featured images.

**Local Explorer**: while `npm run dev` is running, open
[`/cdn-cgi/local/explorer`](http://localhost:4321/cdn-cgi/local/explorer) to inspect the local
`SESSION` KV data and browse the logs and traces of every local request.
See [Local Explorer](https://developers.cloudflare.com/workers/local-development/local-explorer/).

### Verifying a Build Before Deploying

Run these after `npm run build` — none of them deploy anything:

```bash
npx astro preview                    # Serve the built site on localhost:4321 via workerd
```

```bash
npx cf deploy --prebuilt --dry-run   # Validate the Build Output and list bindings; uploads nothing
```

```bash
npx cf workers check --prebuilt      # Bundle size + Worker startup CPU (on-demand builds only)
```

`cf workers check` writes a `worker-startup.cpuprofile` flamegraph to the repo root
(gitignored) that can be opened in Chrome DevTools or VS Code. In the default assets-only state
there is no Worker bundle to profile, and it stops with
`Startup profiling requires a Worker entrypoint`.

The site ships with `GEO_PERSONALIZATION` **off**, so a normal build is assets-only. If a
release touches `src/pages/index.astro`, `astro.config.mjs` or `cloudflare.config.ts`, build the
other state too — the two produce structurally different deploys. See
[Feature flag: `GEO_PERSONALIZATION`](#feature-flag-geo_personalization):

```bash
GEO_PERSONALIZATION=TRUE npm run build && npx cf deploy --prebuilt --dry-run
```

`astro preview` serves the real Build Output in `workerd` and applies `public/_headers` and
`public/_redirects`, so it is the closest local check to production. When Astro detects a coding
agent it starts the preview as a background daemon; manage it with `npx astro preview status` and
`npx astro preview stop`. Two expected differences from production:

- **Article images 404.** They are emitted as `/cdn-cgi/image/...` URLs, which only
  Cloudflare's edge can serve; the local asset router cannot match that path. Images render
  normally under `npm run dev` (served via `/_image`) and in production. See the image service
  note below.
- **Cloudflare AI Search** calls the live endpoint, so it needs network access.

### Updating Dependencies

Use the helper script — it upgrades, verifies the result end to end, and rolls back if
anything breaks.

```bash
npm run deps:check
```

Reports what is outdated and whether `compatibility_date` is behind. **Writes nothing.**

```bash
npm run deps:update
```

Applies updates *within* the `^` ranges in `package.json`, then runs the full verification
chain. To include major version bumps:

```bash
./scripts/update-deps.sh --apply --latest
```

Other flags: `--force` (allow a dirty `package.json`/`package-lock.json`), `--help`.

**What it verifies**, in order — any failure stops the run:

1. `npm run build` completes and produces `.cloudflare/output/v1/workers/default/assets`
2. `npx cf deploy --prebuilt --dry-run` validates the Build Output
3. `npx cf workers check --prebuilt` reports bundle size and startup CPU — only when the build
   has a Worker bundle; an assets-only build has nothing to profile and the step is skipped
4. `npx astro preview` boots and passes 13 route checks (pages, 301s, a 307, a 404)
5. `/_astro/*` assets return exactly one `Cache-Control` — guards against the overlapping
   `_headers` rules described under [Splats vs. placeholders](#splats-vs-placeholders-avoid-duplicate-headers)

**What it will never do:** deploy (only ever `--dry-run`), touch the Cloudflare API, run any
`git` write command, edit `cloudflare.config.ts` / `astro.config.mjs` / `public/_headers` /
`src/`, delete `.cloudflare/state/` (local KV state), or kill a dev or preview server it did not
start (its own preview runs with `--ignore-lock`, independent of yours).

On failure it restores `package.json` + `package-lock.json` from its snapshot, reinstalls with
`npm ci`, and exits non-zero. Logs and snapshots land in `.deps-update/` (gitignored).

It deliberately **reports** a suggested `compatibility_date` rather than editing it, because
that changes runtime behavior — see [Compatibility date](#compatibility-date) below.

#### Compatibility date

`compatibilityDate` in `cloudflare.config.ts` is pinned to the date implemented by the installed
`workerd` (the version string `1.20261208.1` maps to `2026-12-08`), so local runs and the
deployed Worker agree. `npm run deps:check` prints both values when they drift. `cf` and the
adapter's `@cloudflare/vite-plugin` each depend on `miniflare`/`workerd`; today they resolve one
version, but if `npm ls workerd` ever shows two, the script reads the hoisted one, so pin to the
older of the two dates.

Bump it deliberately, not automatically: read the
[compatibility flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/)
that became default in between, then edit `cloudflare.config.ts` and re-run `npm run deps:check`.
The move from `2026-10-12` to `2026-12-08` picked up two defaults from `2026-11-17`, `request.signal`
for client disconnects and the new module registry. Both only affect Worker code, which this site
runs only with the flag on; that build was checked under `astro preview`.

Two flags matter here:

- `nodejs_compat` — **redundant** for compatibility dates ≥ `2026-08-04`, where Workers enables
  it (and `nodejs_compat_v2`) by default. Kept in the config so Node APIs stay available if the
  date is ever lowered; the tooling ignores it.
- `global_fetch_strictly_public` — has **no** "default as of" date, so it only ever applies
  while listed explicitly. Do not remove it.

#### Manual upgrades

The commands below are what the script automates; use them for one-off bumps.

##### Cloudflare CLI (`cf`)

`cf` is installed locally as a dev dependency, so updates are per-project. A global `cf` also
works here: it runs the project's copy.

```bash
npx cf --version              # Check the current version
npm i -D cf@latest            # Update to the latest version
```

`@astrojs/cloudflare` v15 builds through `@cloudflare/vite-plugin` 2.x, which reads only
`cloudflare.config.ts`, and requires `astro ^7.5.0`, so upgrade the adapter and Astro together.
`cf` needs Node `^22.23.0 || ^24.22.0 || ^26.12.0`.

##### Astro

Use the official upgrade CLI, which upgrades `astro` together with the official integrations (`@astrojs/cloudflare`, `@astrojs/sitemap`) to compatible versions:

```bash
npx @astrojs/upgrade          # Recommended: upgrade Astro + official integrations
```

To update just the core `astro` package manually:

```bash
npm install astro@latest
```

After updating, run `npm run build` to regenerate types and confirm the build still passes.

##### Approving install scripts (npm 11+)

npm 11 blocks lifecycle scripts until they are approved. A fresh `npm install` will report that
`workerd` (the Workers runtime behind prerendering, `astro preview` and `cf dev`) has a pending
install script, and it is **required**. (`esbuild` used to be listed too; Vite 8 no longer
installs it.)

```bash
npm install-scripts ls        # Review what is pending
```

```bash
npm install-scripts approve workerd
```

Approvals are recorded per exact version in the `allowScripts` field of `package.json`, so they
need re-approving after a `workerd` version bump.

### Development Workflow

1. **Local development** (`cf dev` runs `astro dev` on Cloudflare's local runtime; Local
   Explorer at `/cdn-cgi/local/explorer`):
   ```bash
   npm run dev
   ```

2. **Preview the production build locally**:
   ```bash
   npm run preview
   ```

3. **Deploy to production**:
   ```bash
   npm run deploy
   ```

## AI Search Configuration

Cloudflare AI Search is configured in `src/config/site.ts` through the exported `aiSearchConfig` object.

The current implementation follows Cloudflare's `search-modal-snippet` Component API Reference, especially the common props (`api-url`, `placeholder`, `theme`, `hide-branding`) and the modal-specific props (`max-results`, `show-url`, `show-date`, `shortcut`).

```ts
export const aiSearchConfig = {
  enabled: true,
  apiUrl: 'https://ai-search.davidtofan.com/',
  snippetVersion: 'v0.0.36',
  placeholder: "Search David's articles, projects, certificates, and Cloudflare guides...",
  shortcut: 'k',
  maxResults: 5,
  showUrl: true,
  showDate: true,
  hideBranding: false,
};
```

- **Enable / disable the feature**: set `enabled` to `true` or `false`.
- **Endpoint host**: `apiUrl` is the custom domain `ai-search.davidtofan.com`, a proxied CNAME to the instance's public endpoint (`https://<id>.search.ai.cloudflare.com/`). Being in the zone, it gets the zone's WAF and its own rate limiting rule. The snippet script (`/assets/<snippetVersion>/search-snippet.es.js`), the `/search` API and the `/mcp` endpoint (advertised in the agent note) are all served from it. To point the site at another AI Search instance, change the CNAME target, not `apiUrl`.
- **Change the search prompt text**: update `placeholder` to better match the site's content focus.
- **Change result count**: update `maxResults`.
- **Show content dates**: set `showDate` to `true` or `false`.
- **Show Cloudflare branding**: keep `hideBranding: false` if you want the default “Powered by Cloudflare” attribution visible.
- **Change snippet version**: update `snippetVersion` if Cloudflare releases a newer embed asset version.

The search button, modal markup, and snippet loader all read from this config, so no edits are needed in the header or layout when toggling the feature or changing the AI Search endpoint.

> **Note**: `npm run build` (through `cf build`) regenerates `.cloudflare/types/index.d.ts`, the `Env` and Workers runtime types inferred from `cloudflare.config.ts`; `tsconfig.json` includes it. Run `npm run generate-types` to refresh it without building.
>
> **Note**: On the first `npm run dev` after dependency or config changes, Vite may re-optimize dependencies and trigger a couple of automatic reloads. That is expected — if the CLI reports `Dev server process exited before becoming ready`, simply run it again.
>
> **Note**: Astro 7 can run the dev server as a background daemon (it does this automatically in non-interactive shells, and on demand with `astro dev --background`). Manage it with `npx astro dev status`, `npx astro dev logs`, and `npx astro dev stop`; the daemon writes its own log to `.astro/dev.log`. `astro preview` also backgrounds itself when run by a coding agent (`npx astro preview status` / `stop`).

## Adding Content

### Article

Create `src/content/articles/my-article/index.md`:

```md
---
title: Article Title
date: 2024-01-15
modified: 2024-01-16
description: Brief description for SEO.
tags: ["application security", "cloudflare"]
---

Content here...
```

Omit `modified` on a brand-new article; add it on the first substantive edit — see
[Updating existing content](#updating-existing-content).

`tags` are the **Filter by topic** buttons on `/articles/`, so they come from a closed list,
`ARTICLE_TOPICS` in `src/content.config.ts`, and the build fails on anything else:

- **Reuse before adding.** Pick 1–4 existing topics. Add a new one only when several articles
  would share it — a topic with a single article is a filter button that finds one post.
- **Subjects, not formats or products.** "resources" describes a format and "workers" a
  product; file the article under the subject it covers (`developers`) and let the title and
  body carry the rest.
- **Order matters.** Most specific topic first, `cloudflare` last: cards show the first three
  tags and the article header the first four.
- **Renaming or merging a topic** breaks old `/articles/?tag=` links softly — an unknown topic
  shows all articles — so no redirect is needed.

Add images to the same folder and reference with `![Alt](img/image.png)`. Add `featured.png` beside `index.md` when you want an automatic og:image / twitter:image fallback; without one, the site thumbnail is used.

### Project

Create `src/content/projects/my-project/index.md`:

```md
---
title: Project Name
date: 2024-01-01
description: Project description.
website: https://example.com
github: https://github.com/user/repo
tags: ["tech1", "tech2"]
status: active
featured: false
---

Details here...
```

### Certificate

Add to `src/data/certificates.json`:

```json
{
  "name": "Certificate Name",
  "organization": "Issuing Org",
  "link": "https://credential-url",
  "icon": "https://icon-url.png",
  "date": "Jan 2024"
}
```

### Updating Existing Content

**Convention: never change `date` on a published article or project — add or bump `modified`
instead.** `date` is the publication date and is what readers and `datePublished` refer to;
rewriting it makes an old post look new and loses the original timeline.

When making a substantive edit — new sections, corrected guidance, added references, anything a
returning reader would want to know changed — set `modified` to the date of the edit:

```md
---
title: Article Title
date: 2024-01-15
modified: 2026-09-01
---
```

Skip it for typo fixes, formatting, and link repairs; `modified` signals meaningful change, and
bumping it for trivia trains crawlers to ignore it.

Setting `modified` updates three things at once, with no other file to touch:

| Surface | Where it comes from |
|:--|:--|
| `<meta property="article:modified_time">` | `getEffectiveModifiedTime()` → `BaseLayout.astro` |
| JSON-LD `BlogPosting.dateModified` | same helper, via `src/pages/articles/[...slug].astro` |
| Sitemap `<lastmod>` | `buildSitemapLastmodMap()` in `src/lib/contentMetadata.js` |

When `modified` is absent, all three fall back to `date`, so leaving it off is safe — just less
accurate. Because listing pages derive their own `lastmod` from the newest entry they list, a
bumped `modified` also refreshes `/`, `/articles/`, and `/projects/`.

> **Write the date bare — no inline comment.** The sitemap reads frontmatter with its own regex
> (`parseFrontmatterDate` in `src/lib/contentMetadata.js`), which captures the rest of the line,
> so `modified: 2026-09-01 # updated refs` parses as an invalid date and silently falls back to
> `date`. Astro's Zod schema still accepts it — YAML strips the comment — so the two disagree
> and only the sitemap is wrong. Use `YYYY-MM-DD` and nothing else.

Static pages under `src/pages/` have no frontmatter; bump their `lastModified` in
`sitePageMetadata` (`src/lib/contentMetadata.js`) by hand instead — see
[Editing the legal pages](#editing-the-legal-pages).

## Frontmatter Reference

### Articles

| Field         | Type     | Required | Description              |
|:--------------|:---------|:---------|:-------------------------|
| `title`       | string   | Yes      | Article title, 60 characters or fewer (the `<title>` gets " \| David Tofan" only while it still fits) |
| `date`        | date     | Yes      | Publication date         |
| `modified`    | date     | No       | Last substantial update; used for `dateModified` and sitemap freshness |
| `description` | string   | Yes      | SEO description, unique per page and 155 characters or fewer (Google truncates longer ones) |
| `tags`        | string[] | No       | Topics from `ARTICLE_TOPICS`, most specific first ([details](#article)) |
| `draft`       | boolean  | No       | Hide from production     |
| `featured`    | boolean  | No       | Show on homepage         |
| `image`       | string   | No       | Explicit social/share image override |
| `imageAlt`    | string   | No       | Share image alt text     |
| `readingTime` | number   | No       | Manual override for reading time |
| `type`        | string   | No       | Hugo compatibility field |
| `showTableOfContents` | boolean | No | Toggle article TOC       |

### Projects

| Field         | Type     | Required | Description                         |
|:--------------|:---------|:---------|:------------------------------------|
| `title`       | string   | Yes      | Project name, 60 characters or fewer |
| `date`        | date     | Yes      | Start date                          |
| `modified`    | date     | No       | Last substantial update; used for `dateModified` and sitemap freshness |
| `description` | string   | Yes      | Brief description, unique and 155 characters or fewer; also shown under the project title |
| `website`     | string   | No       | Live URL                            |
| `github`      | string   | No       | Repository URL                      |
| `image`       | string   | No       | Explicit social/share image override |
| `imageAlt`    | string   | No       | Share image alt text                |
| `tags`        | string[] | No       | Technologies                        |
| `draft`       | boolean  | No       | Hide from production                |
| `status`      | enum     | No       | `active`, `completed`, `archived`   |
| `featured`    | boolean  | No       | Show on homepage                    |
| `showTableOfContents` | boolean | No | Toggle project TOC                  |
| `aliases`     | string[] | No       | Legacy paths (Hugo compatibility); projects only |

## Features

### UI/UX
- **Fixed header**: Always visible navigation bar on all devices
- **Dark/Light mode**: Follows the OS setting — including live changes — until the visitor picks a
  theme with the toggle. Only a choice that differs from the OS is stored, so toggling back to the
  OS's own theme returns to "follow system". Persists across page navigations
- **AI Search modal**: Cloudflare AI Search button in the header with Cmd/Ctrl+K shortcut support
- **Theme-aware browser chrome**: `html`-level `color-scheme` and custom scrollbar variables keep the right-edge gutter aligned with light/dark mode
- **Language picker**: Dropdown beside the theme toggle, switching between the five supported
  languages; the choice is remembered and also re-themes the site (see below)
- **Regional accent**: `<html data-region>` swaps the accent ramp and a low-opacity geometric
  motif based on the visitor's country, resolved before first paint
- **View Transitions**: Smooth page navigation with Astro's ClientRouter
- **Link Prefetching**: every same-origin link is prefetched on hover/focus (`prefetchAll: true`,
  the ClientRouter default), falling back to tap under Save-Data or slow connections. Prefetches are
  static-asset requests, so they cost nothing
- **Reduced motion**: `prefers-reduced-motion` turns off smooth scrolling, entry animations and
  transitions site-wide; the homepage's LCP text (heading and tagline) is never animated
- **Skip link**: "Skip to content" (localized) is the first Tab stop and jumps to `<main>`
- **Accessible cards**: article and project cards are stretched-link cards — the whole card is
  clickable, but the link's accessible name is exactly the visible title
- **Mobile scroll-to-top button**: Floating button on articles/projects (hidden on desktop)
- **Responsive design**: Mobile-first with optimized text sizes (`prose-base` on mobile, `prose-lg` on desktop);
  long code tokens and URLs wrap, and wide Markdown tables scroll inside their own focusable region
  (`markdownScrollableTables` in `astro.config.mjs`) instead of widening the page

### Articles
- Reading progress bar
- Dynamic reading time calculation
- Sticky table of contents with scroll highlighting (desktop) — pure CSS `position: sticky`, so
  it causes no layout shift. This depends on `overflow-x: clip` (never `hidden`) on `html`/`body`;
  see `src/styles/global.css`
- Topic filtering, deep-linkable as `/articles/?tag=<topic>`

### Content
- External links open in new tab with proper rel attributes
- URL aliases and legacy Hugo `/post/<slug>/` URLs redirect with a single 301 (`public/_redirects`)
- Image optimization via Cloudflare's edge (`imageService: 'cloudflare'`): images use `/cdn-cgi/image/onerror=redirect,.../_astro/*` URLs, optimized at the edge when [Image Transformations](https://developers.cloudflare.com/images/transform-images/) are enabled on the zone, and transparently falling back to the original image when they are not
- Custom 404 page with site branding
- Accent colour is a CSS-variable ramp (`--accent-50` … `--accent-950`), blue by default and
  overridden per region — see [Internationalization & SEO](#internationalization--seo)

## SEO & Performance

### Metatags

All pages include comprehensive SEO metatags via `BaseLayout.astro`:

- **Primary**: `<title>`, `<meta name="description">`, canonical URL (omitted on `noIndex` pages — see [Robots & Indexing](#robots--indexing)). The `<title>` gets ` | David Tofan` only when the result is 60 characters or fewer: Google cuts longer title links off and already shows the site name (from the `WebSite` markup) with each result
- **Open Graph**: `og:type`, `og:title`, `og:description`, `og:image`, `og:site_name`, `og:locale`
- **Twitter Cards**: `twitter:card`, `twitter:title`, `twitter:description`, `twitter:image`, `twitter:creator` — as `<meta name>`, which is what X specifies (Open Graph uses `property`)
- **Article-specific**: `article:published_time`, `article:modified_time`, `article:tag`
- **Keywords**: Generated from article tags

### Structured Data (JSON-LD)

- **Homepage** (every locale): a [`ProfilePage`](https://developers.google.com/search/docs/appearance/structured-data/profile-page) whose `mainEntity` is the author's `Person`, plus a `WebSite` node — Google reads `WebSite.name` on the root homepage to pick the [site name](https://developers.google.com/search/docs/appearance/site-names) shown in results
- **Articles**: `BlogPosting` schema with headline, description, author, mainEntityOfPage, datePublished, and dateModified
- **Projects**: `CreativeWork` with `mainEntityOfPage` set to the project's page on this site; its external website and repository go in `sameAs` (`codeRepository` is only valid on `SoftwareSourceCode`)
- **Listings and special pages**: page-specific JSON-LD where needed (`Blog`, `CollectionPage`, `BreadcrumbList`, `WebPage`, etc.). Certificate dates are converted to ISO 8601 (`2026-02`) because schema.org dates must be ISO
- **One author entity**: `src/lib/structuredData.ts` defines the author once, with `@id` `https://davidtofan.com/#person` and one set of `sameAs` profile URLs; every `author` field and the homepage `Person` use it, so they all declare the same entity. The `#person` / `#website` fragments are JSON-LD node identifiers, not links — they name the person and the site as distinct from the page at `/`, are never fetched, and follow the pattern of Google's own ProfilePage example (`"@id": "#main-author"`)
- **Person details**: `image` is the avatar (`src/assets/img/profile.png`) and `description` the localized role byline (`home.role`), as Google's ProfilePage guidelines ask — not the site's share banner, since a default image should not be used
- **Fallback**: `BaseLayout.astro` emits a default `Person` schema (now only on the 404 page), or accepts page-specific `structuredData` payloads when a route needs more precise semantics

### Sitemap & Robots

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

### Featured Thumbnail Images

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

### Code Syntax Highlighting

- **Engine**: Shiki with `github-dark-default` theme
- **Config**: Word wrap enabled, language identifiers on all code blocks
- All markdown code blocks use explicit supported language identifiers (e.g., `bash`, `javascript`, `html`, `text`)
- For plain ASCII diagrams, prefer `text` instead of unsupported fence labels so Shiki does not warn and fall back to plaintext

### Cloudflare Workers Static Assets

This site uses [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) for optimal cost and performance.

#### Routing & Billing

These are assumptions:

**As shipped, every request is a free static asset request** — the site deploys assets-only,
with no Worker script at all.

| Request Type | Served By | Cost |
|:-------------|:----------|:-----|
| `/` (homepage) — **default** | Static Assets | **FREE** |
| `/` (homepage) — only if `GEO_PERSONALIZATION="TRUE"` | Worker (on-demand, personalized) | billed invocation |
| All other HTML (`/articles/*`, `/es/*`, …) | Static Assets | **FREE** |
| Astro assets (`/_astro/*.js`, `*.css`) | Static Assets | **FREE** |
| Images, fonts, favicons | Static Assets | **FREE** |
| 404 errors | Static Assets (`404.html`) | **FREE** |
| Redirects (`/world` → `/projects/...`) | Static Assets (`_redirects`) | **FREE** |

**Key points:**
- Every page is prerendered and served as a static file — [free and unlimited](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- No Worker script is uploaded: the deploy is assets-only (`cf deploy --prebuilt --dry-run` reports `Total Upload: 0.00 KiB`), and the assets router answers every request
- Redirects live in `public/_redirects` and are served by Static Assets — no Worker invocation. They are not in Astro's `redirects` config: the adapter appends those *after* `public/_redirects` (so the static rules would sit below a splat) and compiles a dynamic route such as `/post/[...slug]` into an invalid `/articles/*/index.html` destination. `astro dev` / `cf dev` therefore do not follow them (`/world` is a 404 there); `astro preview` and production do
- Host and scheme are normalized at the zone, before `_redirects` runs: a Single Redirect sends `www.davidtofan.com` (http and https) to `https://davidtofan.com` with the path and query, and **Always Use HTTPS** upgrades plain-http apex requests. Single Redirects run before Always Use HTTPS, so every variant reaches the canonical URL in one hop. Keep the www rule's target on the apex over https — pointing it at a host or scheme it also matches would loop
- File storage is free; only Worker invocations are billed, and in the default state there are none
- The multilingual site is entirely static: `/es/`, `/de/`, `/it/`, `/zh/`, the language picker and the hreflang graph cost nothing
- Flipping `GEO_PERSONALIZATION` to `"TRUE"` makes `/` on-demand so it can read `request.cf`. That is the only route that would ever invoke a Worker, and it also sets `runWorkerFirst: ["/"]` — the documented opt-out of asset-first routing, which `cloudflare.config.ts` adds only in that mode precisely because this site depends on asset-first. See [Feature flag](#feature-flag-geo_personalization) for why, and what it costs

#### Configuration (`cloudflare.config.ts`)

`@astrojs/cloudflare` v15 no longer reads Wrangler configuration files; the Worker is configured
in a typed [`cloudflare.config.ts`](https://developers.cloudflare.com/cf/projects/cloudflare-config/)
that `cf` and the adapter's Vite plugin both read. It declares only **Worker** settings: the
adapter supplies the entrypoint (used only when a route is on demand) and the asset source
(Astro's client build), and `cf build` records the resolved result in
`.cloudflare/output/v1/workers/default/worker.config.json`.

```ts
export default defineConfig({
  worker: {
    name: "davidtofan-astro",
    compatibilityDate: "2026-12-08",
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",                          // Serves nearest 404.html
      ...(GEO_PERSONALIZATION ? { runWorkerFirst: ["/"] } : {}), // only while / is on demand
    },
    domains: ["davidtofan.com"],
    workersDev: false,                                       // no workers.dev or Preview URLs
    env: {
      GEO_PERSONALIZATION: bindings.text(GEO_PERSONALIZATION ? "TRUE" : "FALSE"),
      SESSION: bindings.kv({ id: "…" }),                     // Astro Sessions (pinned namespace)
      ASSETS: bindings.assets(),
    },
    // plus: compatibilityFlags, observability
  },
});
```

`runWorkerFirst` is the documented **opt-out of asset-first routing**, so it is set only while
`/` genuinely needs a Worker: with the flag off this site is entirely asset-first, and the
config should say what actually deploys. Deriving it from the flag means the two can no longer
be set out of step.

`workersDev: false` is also `cf`'s default for a Worker with custom domains (and `previewUrls`
follows it); it is written out because the site relies on there being no `*.workers.dev` copy
of it — see [Static Asset Headers](#static-asset-headers-public_headers).

#### Feature flag: `GEO_PERSONALIZATION`

Geolocation-based personalization is behind a single switch in `cloudflare.config.ts`, also
bound as the `GEO_PERSONALIZATION` Workers variable. **It ships off**, so the site stays
assets-only and every request is free. (In that state the deployed Worker has no script, so no
variables or bindings are attached to it and the dashboard shows none; verified on the first
`cf` deploy and on the last Wrangler one.)

```ts
const GEO_PERSONALIZATION_DEFAULT = "FALSE"; // default. Only "TRUE" enables it
```

| | `"TRUE"` | anything else (**default**) |
|:--|:--|:--|
| `/` | rendered on demand | prerendered static file |
| Worker invocations | one per homepage **view** | **zero** — assets-only deploy |
| Country detection (`request.cf`) | yes | no |
| Language offer on `/` | yes | no |
| `dt-lang` cookie redirects `/` → `/es/` | yes, server-side (302) | yes, client-side (see below) |
| Region accent from location | yes | no — nothing about place is inferred |
| Localized routes, picker, hreflang, sitemap | **unchanged** | **unchanged** |
| Language picker re-themes on choice | yes | yes — a stated preference, not an inference |
| Privacy notice on `/imprint/` | adds the country, `Accept-Language` and time-zone signals | states that no location signal is used |

Turning it off does **not** dismantle the multilingual site. `/es/`, `/de/` … stay built, the
picker still works, and the hreflang graph is untouched — those are static files and cost
nothing. Only the parts that need a Worker or infer the visitor's location go away.

##### Turning it on

**One line in `cloudflare.config.ts`.** `runWorkerFirst: ["/"]` and the deployed variable follow
from it automatically.

1. Set the flag to `"TRUE"`:
   ```ts
   const GEO_PERSONALIZATION_DEFAULT = "TRUE";
   ```
2. Rebuild and deploy:
   ```bash
   npm run deploy
   ```

If a later edit ever breaks the link between the flag and `runWorkerFirst`, the build **fails**
with instructions rather than shipping a broken site — see
[Why the build guards this](#why-the-build-guards-this) below.

Weigh two things before deploying:

- **Cost.** Every homepage view becomes a billed Worker request, and on the free plan a spike past
  the daily limit returns `429` on `/` instead of falling back to the static page. See
  [Cost, precisely](#cost-precisely).
- **Consent.** `/` writes `dt-region` from `request.cf.country` on the first visit, before the
  visitor has chosen anything. That falls outside the consent exemption the site otherwise relies
  on (see [Privacy notice](#privacy-notice)), so `/imprint/` drops its "no cookie banner" claim in
  this mode. Either remove that write from `src/pages/index.astro` — the time-zone fallback
  already covers the prerendered pages — or put it behind consent.

`/imprint/` itself needs no edit: it reads the same flag and rewrites its privacy section to match.

##### Turning it off again

Set the flag back to `"FALSE"` and deploy. `runWorkerFirst` drops out with it. Nothing else
changes — no content, URL or translation is affected.

##### Why the build guards this

The two settings are independent in the config but not in reality, and getting them out of step
fails in an unusually quiet way. With `/` on-demand but `run_worker_first` missing, the
`assets_navigation_prefers_asset_serving` compatibility flag (default since 2025-04-01) diverts
any request carrying `Sec-Fetch-Mode: navigate` to asset serving, which finds no `index.html` and
returns `404.html` — **before** the Worker runs. The homepage 404s on a hard refresh while `curl`
still returns `200`, so it passes a scripted smoke test and fails for every real visitor.

`cloudflare.config.ts` therefore derives `runWorkerFirst` from the flag, and `astro.config.mjs`
(which imports the same config) refuses to build if that link is ever broken:

```text
GEO_PERSONALIZATION is enabled, but worker.assets.runWorkerFirst does not include "/" in cloudflare.config.ts.
  …
  Fix: restore `...(GEO_PERSONALIZATION ? { runWorkerFirst: ["/"] } : {})` inside worker.assets.
```

With the flag off, `runWorkerFirst` is simply absent, so no mismatched pair can ship.

##### Checking without committing

`process.env.GEO_PERSONALIZATION` overrides the committed value (resolved in
`cloudflare.config.ts`), so either mode can be built and inspected without touching committed
config:

```bash
GEO_PERSONALIZATION=TRUE npm run build && npx cf deploy --prebuilt --dry-run
```

> **Check with it; change modes in the file.** Because the override is resolved in
> `cloudflare.config.ts`, the Build Output records the matching variable and `runWorkerFirst`, so
> an overridden build is internally consistent (the old Wrangler setup uploaded `"FALSE"` from
> `wrangler.jsonc` regardless). Still, to actually change modes, edit `cloudflare.config.ts` and
> run `npm run deploy`, so the committed config says what is deployed.

The build announces which mode it used, so a wrong deploy is visible in the log:

```text
[geo] personalization DISABLED — / is prerendered (no Worker invocations)
```

Confirm the result rather than trusting the message — the two states differ in the build output:

| | `"TRUE"` | off (**default**) |
|:--|:--|:--|
| `…/workers/default/assets/index.html` | absent | present |
| `…/workers/default/bundle/` | Worker bundle (`entry.mjs` + chunks) | absent |
| `…/workers/default/worker.config.json` | `runWorkerFirst: ["/"]`, `"TRUE"` | no `runWorkerFirst`, `"FALSE"` |
| `cf deploy --prebuilt --dry-run` upload | ~3,899 KiB (gzip ~875 KiB) | **0.00 KiB** — assets only |
| `cf workers check --prebuilt` | ~3,899 KiB bundle, ~28 ms startup (local) | refuses: no Worker entrypoint |

(`…` is `.cloudflare/output/v1`.)

> **Why it is read at build time, not runtime.** The flag controls `export const prerender` on
> `src/pages/index.astro`, which Astro resolves while building — a runtime `env.GEO_PERSONALIZATION`
> lookup inside the Worker could never turn `/` back into a static file. Changing the variable in
> the Cloudflare dashboard alone therefore has no effect; change it in `cloudflare.config.ts` and redeploy.

> **Why the export is a literal.** Astro parses it with a regex over the raw file —
> `/^\s*export\s+const\s+prerender\s*=\s*(true|false);?/m` — so an expression is silently
> ignored and the route quietly falls back to the default. The value is therefore a literal
> `true`, overridden by the `astro:route:setup` integration hook in `astro.config.mjs`, which is
> the supported way to decide this per build.

##### Cost, precisely

In the default state nothing is billed: there is no Worker script, so every request is a static
asset request.

Turning the flag on means **every** request to `/` is a billed Worker request — not just the
first per visitor. Cloudflare's own wording for `run_worker_first` is that "requests matching the
specified patterns will always invoke your Worker script". The billing split is:

| | Billed |
|:--|:--|
| `/` with the flag **off** (default) | no — served as a static asset |
| `/` with the flag on | yes, every request |
| Every other route, either state | no — ["requests to static assets are free and unlimited"](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) |

Note the cause: the cost comes from `/` being on-demand, not from `run_worker_first` itself.
`run_worker_first` only ensures the request actually reaches the Worker — without it, navigation
requests are diverted to asset serving and hit `404.html` instead.

> **Free-plan caveat.** Per Cloudflare's billing docs, requests matched by `run_worker_first`
> that exceed the free-tier limit "will receive a 429 (Too Many Requests) response instead of
> falling back to static asset serving". On the free plan an unusually large traffic spike would
> therefore 429 the homepage rather than degrading to a static page. Turning the flag off removes
> that exposure entirely, because `/` becomes an ordinary static asset.

#### Internationalization & SEO

- **Two independent layers.** Language lives in the URL (`/es/…`) and is resolved by Astro's i18n routing; the regional accent lives in `<html data-region>` and never touches the URL. Madrid and Mexico City therefore share `/es/` but not the palette
- **hreflang** is emitted on the five localized landing routes only — each cluster is bidirectional, self-referencing, and carries a single `x-default` pointing at `/`. Pages with no translation (articles, projects, legal) advertise no alternates, because claiming a `/es/` copy that does not exist is worse than staying silent. The language picker's own links and the sitemap's `xhtml:link` alternates use the same BCP-47 tags as the alternate graph (`en`, `es`, `de`, `it`, `zh-Hans` — `HTML_LANG` in `src/i18n/utils.ts`), so none of them disagree
- **`inLanguage`** is set on every page-level JSON-LD block so the structured data agrees with the hreflang cluster it sits in. On the homepage it sits on the `ProfilePage`, not the `Person`, where it is not a valid property
- **Locale-sticky navigation**: pages without a localized variant are served from English URLs, so a visitor who followed the footer out of `/zh/` would otherwise find every nav link pointing back into the English tree. A small script re-points `a[data-nav-path]` hrefs — never labels, so nothing flashes and the page is not mislabelled. Crawlers have no preference cookie and always receive the plain English URLs; the HTML is byte-identical for everyone
- **When the flag is on**, `/` is served `private, no-cache, must-revalidate` — deliberately not `no-store`, which is a hard back/forward-cache blocker in Chrome and would make every "back" to the homepage pay a full round trip. `no-cache` still keeps the personalized response out of shared caches, and `Vary: Accept-Language, Cookie` records what it varies on. In the default state `/` is an ordinary static asset and gets the same `public, max-age=0, must-revalidate` as every other page

**Supported languages**: English (default, unprefixed), Spanish, German, Italian and Mandarin
Chinese. UI strings live in `src/i18n/ui.ts`; a key missing from a locale falls back to English
per-key, so a partial translation is always safe to ship.

**English is the fallback for everything else.** `resolvePreferredLang()` has no path that
returns an unsupported language: the browser's stated languages are tried first, then the
visitor's country, and anything unresolved lands on English. Portuguese- and French-speaking
countries are mapped explicitly to `'en'` in `COUNTRY_TO_LANG` rather than simply omitted — the
result is identical, but it records the decision instead of leaving it looking like a gap.

> **Note on place vs. language.** BR, PT and FR still have *accent profiles* in `global.css`
> even though their languages are not offered. The two layers are independent by design: the
> profile list is about place, not language, so a visitor in Lisbon or Paris reads English while
> still getting the accent drawn from their own design tradition — the same way a visitor in the
> US reads English and gets the neutral default. Remove an entry from `REGION_CODES` only to
> drop that place's visual identity, not because a language went away.

**Localized surface**: the chrome plus four landing routes (`/`, `/articles/`, `/projects/`,
`/certificates/`). Article and project *bodies* stay English — machine-translating 40+ technical
posts would read worse than not translating them. `i18n.fallback` is deliberately left unset in
`astro.config.mjs`, because with `fallbackType: 'rewrite'` it would generate a localized copy of
every article and project route in all five locales.

**Detecting a visitor** (only when `GEO_PERSONALIZATION="TRUE"`): `/` is the only route where
`request.cf` exists. It reads the country and `Accept-Language`, writes a `dt-region` cookie, and
*offers* a language switch rather than redirecting — the URL never changes under the visitor.
Prerendered pages then read that cookie client-side, so no other route needs a Worker.
A visitor who never touches `/` (arriving at an article from search) still gets their accent,
resolved from `Intl.DateTimeFormat().resolvedOptions().timeZone`.

With the flag off none of this runs: no country is read, no offer is shown, nothing is written
until the visitor picks a language, and the time-zone fallback is skipped too, so nothing about
the visitor's location is inferred.
The language picker still works and still re-themes the site, because an explicit choice is a
stated preference rather than an inference.

> **Why the supplement to `Astro.preferredLocale`?** It only matches codes present in
> `i18n.locales` verbatim, so a header of `es-ES` alone falls through to English. The documented
> fix is custom locale paths (`{ path, codes }`), but that feature requires `output: "server"`
> with *no* prerendered pages — the opposite of this site. `resolvePreferredLang()` in
> `src/i18n/utils.ts` therefore re-reads the header and strips region subtags.

**Remembering a choice**: picking a language writes `dt-lang` and `dt-region` for **30 days**
(`PREF_COOKIE_MAX_AGE` in `src/i18n/regions.ts`, the single value every writer — and the privacy
notice — reads). Both are mirrored into `localStorage` as `lang` / `region`, which has no expiry
and is read first, so in practice a choice lasts until the visitor clears site data. See
[Privacy notice](#privacy-notice) for why none of this needs a cookie banner.

A returning visitor is routed back to their language by an inline script in the head of `/`,
which works with `GEO_PERSONALIZATION` **off** — the homepage stays a free static asset. It uses
`location.replace`, so `/` is replaced rather than pushed and Back from `/de/` goes where the
visitor actually came from. It never fires for a stored `en`, so choosing English is respected.

Crawlers carry no cookie, never run it, and index the English `/`; the served HTML is
byte-identical with and without the cookie, so the edge cache is not fragmented. With
`GEO_PERSONALIZATION` on, the Worker issues a 302 before this script runs and the two never
conflict — the only difference is that the server-side version avoids a round trip.

**Language and colour**: switching language re-themes the site, *unless* the visitor's detected
country already speaks the language they chose — someone in Mexico choosing Spanish keeps
Mexico's palette instead of being flattened into Spain's. Choosing English stores the sentinel
`NEUTRAL_REGION` rather than clearing the region, because "explicitly neutral" and "no preference
yet" must not resolve the same way; clearing it would let detection re-apply the visitor's country
on the next load.

**Accent profiles** live in `src/styles/global.css`, one block per country. Each ramp is generated
by holding the original blue's OKLCH *lightness* curve fixed and rotating only the hue, then
darkening steps 500–700 until each meets or beats the blue's contrast against both `surface-50`
and `surface-950` — which is why they are not round hex values. They reference design traditions,
never flags, and a country without a hand-designed profile inherits the neutral default on
purpose.

**Breadcrumbs**: `BlogPosting` / `CreativeWork` pages emit `BreadcrumbList` in English only, since
article and project detail pages have no localized variants.

##### Adding or removing a language

Everything derives from `src/i18n/ui.ts`, so the language list is not duplicated across the
codebase — but four files still need to agree, because Astro's routing and the sitemap read
their own copies:

| File | Change |
|:--|:--|
| `src/i18n/ui.ts` | add/remove the entry in `languages` and its block in `ui` |
| `src/i18n/utils.ts` | add/remove the `HTML_LANG` and `OG_LOCALE` entries |
| `src/i18n/regions.ts` | `LANG_HOME_REGION`, and point that language's countries somewhere in `COUNTRY_TO_LANG` |
| `astro.config.mjs` | the `locales` array (feeds `i18n.locales` and the localized sitemap `lastmod`s) **and** the sitemap integration's `i18n.locales` |
| `src/pages/<code>/` | the four three-line route files |
| `public/_headers` | the `/<code>/*` block |

The picker, the hreflang graph, the 404's embedded strings and `LANGS` all derive from
`languages`, so they follow automatically. Verify with a build: the sitemap's `hreflang` set and
locale folders in `.cloudflare/output/v1/workers/default/assets/` should both match the new list exactly.

> **Removing a language that has been indexed** leaves its URLs returning 404. If `/fr/` was ever
> crawled, consider a redirect to `/` in `public/_redirects` rather than letting it 404.

#### Astro 7 / Cloudflare Notes

- **Wrangler → `cf` (December 2026)**: `@astrojs/cloudflare` v15 drops Wrangler in favor of the [Cloudflare CLI](https://developers.cloudflare.com/cf/). The project was converted with `npx cf migrate` ([guide](https://developers.cloudflare.com/cf/wrangler/migrate/)): `wrangler.jsonc` became `cloudflare.config.ts`, `wrangler types` / `worker-configuration.d.ts` gave way to the generated `.cloudflare/types/index.d.ts`, and `wrangler dev` / `deploy` / `check startup` became `astro preview` / `cf deploy` / `cf workers check`. Workers Builds must use `npx cf deploy --prebuilt` as its deploy command (build command unchanged: `npm run build`)
- Astro 7 builds on Vite 8. Astro 7.5 requires Node `22.23.4+` and `cf` requires `^22.23.0 || ^24.22.0 || ^26.12.0`, so `engines.node` is `^22.23.4 || ^24.22.0 || ^26.12.0`. `.nvmrc` pins Workers Builds to Node `24` — the build image's default, preinstalled (24.24.0 as of December 2026). A `22.12.0` pin made the build install that version on every run and print `EBADENGINE` for `undici@8` (pulled in by Astro's font provider `unifont`), which needs Node `22.19.0+`
- **Trailing slashes**: pages are built as `<route>/index.html`, and Workers Static Assets
  (`html_handling: "auto-trailing-slash"`) answers the slash-less URL with a `307`. Internal links
  and redirect destinations therefore always end in `/`; `npm run deps:update` warns if the build
  contains one that doesn't. `trailingSlash` itself stays at Astro's default (`'ignore'`); the
  redirects in `public/_redirects` list every alias with and without its slash, so they do not
  depend on it
- **Inline scripts**: every `<script define:vars>` is inlined into — and re-sent with — every HTML
  page. Only scripts that must run before first paint (theme, region, the `/`-only language
  redirect) stay inline; the rest are processed `<script>` modules that import from `src/i18n/`
  and are cached. Template comments use `{/* */}`, which Astro strips, rather than `<!-- -->`,
  which it ships
- **Build Output, not `dist/`**: `cf build` delegates to `astro build`, and the Cloudflare Vite plugin writes the result to `.cloudflare/output/v1/`. In the default state every page is prerendered, `workers/default/` holds only `assets/` and `worker.config.json`, and the site deploys as an **assets-only Worker** with no script at all. With `GEO_PERSONALIZATION="TRUE"`, `workers/default/bundle/` holds a real Worker entry (`entry.mjs`) and only `/` invokes it. `workers/prerender/` is the build-time prerendering Worker; `cf deploy` deploys only the default Worker
- **`cloudflare.config.ts` needs no entrypoint or asset directory.** The adapter defaults the entrypoint to `@astrojs/cloudflare/entrypoints/server` and takes the assets from Astro's client build; neither field exists in `cloudflare.config.ts`
- **Markdown**: rendered by [Sätteri](https://satteri.bruits.org/), Astro 7's built-in, Rust-based processor. `@astrojs/markdown-satteri` is listed only to pass plugins through `satteri()`; it and `satteri` already ship with `astro`, so they add no packages. Two plugin objects in `astro.config.mjs` (no dependency) do what the old `unified()` pipeline did: `markdownExternalLinks` gives `http(s)://` and `//` links `target="_blank"` and `rel="nofollow noopener external"` (replacing `rehype-external-links`), and `markdownScrollableTables` wraps tables in `.table-scroll`. Moving off `unified()` dropped `@astrojs/markdown-remark`, `rehype-external-links` and 123 packages in all (December 2026). `rawHtml` stays off, so HTML written inside Markdown (the travel cards, the Radar iframe, inline SVG) is emitted exactly as authored and the plugins never touch it. GFM column alignment is emitted as `style="text-align: …"`, which, unlike the old `align` attribute, is not overridden by Typography's `text-align: start`
- The adapter's `platformProxy` option no longer exists in v14 (the Cloudflare Vite plugin provides the real `workerd` runtime in dev) and has been removed from `astro.config.mjs`
- `npm run dev` runs against Cloudflare's local `workerd` runtime, so development behavior is closer to production than in older Astro versions
- Tailwind is wired through the `@tailwindcss/vite` plugin in `astro.config.mjs`; this project no longer uses the deprecated `@astrojs/tailwind` integration
- Tailwind's CSS entrypoint is `src/styles/global.css`, which uses `@import "tailwindcss"` and explicitly loads `tailwind.config.mjs` with `@config`
- The old `postcss.config.cjs` file was removed as part of the Tailwind v4 migration
- Astro-scoped `<style>` blocks that use Tailwind utilities via `@apply` should add an `@reference` to `src/styles/global.css`
- **Image service**: this site uses `imageService: 'cloudflare'` in the adapter config. Build-time `imageService: 'compile'` (sharp) was used previously but broke for prerendered sites (build fails with `ENOENT … dist/_astro/*` during image generation). Note that `@astrojs/cloudflare` v14+ defaults to `cloudflare-binding`, which adds an `IMAGES` binding and transforms at runtime, invoking the Worker; this site pins `'cloudflare'`, which keeps the build fully static and relies on Cloudflare edge Image Transformations, with `onerror=redirect` falling back to the original image when Transformations are not enabled. Because `/cdn-cgi/image/` only exists at the edge, these images 404 under `npx astro preview` but render normally under `npm run dev` and in production. If you prefer no optimization and no Cloudflare dependency, set `imageService: 'passthrough'` — but note that on a fully prerendered site `passthrough` emits `/_image` URLs that require a runtime endpoint.

### Measured results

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

#### Known: `.btn-primary` contrast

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

### Static Asset Headers (`public/_headers`)

Custom headers for Cloudflare Workers Static Assets:

- **Fingerprinted assets** (`/_astro/*`): `Cache-Control: public, max-age=31536000, immutable` (1 year)
- **Images & static files**: `Cache-Control: public, max-age=36000` (10 hours)
- **Security headers** (all HTML pages):
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- **Preview protection**: *not needed* — `workersDev: false` in `cloudflare.config.ts` means the Worker has no `*.workers.dev` URL and no Version/Preview URLs, so the site is reachable only on `davidtofan.com` (both are off on the deployed Worker as well). If that is ever turned on, see the note in `public/_headers`: host-scoped rules (`https://<worker>.<account>.workers.dev/*`) cannot be verified under `astro preview`, and an over-matching rule would `noindex` the production domain.

#### Caching model (verified against production)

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

#### Splats vs. placeholders (avoid duplicate headers)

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

### Robots & Indexing

- **Default**: All pages have `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">` for full search engine indexing
- **noIndex option**: Pages passing `noIndex={true}` to `BaseLayout` get `noindex, nofollow` instead, and no `<link rel="canonical">` — a canonical says "index this URL", which contradicts `noindex` (and the 404 page's own URL redirects)
- **Legal pages**: `/ai-licensing-terms/`, `/disclaimer/`, and `/imprint/` are kept out of search results by three agreeing mechanisms — the `noIndex` prop, an `X-Robots-Tag: noindex, nofollow` header in `public/_headers`, and exclusion from the sitemap
- **Preview URLs**: none exist (`workersDev: false`), so no `X-Robots-Tag` rule is needed; see **Static Asset Headers** above

> **Why not `Disallow:` in robots.txt?** Disallowing a path stops crawlers from *fetching* it, which
> means they never read the `noindex` directive — so a linked URL can still end up in the index,
> listed without a description. Keeping these pages crawlable while serving `noindex` is what
> actually removes them from search results.

### Early Hints

Enable in Cloudflare Dashboard: **Speed > Optimization > Content Optimization > Early Hints**. Cloudflare automatically caches and sends 103 Early Hints based on Link headers.

## Legal & AI Licensing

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

### Editing the legal pages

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

### Privacy notice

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
is also written without a choice; see [Turning it on](#turning-it-on).

**Keeping it in sync.** Cookie names and the 30-day lifetime are imported from
`src/i18n/regions.ts`, and the geolocation wording follows the same build-time
`__GEO_PERSONALIZATION__` constant as `/`, so renaming a cookie or flipping the flag updates the
notice on its own. Anything *new* does not: a new cookie, storage key, third-party script, or use
of a request signal (`request.cf`, a header, a browser API) needs a line in
`src/pages/imprint.astro` and a bumped `lastModified`.

* * * *

## Disclaimer

All trademarks, logos and brand names are the property of their respective owners. All company, product and service names used in this website are for identification and/or educational purposes only. Use of these names, trademarks and brands does not imply endorsement. 📚
