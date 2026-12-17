# Persisted expanded sitemap (R2)

Production `sitemap-0.xml` is expanded with hreflang alternates and optionally stored in the translation R2 bucket. Objects are scoped so previews, environments, and Worker versions cannot overwrite each other.

## R2 object key

Pattern:

`sitemap/<translation-cache-version>/env/<environmentId>/build/<workerVersionId>/sitemap-0-expanded.xml`

- **environmentId**
  - `prod` — `capgo.app` (also set via `SITEMAP_SCOPE_ENV` on production deploy builds).
  - `dev` — `development.capgo.app`.
  - `preview/pr-<n>` — PR Worker previews (`SITEMAP_SCOPE_ENV` at preview build time; hostname `pr-<n>-…workers.dev` is a fallback).
- **workerVersionId** — Cloudflare Worker version UUID from the `WORKER_VERSION_METADATA` binding (`id` field). Each uploaded version reads and writes only its own object. Rolling traffic back to an earlier deployment restores that version's XML automatically.

Object metadata includes `workerBuildId` (same UUID). Reads ignore objects whose metadata does not match the running version.

Edge cache entries use the same environment and version segments under `https://capgo.app/__capgo-sitemap/v1/…`.

## Deploy and seed (production)

1. **Deploy Web** uploads a Worker version and records `version_id` from Wrangler output.
2. **Seed persisted sitemap** writes to `env/prod/build/<that version_id>/…` using `SITEMAP_SCOPE_ENV=prod` and `SITEMAP_BUILD_ID`.

If seed fails, the Worker still serves the static English sitemap from assets and may expand in `waitUntil`.

## Gradual / split deployments

During a percentage split, each active version has a distinct `WORKER_VERSION_METADATA.id`, so each serves and persists its own R2 object. Pointing 100% traffic at `main` switches which version id (and XML) handles requests; no shared unversioned key.

## Manual persist script

```bash
SITEMAP_SCOPE_ENV=prod SITEMAP_BUILD_ID=<uuid> bun run scripts/persistExpandedSitemap.tsx
```

Dry-run (no R2 write, no build id required):

```bash
bun run scripts/persistExpandedSitemap.tsx --dry-run
```

## PR previews

Preview builds set `SITEMAP_SCOPE_ENV=preview/pr-<number>`. They use the development translation bucket but a preview-only key prefix, so preview sitemap writes do not affect `prod` or `dev` objects. Deleting the preview stops new writes; scoped objects remain in R2 until lifecycle cleanup if configured.