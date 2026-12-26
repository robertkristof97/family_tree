# Create STG and prepare a production release

This runbook is for **robertkristof97/family_tree** and the workflows already in
that repository. It prepares an isolated staging installation, then releases the
**same tested source commit** to your existing Cloudflare production project.
It does not create or deploy anything merely by being added to GitHub.

## What you will end up with

| Purpose | GitHub environment | Cloudflare Pages project | Cloudflare settings to configure | D1 database |
| --- | --- | --- | --- | --- |
| STG | `staging` | New `family-tree-stg` | **Production** of the STG project | New `family-tree-stg` |
| PROD | `production` | Your existing Pages project | **Production** of the existing project | Your existing family DB |

**Important:** GitHub's `staging` environment is not Cloudflare's Preview
environment. Each project has its own production deployment. We use a separate
project and DB for STG, rather than a preview connected to the live family DB.

The repository is public. It contains code and synthetic examples, not your
family data. Keep API tokens, passwords, tree exports and private document
metadata out of commits, issues and release attachments.

## 1. Prepare your computer and record the existing PROD configuration

You need Git, Node **24**, npm, your GitHub repository access and Cloudflare
account access. Commands below work in a terminal such as PowerShell or Bash;
replace uppercase placeholders with your actual values, without angle brackets.
Run the commands from the repository root unless told otherwise.

```sh
git clone https://github.com/robertkristof97/family_tree.git
cd family_tree
node --version
npm ci
npm run build
npm test
npm run check
```

`node --version` should start with `v24.`. Clone with Git instead of downloading
the source ZIP: the release checks need Git commit information.

Log into Cloudflare locally:

```sh
npx wrangler login
npx wrangler whoami
npx wrangler pages project list --json
```

Complete the browser login that Wrangler opens on your own computer. If you have
several Cloudflare accounts, choose the account that owns the existing site.
Record these values privately:

| Value | Where to obtain it |
| --- | --- |
| `ACCOUNT_ID` | Cloudflare account overview or Wrangler account output |
| `PROD_PROJECT` | Exact Pages project name from the list; not a custom-domain URL |
| `PROD_BRANCH` | The existing project's `production_branch` field; often `main`, but use the actual value |
| `PROD_D1_NAME` and ID | Existing Pages project → Settings → Bindings → `DB`, then the selected D1 database |
| Current PROD deployment ID | Pages project → Deployments, or the command below |
| Current PROD URL | Existing working family-tree address |

```sh
npx wrangler pages deployment list --project-name PROD_PROJECT --environment production --json
```

This is read-only. You do not need to change the existing production branch.
Our deploy script checks it, so the GitHub variable must match it exactly.

Before the first PROD cutover, download a fresh tree JSON backup from the live
administrator account and keep it outside this repository. Retain the current
`DB` binding, `AUTH_SECRET` and `ADMIN_SETUP_KEY`. Do not regenerate production
secrets. Changing `AUTH_SECRET` can break existing account credentials.

## 2. Create the separate STG project and database

Suggested names are `family-tree-stg` for both resources. You may use another
available Pages name; substitute it consistently below and in GitHub settings.
The real URL is the one returned by Cloudflare; a name collision can add a suffix.

```sh
npx wrangler pages project create family-tree-stg --production-branch main
npx wrangler d1 create family-tree-stg
```

Keep the STG database UUID returned by the second command. It must differ from
PROD's database UUID.

Create a directory named `private` in your local repository, then create
`private/wrangler-stg.json` with this content:

```json
{
  "name": "family-tree-stg-db",
  "compatibility_date": "2026-12-01",
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "family-tree-stg",
      "database_id": "PASTE_THE_NEW_STG_D1_UUID_HERE"
    }
  ]
}
```

The `private/` directory is ignored by Git. This is a D1 CLI configuration only;
it is not a Pages deployment configuration and does not change PROD bindings.

Inspect the target before initializing it:

```sh
npx wrangler d1 info family-tree-stg --config private/wrangler-stg.json
npx wrangler d1 execute DB --remote --config private/wrangler-stg.json --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
```

Confirm the selected database is the **new STG database**. It should have no
application tables such as `people`/`entities`, `login_accounts` or `tree_state`.
Cloudflare may have its own internal bookkeeping table.

Initialize that new empty STG database once:

```sh
npx wrangler d1 execute DB --remote --config private/wrangler-stg.json --file build/schema.sql
```

**Run this baseline on the empty STG database only. Never run it on the existing
PROD DB.** It contains the six historical migrations and creates the application
schema. If an initial attempt partially failed, inspect the database before
trying again; do not keep replaying CREATE/ALTER statements.

