# Architecture

`app/` is the established browser application and pure genealogy modules. It
retains stable person/source IDs and the existing JSON model, rather than a
framework rewrite. `server/` retains the tested password/account policy and D1
APIs. `scripts/build.mjs` compiles the ordered CSS, embeds protected text assets
and bundles one Pages `_worker.js`. The static fallback contains no family data.

Every HTTP path is included in `_routes.json`; the worker authenticates assets
and API requests. Setup/login/version have narrowly defined public routes.
The empty browser bootstrap never replaces a live D1 tree. The existing app
still owns explicit JSON import/export and account-scoped drafts.

## Data boundary

The public repository deliberately omits the prior private Git history, family
seed records, research pages, images and compiled archives. Tests create fake
people and sources. The runtime can obtain optional document captions and image
hash/path metadata from `REFERENCE_MANIFEST` in Cloudflare; they are not public
source or release assets. Reference image bytes remain in D1 and retain source
visibility checks. Hidden sources cannot be recovered through a static asset URL.

Operational Cloudflare settings stay in the dashboard for the existing Pages
project. There is no root Wrangler deployment config that could unexpectedly
overwrite DB bindings or runtime secrets during cutover. The example project
mapping is documentation, not an active configuration file.

## Build and verification

`npm ci` uses a committed lock file. Node 24 supplies the SQLite API used by the
D1 test adapter. Build emits version/commit metadata and per-file checksums.
Tests exercise the real compiled worker, invitations, source/asset privacy,
backups, relationship naming, chronology and actual app DOM photo labels.
Pipeline tests verify invalid release versions, corrupted artifacts and invalid
rollback targets. These are functional/DOM checks, not physical phone visual QA.

## Repository and production controls

PR code gets no Cloudflare credentials. Staging runs only on trusted main pushes,
uses a different Pages project/database, and is off until configured. Production
runs only for stable published GitHub releases, is off until configured, and uses
an environment with required reviewers. Rollback and migrations are manual and
use the same production concurrency group. Actions are pinned to immutable
commits and Dependabot proposes updates for review.
