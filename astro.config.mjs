// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { satteri } from '@astrojs/markdown-satteri';
import cloudflareConfig, { GEO_PERSONALIZATION } from './cloudflare.config.ts';
import { buildSitemapLastmodMap, listFeaturedImages, noIndexRoutes } from './src/lib/contentMetadata.js';

/**
 * Feature flag: geolocation-based personalization.
 * ---------------------------------------------------------------------------
 * Declared in `cloudflare.config.ts`, which also binds it as the
 * GEO_PERSONALIZATION Workers variable. That variable only reaches the deployed
 * Worker when `/` is on demand: an assets-only deploy has no script, so no
 * bindings are attached to it. It is used
 * HERE, at build time, because the thing it controls —
 * `export const prerender` on `src/pages/index.astro` — is resolved when the
 * site is built, not when a request arrives. A runtime `env.X` lookup inside
 * the Worker could never turn `/` back into a static file.
 *
 * TRUE  -> `/` is rendered on demand. It reads `request.cf`, detects the
 *          visitor's country and language, and offers a language switch.
 *          Costs one Worker invocation per homepage view.
 * other -> `/` is prerendered to a static file. Zero Worker invocations, and
 *          the deploy goes back to being assets-only. The localized routes,
 *          the language picker and the hreflang graph all remain: they are
 *          static files and cost nothing.
 *
 * `process.env.GEO_PERSONALIZATION` overrides the committed value (resolved in
 * cloudflare.config.ts), so a build can be checked both ways:
 *   GEO_PERSONALIZATION=TRUE npm run build
 */

/**
 * With `/` on demand, `runWorkerFirst: ["/"]` is mandatory: without it,
 * navigation requests are served `404.html` before the Worker runs (curl still
 * succeeds, which is what makes the bug so easy to miss). cloudflare.config.ts
 * derives it from the flag; this check keeps a later edit there from breaking
 * that link silently.
 */
function assertRunWorkerFirstMatchesFlag() {
  if (!GEO_PERSONALIZATION) return;
  if (cloudflareConfig.worker?.assets?.runWorkerFirst?.includes('/')) return;

  throw new Error(
    'GEO_PERSONALIZATION is enabled, but worker.assets.runWorkerFirst does not include "/" in cloudflare.config.ts.\n\n' +
      '  With `/` rendered on demand there is no index.html for it, and navigation requests\n' +
      '  (Sec-Fetch-Mode: navigate) are served 404.html before the Worker runs. The homepage\n' +
      '  would 404 on a hard refresh while curl still returned 200.\n\n' +
      '  Fix: restore `...(GEO_PERSONALIZATION ? { runWorkerFirst: ["/"] } : {})` inside worker.assets.\n' +
      '  To go back to the free assets-only deploy instead, set GEO_PERSONALIZATION to "FALSE".',
  );
}

assertRunWorkerFirstMatchesFlag();

console.log(
  `[geo] personalization ${GEO_PERSONALIZATION ? 'ENABLED  — / renders on demand (billed Worker invocations)' : 'DISABLED — / is prerendered (no Worker invocations)'}`,
);

/**
 * Markdown plugins for Sätteri, Astro's built-in Markdown processor.
 * https://satteri.bruits.org/docs/plugins/#hast-plugins
 *
 * Both are plain plugin objects (`defineHastPlugin` from `satteri` only adds
 * types), so they add no dependency. `element.filter` is applied in Rust, so
 * only matching elements cross into JavaScript.
 */

/**
 * External links open in a new tab and carry `rel="nofollow noopener external"`.
 *
 * Replaces the rehype-external-links plugin and matches its rule exactly: a
 * link is external when its href starts with `http:`/`https:` or is
 * protocol-relative (`//host`). Relative, `#`, `mailto:` and `tel:` links are
 * left alone. The existing `rel` is replaced, not merged.
 */
const isExternalHref = (href) => /^https?:/.test(href) || href.startsWith('//');

