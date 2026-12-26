# Releases, database changes and rollback

## Publish code

The package version is the single source of truth. Build generates the served
`release.mjs` and `/api/version` from it and the checked-out Git commit. Dependencies
and action commits are pinned. The release workflow fetches history and refuses
a release tag that is not `v<package version>` or is outside main ancestry.

The build is tested before it becomes an artifact. Production downloads that
same artifact from the same workflow run and verifies checksums/commit again;
it does not independently rebuild it. GitHub Release assets contain the code
package, release metadata and checksums for future review/recovery.

For v1.0.0 after the setup PR has merged:

```sh
git switch main
git pull --ff-only
git tag -a v1.0.0 -m 'GitHub-managed Family Tree foundation'
git push origin v1.0.0
```

Publish a GitHub Release for that tag with reviewed notes. Publishing a release
is the release decision; production additionally waits for environment review
when that environment has required reviewers configured. Both the reviewer rule
and secrets must be set in GitHub Settings; YAML alone cannot enable that rule.
Protect main and release tags with rulesets. Require the **Build and tests** check
and a PR review. Do not move an already published release tag.

A disabled/missing deployment variable produces a release package without changing
the live site. Missing Cloudflare credentials or branch mismatch fails before upload.

## Roll back code

From Actions → **Roll back production code**, run on main. Enter a Cloudflare
production deployment ID and the exact project name. The script rejects preview
and failed deployments, invokes Cloudflare rollback, and verifies the canonical
production deployment. It never writes to D1.

You can also use Cloudflare's Deployments UI. Only retained successful production
deployments are eligible; Cloudflare may expire old deployments. Preview
builds are not rollback targets. Keep release packages beyond Actions retention.

## Database migrations

`db/legacy` contains historical files that many databases executed manually.
They are excluded from the new Wrangler migration directory to prevent replay.
The current baseline is six migrations. New migrations start at 0007 in
`db/migrations`, are reviewed, and run in a separate manual workflow.

1. Make compatible/additive changes first, keeping the previous code functional.
2. Take a tree export and record a D1 recovery bookmark in the Cloudflare dashboard.
3. Run **Database migrations → list**, review pending files and target DB.
4. Run **apply**, confirming the exact database name in the approved environment.
5. Deploy the compatible code release. Remove obsolete schema only in a later,
   explicitly reviewed migration after rollback compatibility is no longer needed.

Database recovery is separate from application rollback. Restoring D1 can undo
later family edits and account changes, so do not restore it just to revert code.
There is no automatic production import, schema replay or database reset.

Official references:
- https://developers.cloudflare.com/pages/configuration/rollbacks/
- https://developers.cloudflare.com/d1/reference/migrations/
- https://developers.cloudflare.com/d1/reference/time-travel/
