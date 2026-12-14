# AGENTS.md

Personal website: Astro 7 + TypeScript + Tailwind CSS 4, deployed to Cloudflare Workers (Static Assets) with the Cloudflare CLI (`cf`) from `cloudflare.config.ts`. [README.md](README.md) and its topic files are the source of truth for architecture, flags and conventions; read the one that covers what you are changing:

- [DEPLOYMENT.md](DEPLOYMENT.md): `cf`, `cloudflare.config.ts`, `GEO_PERSONALIZATION`, routing and billing, dependencies, compatibility date
- [CONTENT.md](CONTENT.md): articles, projects, certificates, frontmatter
- [PERFORMANCE.md](PERFORMANCE.md): SEO, `public/_headers`, caching, robots
- [I18N.md](I18N.md): languages, regional accents, hreflang
- [LEGAL.md](LEGAL.md): legal pages, AI licensing, privacy notice

Keep README.md an overview: put new detail in the topic file that owns it.

## Cloudflare accuracy

- Verify any Cloudflare claim (Workers, Static Assets, `_headers`/`_redirects`, AI Search, Image Transformations, Web Analytics, billing, compatibility flags) against the **`cloudflare-docs` MCP server** before writing it into code, config or content. Don't rely on memory.
- Use `cf`, never Wrangler: this project has no Wrangler config, and `@astrojs/cloudflare` v15 does not read one. Find commands with `cf cli search "<task>"`, then `<command> --help`; find docs with `cf docs search "<question>"`. Keep both queries generic: no names, domains or IDs.
- Follow [Workers Best Practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/index.md). The ones that matter here:
  - Use the generated `Env` types (`.cloudflare/types/index.d.ts`, written by `npm run build` or `npm run generate-types`) rather than hand-writing them.
  - Never commit secrets; use `cf workers secrets update <NAME> --worker davidtofan-astro`, or `cf deploy --secrets-file`.
  - No module-level mutable state in Worker code; pass state through arguments.
  - No floating promises: `await`, return, or `ctx.waitUntil()`.
  - Use bindings, not REST calls; stream large bodies; log structured JSON.
  - Use `crypto.randomUUID()` / `getRandomValues()`, never `Math.random()`, for anything security-relevant.
- Bump `compatibilityDate` deliberately, not automatically (see DEPLOYMENT.md "Compatibility date"). Keep `global_fetch_strictly_public`.

## Project rules

- **Assets-only by default.** `GEO_PERSONALIZATION` ships `"FALSE"`; every route is prerendered and free. Don't add Worker code, on-demand routes or `runWorkerFirst` without being asked. The flag lives in `cloudflare.config.ts`, which derives `runWorkerFirst: ["/"]` from it; keep that link intact.
- **Trailing slashes.** Internal links and redirect targets end in `/`.
- **`public/_headers`**: every matching rule applies and duplicate headers are comma-joined. Use `/:file.ext` for root-level files, not `/*.ext`. Check overlaps with `curl -sI` against `npx astro preview` after a build. Headers set in `_headers` must be mirrored in `src/pages/index.astro`.
- **Content**: never change `date` on published content; set `modified` as a bare `YYYY-MM-DD` (no inline comment) only for substantive edits. Article `tags` come from `ARTICLE_TOPICS` in `src/content.config.ts`; reuse existing topics rather than extending the list (see CONTENT.md "Article"). Code fences use a supported Shiki language (`text` for ASCII diagrams).
- **Legal/privacy**: editing a legal page means bumping its `lastModified` in `src/lib/contentMetadata.js`. A new cookie, storage key, third-party script or request signal needs a line in `src/pages/imprint.astro`.
- **i18n**: five locales (en, es, de, it, zh). UI strings live in `src/i18n/ui.ts`; adding/removing a language touches the files listed in I18N.md. Article and project bodies stay English.
- **Dependencies**: use `npm run deps:check` / `deps:update`; don't hand-edit `package-lock.json`. Don't edit `.cloudflare/` (Build Output, generated types, local state).

## Verify before finishing

```bash
npm run build && npx cf deploy --prebuilt --dry-run
```

Never run `npm run deploy`, `cf deploy` without `--dry-run`, or any other git/Cloudflare write action unless explicitly asked. If a change touches `src/pages/index.astro`, `astro.config.mjs` or `cloudflare.config.ts`, also dry-run with `GEO_PERSONALIZATION=TRUE`.
