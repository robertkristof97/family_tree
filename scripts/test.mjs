import {spawnSync} from 'node:child_process';
for(const file of ['tests/core.mjs','tests/pipeline.mjs','tests/test-invitations.mjs','tests/test-shared-photos.mjs','tests/reference-privacy.mjs','tests/test-photo-labels.mjs','tests/test-chronology-photos-invitations.mjs','tests/test-layout-routing.mjs','tests/test-relationship-review.mjs','tests/test-duplicates-review.mjs']){const result=spawnSync(process.execPath,['--experimental-vm-modules',file],{stdio:'inherit',env:process.env});if(result.error)throw result.error;if(result.status!==0)process.exit(result.status||1);}
console.log('All source, backend, release-control and DOM checks passed.');