const markdownExternalLinks = {
  name: 'external-links',
  element: {
    filter: ['a'],
    visit(node, ctx) {
      const href = node.properties?.href;
      if (typeof href !== 'string' || !isExternalHref(href)) return;
      ctx.setProperty(node, 'rel', ['nofollow', 'noopener', 'external']);
      ctx.setProperty(node, 'target', '_blank');
    },
  },
};

/**
 * Wrap every Markdown table in a horizontally scrollable region.
 *
 * Several articles have tables wider than a phone's reading column. Without a
 * wrapper they either get clipped by the page's overflow clip or push the
 * mobile layout viewport wider than the screen. The wrapper scrolls on its
 * own instead, and is a focusable, named region so keyboard users can scroll
 * it (styled by .table-scroll in src/styles/global.css). Tables keep their
 * native table semantics — only the wrapper changes, never the <table>.
 */
const markdownScrollableTables = {
  name: 'scrollable-tables',
  element: {
    filter: ['table'],
    visit(node, ctx) {
      ctx.wrapNode(node, {
        type: 'element',
        tagName: 'div',
        properties: { className: ['table-scroll'], tabIndex: 0, role: 'region', ariaLabel: 'Table' },
        children: [],
      });
    },
  },
};

/**
 * Emit GFM column alignment (`:--`, `:-:`, `--:`) as the `align` attribute,
 * as the previous unified() pipeline did, instead of Sätteri's inline
 * `style="text-align: …"`.
 *
 * This keeps the tables' original look: Tailwind Typography sets
 * `th, td { text-align: start }` inside `.prose`, which overrides an `align`
 * attribute but not an inline style. Without this, columns marked `:-:` in
 * Markdown (Comparing Cloudflare) would switch from left-aligned to centered.
 */
const markdownTableCellAlign = {
  name: 'table-cell-align',
  element: {
    filter: ['th', 'td'],
    visit(node, ctx) {
      const match = /^text-align:\s*(left|center|right)$/.exec(node.properties?.style ?? '');
      if (!match) return;
      ctx.setProperty(node, 'style', undefined);
      ctx.setProperty(node, 'align', match[1]);
    },
  },
};

const siteUrl = 'https://davidtofan.com';
const defaultLocale = 'en';
const locales = ['en', 'es', 'de', 'it', 'zh'];
const sitemapLastmodMap = await buildSitemapLastmodMap(siteUrl, { locales, defaultLocale });

// Read here, in Node, because pages are prerendered in workerd and cannot
// check the filesystem themselves. Entries without a featured.png fall back to
// the site thumbnail for og:image and the JSON-LD image (getContentImagePath).
const featuredImages = await listFeaturedImages();
if (featuredImages.missing.length > 0) {
  console.warn(`[featured-images] no featured.png, using the site thumbnail: ${featuredImages.missing.join(', ')}`);
}

