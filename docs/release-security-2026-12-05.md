# Reviewed source release — 2026-12-05

## Fixes

- Public collection is routed through one persistent Durable Object with atomic daily/minute limits, global/per-network concurrency leases, failure attempt limits, successful public-evidence caching (10 minutes, bounded storage), and same-video request coalescing. Raw IP addresses and provider credentials are not stored. Missing storage or binding fails closed. This covers social collection, transcript collection, platform imports, discovery and market research routes in the Cloudflare entry point. Local loopback development continues to use its existing local middleware.
- Default limits: 20 requests/network/day, 200/site/day, 4/network/minute, 40/site/minute, 1 active/network, 4 active/site. Daily reset is UTC midnight (08:00 Malaysia). Failed requests and cached reads count toward attempts. The site-wide limit limits use even if IP addresses change. This does not replace hosting-level abuse protection or cap account billing.
- Both Worker configuration files include the binding and SQLite class migration. Deployment script now creates its log directory, preserves environment variables, and stops on deployment failures.
- PDF renderer preserves both supplied comment excerpts and source links, marks A/B links, and paginates evidence blocks independently. English and Chinese synthetic comparison PDFs each have 2 pages with both sides' quotes and comment links.
- Saved analysis fingerprints now include complete transcript text, timing and provenance plus study context and audience evidence. Metadata, source URLs, quote shapes and finding boundaries are checked before saved results are reused. Earlier fingerprints are invalidated; re-run old analyses.
- Lockfile updates ws 8.22.0 to 8.23.1 (development-only jsdom dependency), addressing GHSA-37g9-w4hg-h9qr. No application runtime dependency was added.

## Verification

- `npm ci --ignore-scripts` used for locked installation.
- `npm run check`: 48 test files, 541 tests passed; TypeScript, web build and Chrome extension build passed.
- New regressions were observed failing before the corresponding fixes and passing afterward.
- Durable quota tests cover restart persistence, minute/day/site limits, failed requests, concurrency, request coalescing, cache use and fail-closed behaviour.
- The real local Cloudflare runtime (`wrangler dev`) bound the SQLite Durable Object successfully. Five requests to a deliberately unsupported platform, without external traffic, returned 400, 400, 400, 400, then 429.
- Both PDF fixtures were parsed for actual text and URI annotations; A and B evidence and links are present. The Chinese evidence page was rasterised and visually checked.
- `npm audit`: 0 known vulnerabilities across production and development dependencies.
- Existing warnings about bundle size and import extensions remain; they do not fail the builds.

## Scope and limitations

This is a reviewed source-code release, not a production deployment. No hosting plan was upgraded, no production secret changed, and no live website overwritten. Real AI credentials and real YouTube API calls were not used for these regressions; generated fixtures are synthetic. No review proves the absence of every bug. The earlier Darkroom free-beta module is not part of the original archive and is not represented as restored here.

The project existed before the hackathon. Preserve that disclosure and genuine commit dates; do not claim earlier work was created during the build week.
