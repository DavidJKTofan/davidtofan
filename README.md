# David Tofan - Personal Website

Personal website built with [Astro](https://astro.build) and deployed on [Cloudflare Workers](https://workers.cloudflare.com).

## Documentation

This README is the overview. Details live in topic files:

| Document | Covers |
|:--|:--|
| [DEPLOYMENT.md](DEPLOYMENT.md) | Local development, verifying and deploying with `cf`, `cloudflare.config.ts`, the `GEO_PERSONALIZATION` flag, Workers Static Assets routing and billing, dependency updates, compatibility date |
| [CONTENT.md](CONTENT.md) | Adding articles, projects and certificates; updating content; frontmatter reference |
| [PERFORMANCE.md](PERFORMANCE.md) | SEO (metatags, JSON-LD, sitemap, robots), static asset headers and caching, measured Lighthouse results |
| [I18N.md](I18N.md) | Languages, regional accents, hreflang, adding or removing a language |
| [LEGAL.md](LEGAL.md) | Legal pages, AI licensing (RSL, Content Signals), privacy notice |
| [AGENTS.md](AGENTS.md) | Rules for coding agents working in this repo |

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
| `public/.assetsignore` | Files `cf deploy` never uploads as static assets (`_worker.js`, `_routes.json`, macOS `.DS_Store`) |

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

Verifying a build, deploying and updating dependencies: see [DEPLOYMENT.md](DEPLOYMENT.md).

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
  overridden per region — see [Internationalization & SEO](I18N.md#internationalization--seo)

* * * *

## Disclaimer

All trademarks, logos and brand names are the property of their respective owners. All company, product and service names used in this website are for identification and/or educational purposes only. Use of these names, trademarks and brands does not imply endorsement. 📚
