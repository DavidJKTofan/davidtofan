# Deployment

How this site is developed, checked, configured and deployed to Cloudflare Workers with the
[Cloudflare CLI (`cf`)](https://developers.cloudflare.com/cf/). Overview: [README.md](README.md).

## Development Workflow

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

## Verifying a Build Before Deploying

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

## Cloudflare Workers Static Assets

This site uses [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) for optimal cost and performance.

### Routing & Billing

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

### Configuration (`cloudflare.config.ts`)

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
of it — see [Static Asset Headers](PERFORMANCE.md#static-asset-headers-public_headers).

### Feature flag: `GEO_PERSONALIZATION`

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

#### Turning it on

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
  on (see [Privacy notice](LEGAL.md#privacy-notice)), so `/imprint/` drops its "no cookie banner" claim in
  this mode. Either remove that write from `src/pages/index.astro` — the time-zone fallback
  already covers the prerendered pages — or put it behind consent.

`/imprint/` itself needs no edit: it reads the same flag and rewrites its privacy section to match.

#### Turning it off again

Set the flag back to `"FALSE"` and deploy. `runWorkerFirst` drops out with it. Nothing else
changes — no content, URL or translation is affected.

#### Why the build guards this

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

#### Checking without committing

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

#### Cost, precisely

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

## Updating Dependencies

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
   `_headers` rules described under [Splats vs. placeholders](PERFORMANCE.md#splats-vs-placeholders-avoid-duplicate-headers)

**What it will never do:** deploy (only ever `--dry-run`), touch the Cloudflare API, run any
`git` write command, edit `cloudflare.config.ts` / `astro.config.mjs` / `public/_headers` /
`src/`, delete `.cloudflare/state/` (local KV state), or kill a dev or preview server it did not
start (its own preview runs with `--ignore-lock`, independent of yours).

On failure it restores `package.json` + `package-lock.json` from its snapshot, reinstalls with
`npm ci`, and exits non-zero. Logs and snapshots land in `.deps-update/` (gitignored).

It deliberately **reports** a suggested `compatibility_date` rather than editing it, because
that changes runtime behavior — see [Compatibility date](#compatibility-date) below.

### Compatibility date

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

### Manual upgrades

The commands below are what the script automates; use them for one-off bumps.

#### Cloudflare CLI (`cf`)

`cf` is installed locally as a dev dependency, so updates are per-project. A global `cf` also
works here: it runs the project's copy.

```bash
npx cf --version              # Check the current version
npm i -D cf@latest            # Update to the latest version
```

`@astrojs/cloudflare` v15 builds through `@cloudflare/vite-plugin` 2.x, which reads only
`cloudflare.config.ts`, and requires `astro ^7.5.0`, so upgrade the adapter and Astro together.
`cf` needs Node `^22.23.0 || ^24.22.0 || ^26.12.0`.

#### Astro

Use the official upgrade CLI, which upgrades `astro` together with the official integrations (`@astrojs/cloudflare`, `@astrojs/sitemap`) to compatible versions:

```bash
npx @astrojs/upgrade          # Recommended: upgrade Astro + official integrations
```

To update just the core `astro` package manually:

```bash
npm install astro@latest
```

After updating, run `npm run build` to regenerate types and confirm the build still passes.

#### Approving install scripts (npm 11+)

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

## Astro 7 / Cloudflare Notes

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
- **Markdown**: rendered by [Sätteri](https://satteri.bruits.org/), Astro 7's built-in, Rust-based processor. `@astrojs/markdown-satteri` is listed only to pass plugins through `satteri()`; it and `satteri` already ship with `astro`, so they add no packages. Three plugin objects in `astro.config.mjs` (no dependency) reproduce the old `unified()` output: `markdownExternalLinks` gives `http(s)://` and `//` links `target="_blank"` and `rel="nofollow noopener external"` (replacing `rehype-external-links`), `markdownScrollableTables` wraps tables in `.table-scroll`, and `markdownTableCellAlign` emits GFM column alignment as the `align` attribute, as before. Moving off `unified()` dropped `@astrojs/markdown-remark`, `rehype-external-links` and 123 packages in all (December 2026). `rawHtml` stays off, so HTML written inside Markdown (the travel cards, the Radar iframe, inline SVG) is emitted exactly as authored and the plugins never touch it. Without that last plugin Sätteri writes alignment as `style="text-align: …"`, which Typography's `th, td { text-align: start }` cannot override, so the `:-:` columns on Comparing Cloudflare would turn centered. One known difference remains: Sätteri's smart punctuation turns `--` into an en dash (`–`) and `---` into an em dash, where the old pipeline turned `--` into an em dash; the only prose `--` on the site is the `-->` on A World of Opportunities
- The adapter's `platformProxy` option no longer exists in v14 (the Cloudflare Vite plugin provides the real `workerd` runtime in dev) and has been removed from `astro.config.mjs`
- `npm run dev` runs against Cloudflare's local `workerd` runtime, so development behavior is closer to production than in older Astro versions
- Tailwind is wired through the `@tailwindcss/vite` plugin in `astro.config.mjs`; this project no longer uses the deprecated `@astrojs/tailwind` integration
- Tailwind's CSS entrypoint is `src/styles/global.css`, which uses `@import "tailwindcss"` and explicitly loads `tailwind.config.mjs` with `@config`
- The old `postcss.config.cjs` file was removed as part of the Tailwind v4 migration
- Astro-scoped `<style>` blocks that use Tailwind utilities via `@apply` should add an `@reference` to `src/styles/global.css`
- **Image service**: this site uses `imageService: 'cloudflare'` in the adapter config. Build-time `imageService: 'compile'` (sharp) was used previously but broke for prerendered sites (build fails with `ENOENT … dist/_astro/*` during image generation). Note that `@astrojs/cloudflare` v14+ defaults to `cloudflare-binding`, which adds an `IMAGES` binding and transforms at runtime, invoking the Worker; this site pins `'cloudflare'`, which keeps the build fully static and relies on Cloudflare edge Image Transformations, with `onerror=redirect` falling back to the original image when Transformations are not enabled. Because `/cdn-cgi/image/` only exists at the edge, these images 404 under `npx astro preview` but render normally under `npm run dev` and in production. If you prefer no optimization and no Cloudflare dependency, set `imageService: 'passthrough'` — but note that on a fully prerendered site `passthrough` emits `/_image` URLs that require a runtime endpoint.