## 3. Add STG runtime bindings and secrets in Cloudflare

Open Cloudflare → **Workers & Pages → family-tree-stg → Settings**. Select the
STG project's **Production** environment wherever the dashboard offers a choice.

1. Under **Bindings**, add a **D1 database** binding.
2. Variable/binding name: **`DB`**, exactly, including capital letters.
3. Database: the new **`family-tree-stg`**, not the PROD database.
4. Under **Variables and Secrets**, add the following encrypted secrets:

| Cloudflare secret | STG value |
| --- | --- |
| `AUTH_SECRET` | New random value, at least 32 characters |
| `ADMIN_SETUP_KEY` | A different new random value, at least 32 characters |

Generate one value with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run it twice and save the two different values in your password manager. Neither
value is a GitHub deployment API token or a family member's login password.
Keep both private. The app already forces password authentication and manual
backups; no cron configuration is required for Pages.

Leave `REFERENCE_MANIFEST` unset for the first STG test. The synthetic tree and
newly uploaded shared photos work without the old private reference catalogue.
Bindings and secrets take effect on a new deployment, so finish them before the
first STG deployment.

## 4. Create Cloudflare API tokens for GitHub Actions

In Cloudflare, open your profile/account API Tokens page and create a custom
token with **Account → Cloudflare Pages → Edit**, restricted to the correct
Cloudflare account. Name it `family-tree-stg-deploy`.

Create another token for PROD, named `family-tree-prod-deploy`, with the same
permission and correct account restriction. These are separate credentials for
automation. They do not replace `AUTH_SECRET` or `ADMIN_SETUP_KEY` in Cloudflare.

Save each token once in the appropriate GitHub environment below. Do not paste
it into a GitHub file, chat, release note or terminal command history. A Pages
Edit token does not need D1 Edit merely to deploy application code. D1 creation
and schema initialization above use your local Wrangler login.

## 5. Configure GitHub settings

Open the repository:

https://github.com/robertkristof97/family_tree

### Repository deployment switches

Go to **Settings → Secrets and variables → Actions → Variables** and create these
**repository-level** variables initially:

| Variable | Initial value |
| --- | --- |
| `STAGING_DEPLOY_ENABLED` | `false` |
| `PRODUCTION_DEPLOY_ENABLED` | `false` |

These two switches must be repository variables. The workflow evaluates their
job-level conditions before environment-specific variables are available.

### GitHub environment `staging`

Go to **Settings → Environments → New environment** and create **`staging`**.
Add these environment secrets/variables, not runtime secrets for the app:

| Name | GitHub kind | Value |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Environment secret | STG Pages Edit token |
| `CLOUDFLARE_ACCOUNT_ID` | Environment secret | Correct Cloudflare account ID |
| `CLOUDFLARE_PROJECT_NAME` | Environment variable | `family-tree-stg` or the actual STG Pages name |
| `CLOUDFLARE_PRODUCTION_BRANCH` | Environment variable | `main` for the newly created STG project |

Under deployment branches/tags, allow the **`main` branch**. An approval is
optional for STG; leaving it automatic makes trusted main pushes deploy there.

### GitHub environment `production`

Create a second GitHub environment named **`production`**:

| Name | GitHub kind | Value |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Environment secret | PROD Pages Edit token |
| `CLOUDFLARE_ACCOUNT_ID` | Environment secret | Account owning the existing PROD project |
| `CLOUDFLARE_PROJECT_NAME` | Environment variable | Exact `PROD_PROJECT` recorded in step 1 |
| `CLOUDFLARE_PRODUCTION_BRANCH` | Environment variable | Exact `PROD_BRANCH` recorded in step 1 |

Configure **Required reviewers** and add yourself (`robertkristof97`) or another
maintainer. If you are the only maintainer, **leave “Prevent self-review” off**,
otherwise you cannot approve a release you initiated. With a second reviewer you
can enable it deliberately.

Under deployment branch/tag rules, add both:

- **Tag** rule: `v*` — the published-release workflow runs on a tag.
- **Branch** rule: `main` — the manual rollback workflow runs on main.

The checkout SHA inside a workflow does not change its triggering branch/tag.
Review rules are configured in Settings; the workflow YAML cannot create the
approval requirement for you. Environment-protection availability depends on
the GitHub plan and repository visibility; the current repository is public.

Keep `PRODUCTION_DEPLOY_ENABLED=false` until the release is ready.

## 6. Run the first STG deployment

After the STG project, DB, runtime secrets and GitHub settings are ready:

1. Set repository variable **`STAGING_DEPLOY_ENABLED=true`**.
2. Trigger a **new push to main**. A PR build does not deploy STG. A practical
   first change is to copy `docs/STAGING-CHECKLIST.md` to a test record under
   `docs/`, record that STG infrastructure is configured (no secrets), and merge
   that change through a PR after CI passes.
3. Open **Actions → CI** for that main commit.
4. Expect **Build and tests** to pass, then **Deploy separate staging project**.
5. Open the STG URL reported by Cloudflare. Check `/api/version`.

For the first managed release the version is `1.0.0` if `package.json` still says
that. `/api/version` also returns a `commit` value. It must equal the full Git SHA
shown for the CI run that deployed STG. Record that SHA as `TESTED_STG_SHA`.

If a job is skipped, check the exact lowercase `true` value of the repository
switch and ensure this was a **main push**, not a pull-request run. Simply editing
an Actions variable does not itself trigger a deployment.

If using an existing successful CI run, prefer creating a new trusted main push
for the first deployment rather than rerunning all build jobs: the current
workflow uses fixed artifact names within a run, and re-uploading those names
can conflict. A failed deployment job can be retried without rebuilding its
successful artifact-producing job.

## 7. Set up the STG administrator and load synthetic data

1. Open **`https://YOUR-STG-HOST/setup`**.
2. Enter the STG `ADMIN_SETUP_KEY` saved in step 3.
3. Create a STG login, e.g. `stg.admin`, a display name and a long password.
4. Log in normally at `/login`.
5. Open **Zapis wspólny i kopie** and its JSON-import control (or the admin
   import/export controls), then import **`examples/staging-demo.json`** from the
   repository. Confirm that you are on STG before importing.

This example has four clearly fictional people and two sample sources. It
initializes the empty shared tree; it contains no real family records. Existing
PROD accounts are not copied into STG. Do not create/recover the PROD admin here.

Run the checklist in `docs/STAGING-CHECKLIST.md`. At minimum:

- Login/logout and reload keep the same STG tree.
- Edit a sample person's note; confirm it persists after reload.
- Create viewer/editor test accounts with assigned people and family scope.
- A viewer cannot edit, and private sample source `S002` stays hidden.
- Create an invitation, activate it using a private/incognito browser, and verify
  the expected role/scope. Also test revoke/regenerate using a disposable account.
- Upload a non-personal sample picture, tag people, place labels, save and reload.
- Open chronology review and a person's profile.
- Create and download a manual backup.
- Check the application on your phone, including the bottom navigation, dialogs,
  photo labels and tree gestures. CI's DOM tests do not replace this visual check.
- Confirm your live PROD site did not acquire the STG test note/person/source.

Keep the tested SHA and pass/fail results. The admin may need to assign its test
person after the initial import; use sample person `P001` as the centre.

## 8. Prepare the existing PROD installation

This section reuses the already working Pages project. Do not create a replacement
PROD project unless you deliberately intend a separate migration.

1. Download a fresh live tree JSON backup immediately before cutover.
2. Record the current successful production deployment ID and its version/URL.
3. Verify that Cloudflare **Production** binding `DB` still points to the existing
   family database; retain both existing authentication secrets.
4. Confirm the application database already has the six historical migrations.
   If upgrading from the previous October edition after migration 0006, merely
   adopting this GitHub pipeline needs no additional schema migration. If you do
   not know the DB's state, inspect it first; do not guess by replaying the baseline.
5. Retain an appropriate D1 recovery point/bookmark using Cloudflare's D1 tools
   before a schema change. A tree export does not include every account/runtime
   setting or the separate legacy reference-image table.
6. If retaining the legacy reference gallery, install its metadata as described
   below. New shared family photos already stored in the tree are independent.
7. Complete the GitHub `production` environment, reviewer and branch/tag rules.

### Legacy private reference catalogue

Use the previously supplied private cutover ZIP. Extract its JSON to local
`private/reference-manifest.json`; keep it outside GitHub. It contains the original
protected document captions, paths and hashes. The image bytes already in the
existing D1 `site_reference_assets` table should remain there.

The supported repository helper is:

```sh
npm run references:install -- private/reference-manifest.json
```

It requires local `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_PROJECT_NAME` (the real PROD
name) and `CLOUDFLARE_API_TOKEN` environment variables. Use a password manager or a
secure local terminal prompt for the token, rather than writing it into history.
For example, PowerShell can read it without echoing the token:

