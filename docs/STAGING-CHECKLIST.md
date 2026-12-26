# STG smoke-test record template

Copy this template to a new file under docs/ for a release test record.
Use fictional test people. Do not record passwords, tokens or family records here.

- Release/package version:
- Tested source SHA (40 characters):
- STG deployment ID:
- Tester/date:

## Infrastructure

- [ ] STG is a separate Pages project and D1 database.
- [ ] STG binding DB and both authentication secrets are isolated from PROD.
- [ ] GitHub staging variables/secrets are configured.
- [ ] CI main-push build and staging deployment succeeded.
- [ ] /api/version reports the expected version and exact commit.

## Application

- [ ] STG admin setup, login, logout and reload work.
- [ ] Only synthetic demo data is used.
- [ ] Person edit persists after reload.
- [ ] Viewer cannot edit; editor can edit within its scope.
- [ ] Private source S002 is hidden from viewer/editor accounts.
- [ ] Invite activation preserves the selected role/scope.
- [ ] Revoke/regenerate invalidates the old disposable invitation.
- [ ] Shared photo upload, person tags, labels and reload work.
- [ ] Chronology and relationship/profile views work.
- [ ] Manual backup can be created and downloaded.
- [ ] Phone navigation, dialogs, photo labels and gestures checked.
- [ ] PROD did not acquire any STG marker or sample records.

## Result

- [ ] Ready for a production release of the tested commit.
- Outstanding issues:
