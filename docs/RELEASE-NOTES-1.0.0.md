# Family Tree 1.0.0 — GitHub-managed release foundation

Copy this into the first GitHub Release after STG testing. Replace the placeholders
and remove this instruction paragraph before publishing. Do not attach backups,
private reference metadata or credentials to a public GitHub release.

## Included

- Existing Polish family-tree application and account/source visibility policies.
- Chronology checks, shared photographs, face-position labels and invitations.
- Extended relationship vocabulary and per-person explanations.
- Reproducible Node build and automated synthetic-data tests.
- Isolated staging, controlled production releases and code rollback.
- Public source without private family seed records or photographs.

## Validation

- Tested source commit: REPLACE_WITH_TESTED_STG_SHA
- STG deployment: REPLACE_WITH_STG_DEPLOYMENT_ID
- Build and tests: REPLACE_WITH_SUCCESSFUL_ACTIONS_RUN_LINK
- Manual STG checklist: REPLACE_WITH_TEST_RECORD_LINK
- Production rollback target: RECORDED_PRIVATELY_BEFORE_DEPLOYMENT

## Database and cutover

No additional schema migration is required merely to adopt this release if the
existing production database already has the six historical migrations applied.
Retain its DB binding and authentication secrets. Install the optional private
legacy reference catalogue separately if retaining the older document gallery.
Do not apply the fresh-install baseline to the live database.

The code release does not import, replace or restore family records. Code rollback
and database recovery are separate operations.