```powershell
$env:CLOUDFLARE_ACCOUNT_ID = "YOUR_ACCOUNT_ID"
$env:CLOUDFLARE_PROJECT_NAME = "YOUR_PROD_PROJECT"
$secret = Read-Host "Cloudflare Pages API token" -AsSecureString
$env:CLOUDFLARE_API_TOKEN = [System.Net.NetworkCredential]::new("", $secret).Password
npm run references:install -- private/reference-manifest.json
Remove-Item Env:CLOUDFLARE_API_TOKEN
Remove-Variable secret
```

Bash alternative:

```bash
export CLOUDFLARE_ACCOUNT_ID="YOUR_ACCOUNT_ID"
export CLOUDFLARE_PROJECT_NAME="YOUR_PROD_PROJECT"
read -r -s -p "Cloudflare Pages API token: " CLOUDFLARE_API_TOKEN
printf '\n'
export CLOUDFLARE_API_TOKEN
npm run references:install -- private/reference-manifest.json
unset CLOUDFLARE_API_TOKEN
```

Check that the helper reports success for the correct PROD project. A subsequent
deployment is needed for changed Pages secrets to take effect. Install it before
the first release deployment. An ordinary code rollback does not automatically
undo changed runtime bindings/secrets; retain the configuration you recorded.

Without this optional catalogue, old reference-gallery tiles are omitted. People,
family edits and new shared photos still come from the existing tree DB.

## 9. Tag and publish the PROD release

At the time this guide was prepared, `package.json` is `1.0.0`, and `v1.0.0` has
not been created. Re-check the version/tag before using these example commands.
Do not overwrite or move an existing published tag.

1. Ensure every STG check passed for `TESTED_STG_SHA`.
2. Verify `package.json` at that exact commit contains the version you will tag.
3. Set repository **`PRODUCTION_DEPLOY_ENABLED=true`** only after PROD settings,
   backup and reviewer rules are ready. Keep STG enabled for future main builds.
4. Fetch and tag the exact tested source commit:

```sh
git fetch origin main --tags
git show TESTED_STG_SHA:package.json
git merge-base --is-ancestor TESTED_STG_SHA origin/main
git tag --list v1.0.0
git tag -a v1.0.0 TESTED_STG_SHA -m "Family Tree 1.0.0 — GitHub-managed release"
git push origin v1.0.0
```

Replace `TESTED_STG_SHA` with the actual 40-character SHA, on each line. If
`git tag --list` prints `v1.0.0`, stop: use that existing release or prepare a new
version in a reviewed commit. If ancestry check fails, the commit is not on main.

5. Open the repository **Releases → Draft a new release**.
6. Choose the **existing `v1.0.0` tag** that you just pushed.
7. Title: `Family Tree 1.0.0`. Paste/edit `docs/RELEASE-NOTES-1.0.0.md`; fill in
   the tested SHA and test results. Never attach backups or the private cutover ZIP.
8. Leave **pre-release unchecked** for PROD. Saving a draft does not deploy.
9. Select **Publish release** when ready. A tag push alone does not run our
   production workflow; the stable published GitHub Release is its trigger.

The **Release** workflow checks the version/tag/main ancestry, builds and tests,
then attaches `family-tree-pages.tar.gz`, `release.json` and `checksums.json`.
The production job downloads that same artifact and waits for environment review
if you configured Required reviewers. This is a controlled code release, not a
family-data import.

Open **Actions → Release → Review deployments**, select `production`, and approve
after confirming the tag and commit. If you initiated the run and cannot approve,
check whether “Prevent self-review” is enabled or ask the configured second reviewer.

This workflow rebuilds the exact tested **source commit** for release. It does
not directly promote a previous staging artifact. Inside the release run, the
production artifact is the same one built and tested by that release run.

## 10. Verify PROD after deployment

1. Wait for **Deploy approved release** to succeed.
2. Open the existing real PROD URL, then `/api/version`.
3. Confirm `buildId` is the release version and `commit` equals `TESTED_STG_SHA`.
4. Download the release's `release.json` and compare the same values.
5. Log in with your **existing** production account. Your family tree should still
   be present; no demo people should have been imported.
6. Check a known person, family links, a photograph and a source.
7. Check viewer/editor visibility using an existing test-safe account. Check the
   old reference gallery if you installed its catalogue.
8. Confirm the custom domain and the Cloudflare `pages.dev` host behave as expected.
9. Verify a backup export and mobile navigation, then record the new deployment ID.

The deploy script also checks Cloudflare's canonical deployment commit and
`https://PROJECT.pages.dev/api/version`. If an outer Cloudflare Access policy
blocks that endpoint, the health check may fail after an upload succeeded. Check
Cloudflare Deployments and the live version before retrying or rolling back;
do not assume a failed health check means no deployment occurred. Do not weaken
an existing Access policy merely to silence a check.

