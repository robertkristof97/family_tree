# Cloudflare setup and existing-site cutover

## Select the existing installation

This application uses Pages **Direct Upload**. Deploy via GitHub Actions/Wrangler
to the same project; you do not need to recreate the project, custom domain or DB.
Do not enable a second automatic Git integration that also deploys every push.
Record the exact Pages project name, account ID and existing production branch.
`npm run deploy` checks that branch against Cloudflare before uploading.

For staging, create a separate Pages project and a separate D1 database. Do not
bind staging to the production DB or reuse production authentication/setup secrets.
Initialize only that **empty staging DB** with `build/schema.sql` and set up its
administrator using the app's `/setup` page.

## GitHub settings

Repository-level variables (Actions → Variables):

| Variable | Initial value |
| --- | --- |
| `PRODUCTION_DEPLOY_ENABLED` | `false` until cutover is ready |
| `STAGING_DEPLOY_ENABLED` | `false` until staging is ready |

GitHub environment `production`:

| Setting | Kind | Value |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Secret | Account-scoped Pages Edit token |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | Existing account ID |
| `CLOUDFLARE_PROJECT_NAME` | Variable | Exact existing production Pages name |
| `CLOUDFLARE_PRODUCTION_BRANCH` | Variable | Actual production branch, usually `main` |

Add yourself as a required reviewer and restrict deployment to release tags
matching `v*` **and the main branch** (rollback uses main). The public repository
supports required-reviewer environments; availability differs for private plans.
Create environment `staging` with the equivalent settings for the staging project.
No Cloudflare credential belongs in a workflow file or repository commit.

Optional `database-production` environment: `CLOUDFLARE_D1_TOKEN` (D1 Edit token),
`CLOUDFLARE_ACCOUNT_ID` secrets; `D1_DATABASE_NAME`, `D1_DATABASE_ID` variables.
Require review. Database commands are never part of regular deployments.

## Cloudflare runtime settings (retain current production values)

- Binding `DB`: the current production D1 database.
- `AUTH_SECRET`: retain the existing value; changing it invalidates credentials.
- `ADMIN_SETUP_KEY`: retain privately; used only for setup/recovery.
- `REFERENCE_MANIFEST`: optional private legacy document/image metadata.

The Pages entry forces password mode and manual backups. No scheduled daily copy
is introduced by this migration.

## Legacy reference photographs

Photographs already uploaded to D1 remain there. Their original protected paths
and captions can be retained using a private metadata file, kept outside GitHub.
An ignored handover file was prepared from the previous source release at
`private/reference-manifest.json`. It contains no account passwords or API tokens.
After setting local Cloudflare environment variables, install it with:

```sh
npm run references:install -- private/reference-manifest.json
```

This writes `REFERENCE_MANIFEST` as a Cloudflare Pages secret. It does not import
family people or image bytes. Re-deploy the target project after changing Pages
secrets. Keep a private copy of that file. New shared family photos and labels
stored in the tree work without this legacy catalogue.

If the handover file is unavailable, obtain it from the previous private source
release. Do not reconstruct private captions from public code. Without it, legacy
reference tiles are omitted; D1 records and newly uploaded family photos remain.

## Cutover order

1. Export a current tree backup from the live admin account.
2. Record current deployment ID, DB binding and authentication configuration.
3. Verify staging login, profiles, edits, photos, invitations and family visibility.
4. Install legacy reference metadata in production if using it.
5. Configure the GitHub production environment and its reviewer rule.
6. Set repository `PRODUCTION_DEPLOY_ENABLED=true`.
7. Publish the version-matching GitHub Release and approve its deployment job.
8. Check `/api/version` and normal login on the real domain. Version and commit
   should match `release.json`. Check accounts and private source visibility.

No existing DB table is replaced, and no new DB migration is required merely to
switch the code pipeline if the prior six migrations have already been applied.
Never run `build/schema.sql` against a populated database.

Official references:
- https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/
- https://developers.cloudflare.com/pages/configuration/branch-build-controls/
- https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments
