# Family Tree — Kronika rodziny

A Polish family-tree application, maintained in GitHub and deployed to Cloudflare
Pages with a password-protected Worker and D1. The repository contains application
code and synthetic tests. Family records, images, research reports and secrets
are excluded from public source.

**Start here:** [Complete STG setup and PROD release runbook](docs/STG-PROD-RUNBOOK.md).
It includes exact settings, first deployment, synthetic test data, release approval
and rollback.

## Daily development

```sh
npm ci
npm run build
npm test
npm run check
```

Node 24 and Python are not both required: the new build uses Node only. The Node
version is selected by `.node-version`; dependency versions are locked by
`package-lock.json`. `npm run dev` starts the protected Pages edition locally.
Initialize its **new local** D1 database using `build/schema.sql` before setup.

| Directory | Purpose |
| --- | --- |
| `app/` | UI, domain modules, styles and empty bootstrap |
| `server/` | Authentication, account policies, tree storage and APIs |
| `db/legacy/` | Six historical migrations; retained for new installations only |
| `db/migrations/` | New forward migrations, starting at 0007 |
| `tests/` | Synthetic-data backend, DOM and release-control checks |
| `scripts/` | Reproducible build, deploy, validation and rollback |
| `.github/workflows/` | CI, staging, releases, rollback and separate DB operations |
| `build/` | Generated protected Pages upload and checksummed release; ignored |
| `private/` | Installation metadata and handover files; ignored |

## Release control

1. Make a branch and open a pull request. CI builds/tests without Cloudflare secrets.
2. Merge to `main`. If configured, deploy to a **separate staging project and DB**.
3. Bump `package.json`/lock version (`npm version minor --no-git-tag-version`),
   update `CHANGELOG.md`, review and merge.
4. Tag that commit, e.g. `v1.0.0`, and publish a normal GitHub Release.
5. The release workflow checks tag/version/main ancestry, rebuilds and tests, then
   attaches a checksummed release package. Production uses that exact build artifact.
6. Production deployment is disabled until repository variable
   `PRODUCTION_DEPLOY_ENABLED=true` is set and Cloudflare settings are supplied.
   Configure the `production` GitHub environment to require your review.

A push to `main` does **not** release production. Pre-releases do not deploy to
production. There is no `pull_request_target` workflow or secret-bearing fork
build. Shared production deployment concurrency also covers rollback/migrations.

[Cloudflare setup and cutover](docs/CLOUDFLARE.md) ·
[Release and rollback guide](docs/RELEASING.md) ·
[Architecture and private data](docs/ARCHITECTURE.md)

## Existing installations

Keep the same Cloudflare Pages project, DB binding, `AUTH_SECRET` and accounts.
No family-data import is run by the deployment workflow. The app reads the
existing D1 tree. Take a current export before cutover. Install the optional
private reference catalogue separately if retaining legacy reference images.

The `1.0.0` version begins the GitHub-managed release series. It carries forward
the October app features (chronology, labels, invitations, relationship vocabulary)
with a different build/deployment layout. The prior ChatGPT Site remains separate.

## Rollback

Use Actions → **Roll back production code**, or Cloudflare's Deployments page.
Choose a successful production deployment and confirm the project. This changes
code only; it does not restore tree edits, account data or database schema.
Database recovery is a separate, deliberate operation.

## Third-party components

Bundled PDF/font notices are retained in `app/pdf-licenses.txt` and vendor headers.
No license is granted here for private family photographs or historical documents;
they are not included. Do not copy personal records or backups into this repository.