## 11. Roll back code if necessary

From the repository **Actions → Roll back production code → Run workflow**:

1. Select the `main` branch.
2. Enter the previously recorded **successful production deployment ID**.
3. Enter the exact PROD Pages project name in `confirm_project`.
4. Approve the `production` environment job if prompted.
5. Check the workflow result and the restored `/api/version`.

Cloudflare dashboard alternative: Pages project → Deployments → choose the old
successful production deployment → **Rollback to this deployment**. Preview
builds and deployments that Cloudflare has deleted are not rollback targets.

A code rollback does not restore D1 data, schema, accounts or changed runtime
secrets. Database recovery can undo newer family edits and must be planned as a
separate operation. Use D1 recovery only when it is actually needed.

If an older deployment uses `/api/version` without a commit field, confirm its
reported old version plus its deployment ID in Cloudflare. That is expected for
the pre-GitHub edition.

## 12. Future releases and database changes

For the next feature/fix release:

1. Create a branch, update code and tests.
2. Bump the package version and lock file, e.g. `npm version patch --no-git-tag-version`.
3. Update `CHANGELOG.md`, open a PR, wait for **Build and tests**, then merge.
4. Let the main push deploy STG; test and record that commit.
5. Tag that tested commit with the exact package version, publish a stable release,
   approve PROD, verify and retain the prior deployment ID.

New schema changes go in `db/migrations`, starting at `0007_description.sql`.
The historical files in `db/legacy` are deliberately not replayed. The separate
**Database migrations (separate operation)** workflow is optional for future
changes; configure environment `database-production` only when needed:

| Setting | Kind | Value |
| --- | --- | --- |
| `CLOUDFLARE_D1_TOKEN` | Environment secret | D1 Edit token for the selected account |
| `CLOUDFLARE_ACCOUNT_ID` | Environment secret | Correct account ID |
| `D1_DATABASE_NAME` | Environment variable | Existing production DB name |
| `D1_DATABASE_ID` | Environment variable | Existing production DB UUID |

Require review, allow main, run `list` first, then `apply` only after a backup and
review, confirming the exact database name. Use additive/backward-compatible
migrations so the previous code can still run during a rollback. Code deployment
and code rollback never run database migrations automatically.

## Troubleshooting

| Symptom | Check/action |
| --- | --- |
| STG job skipped | Repository switch is exactly `true`; workflow was triggered by a main push. |
| PROD job skipped | Switch was enabled before publishing; release was stable, not draft/pre-release. Editing release notes does not itself create a new publish event. |
| 401/403 from Cloudflare API | Correct account and Pages Edit token; token not expired; proper environment secret name. |
| Production-branch mismatch | Read actual `production_branch` via `pages project list --json`; correct the GitHub variable rather than guessing/changing PROD. |
| Login says server is not configured | In the correct Pages project's Production settings, verify `DB` and encrypted secrets, then redeploy. |
| Missing D1 tables on STG | Inspect the STG target and initialize its empty DB once with the generated baseline. |
| Existing PROD password stops working | Check that `AUTH_SECRET`/DB binding were retained. Do not reset the tree. |
| App opens but shows no people on new STG | Set up its administrator and import the synthetic demo into its empty shared tree. |
| Required-review job waiting | Approve the named environment; sole maintainer must be able to self-review. |
| Release tag/version mismatch | Tag the version in package.json at the tested commit; never move a published tag. |
| Legacy reference gallery absent | Install `REFERENCE_MANIFEST` privately; retain existing D1 reference image bytes. |
| Upload succeeded but workflow health check failed | Inspect the canonical Cloudflare deployment and `/api/version`; an outer Access policy or readiness delay can block verification. |
| Artifact upload says name already exists on rerun | Avoid re-uploading an existing run artifact; retry only failed deploy jobs, or start a fresh reviewed CI run where appropriate. |

## Official references

- Cloudflare Pages Direct Upload: https://developers.cloudflare.com/pages/get-started/direct-upload/
- Pages GitHub Actions deployment: https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/
- Pages bindings/secrets: https://developers.cloudflare.com/pages/functions/bindings/
- Pages production branches: https://developers.cloudflare.com/pages/configuration/branch-build-controls/
- D1 CLI: https://developers.cloudflare.com/d1/cli-commands/
- GitHub environments/reviewers: https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments
- Pages rollback: https://developers.cloudflare.com/pages/configuration/rollbacks/
- D1 recovery: https://developers.cloudflare.com/d1/reference/time-travel/