// https://astro.build/config
export default defineConfig({
  site: siteUrl,
  // Trailing slashes: every page is built as <route>/index.html, and Workers
  // Static Assets (html_handling: 'auto-trailing-slash') answers the slash-less
  // form with a 307. Internal links and redirect targets therefore always carry
  // the trailing slash; scripts/update-deps.sh checks the build for any that
  // don't.
  //
  // `trailingSlash` itself is left at its default ('ignore'). Redirects live in
  // public/_redirects, which lists every alias with and without its slash, so
  // they do not depend on it.
  //
  // Language layer. Regional *styling* deliberately does NOT live in the URL —
  // it is an <html data-region> attribute, so Madrid and Mexico City share the
  // /es/ routes but not the palette. See src/i18n/regions.ts.
  //
  // `fallback` is intentionally unset: with fallbackType 'rewrite' it would
  // generate a localized copy of every article and project route in all seven
  // locales. The localized surface is the five landing routes, by design.
  i18n: {
    defaultLocale,
    locales,
    routing: {
      prefixDefaultLocale: false,
    },
  },
  // Prefetch every same-origin link on hover/focus. This is what <ClientRouter />
  // enables by default; `prefetchAll: false` (the previous value) turned it off
  // entirely, because no link carries `data-astro-prefetch`. Astro skips external
  // links and falls back to `tap` under Save-Data or slow connections. Every
  // page is a free static asset, so prefetches cost nothing.
  // https://docs.astro.build/en/guides/prefetch/#using-with-view-transitions
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  // Redirects (content aliases, /sitemap.xml, legacy /post/ URLs) live in
  // public/_redirects, not in Astro's `redirects`: the adapter appends Astro's
  // after that file and mangles dynamic ones. See the comment in that file.
  adapter: cloudflare({
    // Build-time 'compile' (sharp) is broken for this prerendered site, so
    // optimization is offloaded to Cloudflare's edge. This emits
    // /cdn-cgi/image/onerror=redirect,.../_astro/* URLs handled at the edge (no
    // Worker invocation). If Image Transformations are enabled on the zone, images
    // are optimized; if not, onerror=redirect transparently serves the original.
    imageService: 'cloudflare',
  }),
  integrations: [
    /**
     * Flips `/` between prerendered and on-demand.
     *
     * `astro:route:setup` runs immediately after Astro parses the `prerender`
     * export and can override it, which is the only supported way to make this
     * decision dynamic — the export itself must be a literal `true`/`false`,
     * because Astro reads it with a regex over the raw file.
     */
    {
      name: 'geo-personalization-flag',
      hooks: {
        'astro:route:setup': ({ route }) => {
          if (route.component === 'src/pages/index.astro') {
            route.prerender = !GEO_PERSONALIZATION;
          }
        },
      },
    },
    sitemap({
      // Emits xhtml:link hreflang alternates for the localized routes. These
      // values MUST match HTML_LANG in src/i18n/utils.ts, which drives <html lang>
      // and the <link rel="alternate" hreflang> graph in BaseLayout — Google
      // treats sitemap and HTML hreflang as equivalent signals, so the two must
      // not disagree (this previously said en-US while the HTML said en).
      i18n: {
        defaultLocale,
        locales: { en: 'en', es: 'es', de: 'de', it: 'it', zh: 'zh-Hans' },
      },
      // Legal pages are served with `noindex, nofollow` (meta tag + X-Robots-Tag),
      // so listing them here would tell crawlers to index what the page itself
      // forbids. Keep the sitemap and the robots directives in agreement.
      filter: (page) => !noIndexRoutes.has(new URL(page).pathname),
      // Only the xhtml namespace is used (for the hreflang alternates above);
      // the image, news and video namespaces are on by default but empty here.
      namespaces: { news: false, image: false, video: false },
      // Only `lastmod` is emitted. Google and Bing ignore `changefreq` and
      // `priority`, so they are deliberately not set.
      serialize(item) {
        const lastmod = sitemapLastmodMap.get(item.url.toString());
        if (lastmod) {
          item.lastmod = lastmod;
        }
        return item;
      },
    }),
  ],
  markdown: {
    shikiConfig: {
      theme: 'github-dark-default',
      wrap: true,
    },
    // Sätteri, Astro 7's built-in Markdown processor, with three in-repo plugins
    // (above). `satteri()` is only needed to pass them; the processor itself
    // ships with Astro. gfm and smartPunctuation are Astro's defaults, stated
    // explicitly. rawHtml stays off: HTML written inside Markdown (e.g. the
    // travel cards, which set their own rel) is emitted exactly as authored and
    // the plugins never touch it, as on the previous unified() pipeline.
    processor: satteri({
      features: {
        gfm: true,
        smartPunctuation: true,
        rawHtml: false,
      },
      hastPlugins: [markdownExternalLinks, markdownScrollableTables, markdownTableCellAlign],
    }),
  },
  // Optimize for Core Web Vitals
  compressHTML: true,
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    plugins: [tailwindcss()],
    define: {
      // Substituted as a literal, so `export const prerender = !__GEO_PERSONALIZATION__`
      // is statically analyzable and the unused branch is dropped from the bundle.
      __GEO_PERSONALIZATION__: JSON.stringify(GEO_PERSONALIZATION),
      __FEATURED_IMAGES__: JSON.stringify(featuredImages.paths),
    },
  },
});
