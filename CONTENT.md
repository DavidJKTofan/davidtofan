# Content

How to add and update articles, projects and certificates. Overview: [README.md](README.md).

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
[Editing the legal pages](LEGAL.md#editing-the-legal-pages).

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
