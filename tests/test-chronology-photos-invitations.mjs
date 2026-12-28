import assert from 'node:assert/strict';
import {chronologyFindings,dateBounds} from '../app/chronology.mjs';
import {validateImport} from '../app/model.mjs';
import {sharedSnapshot,diffSnapshots,validateRecord} from '../app/shared-core.mjs';
import {scopedData} from '../server/access-control.mjs';
import {invitationEmail} from '../app/invitation-ui.mjs';
import {boot} from './test-records-harness.mjs';
const person=(id,name,birth,death='')=>({id,name,birth,death,status:'reported',gender:'unknown',living:'unknown',branch:'other',x:0,y:0,sources:[],links:[]});
const photo={id:'SPHOTO',title:'Rodzina razem',kind:'photo',visibility:'family',photo:{image:'data:image/jpeg;base64,AA==',personIds:['P001','P002'],date:'ok. 1950',place:'Kraków',caption:'Od lewej: pierwsza i druga osoba.'}};
const base={schemaVersion:1,people:[person('P001','Pierwsza Osoba','1900'),person('P002','Druga Osoba','1920')],relations:[],sources:[photo],reviews:[]};
assert.equal(dateBounds('ok. 1900'),null);assert.equal(dateBounds('1900–1910'),null);assert.equal(dateBounds('29.02.1900'),null);assert.deepEqual(dateBounds('29.02.2000'),{min:'2000-02-29',max:'2000-02-29',year:2000});
let data=structuredClone(base);data.people[0].death='1899';assert(chronologyFindings(data,'2026-10-17').some(f=>f.code==='death-before-birth'));data.people[0].death='1900';assert(!chronologyFindings(data).some(f=>f.code==='death-before-birth'),'Overlapping year ranges do not establish order');data.people[0].birth='ok. 2000';assert(!chronologyFindings(data).some(f=>f.code==='death-before-birth'));
data=structuredClone(base);data.people[0].birth='1915';data.relations=[{id:'R001',fromId:'P001',toId:'P002',type:'parent',parentage:'birth'}];assert(chronologyFindings(data).some(f=>f.code==='young-parent'));data.relations[0].parentage='adoptive';assert(!chronologyFindings(data).some(f=>f.code==='young-parent'));data.people[1].events=[{id:'E001',type:'residence',title:'Adres',date:'1910'}];assert(chronologyFindings(data).some(f=>f.code==='event-before-birth'));const untouched=JSON.stringify(data);chronologyFindings(data);assert.equal(JSON.stringify(data),untouched,'No automatic corrections');
const snap=sharedSnapshot(base);assert.deepEqual(snap.sources[0].photo,photo.photo);assert.equal(diffSnapshots(snap,sharedSnapshot({...base,sources:[{...photo,photo:{...photo.photo,caption:'Nowy podpis'}}]})).operations[0].collection,'sources');assert.throws(()=>validateRecord('sources',{...photo,photo:{...photo.photo,image:'javascript:evil'}}));assert.throws(()=>validateImport({...base,sources:[{...photo,photo:{...photo.photo,personIds:['P001','P001']}}]}));
const access={isOwner:false,restricted:true,personId:'P001',policy:{mode:'focused',includeIds:[],excludeIds:[],sourceIds:['SPHOTO'],assetPaths:[],shareNotes:false}};assert(!JSON.stringify(scopedData(validateImport(base),access)).includes('data:image'),'A photo with out-of-scope tags is withheld');access.policy.includeIds=['P002'];assert.equal(scopedData(validateImport(base),access).sources.length,1);assert.equal(scopedData(validateImport({...base,sources:[{...photo,visibility:'admin'}]}),access).sources.length,0);
const mail=invitationEmail('https://family.test/invite#secret','Test');assert(mail.startsWith('mailto:?'));assert(decodeURIComponent(mail).includes('/invite#secret'));assert(!mail.includes('password='));
const t=await boot('local','owner',1,null,'manual',true,base,{seedSource:'window.FAMILY_SEED='+JSON.stringify(validateImport(base))+';'});t.app.switchTab('photos');assert(t.w.document.querySelector('[data-add-shared-photo]'));assert.equal(t.w.document.querySelectorAll('[data-shared-photo]').length,1);t.w.document.querySelector('[data-edit-shared-photo]').click();const form=t.w.document.querySelector('#sharedPhotoForm');assert(form);assert.equal(form.querySelector('[name=date]').value,'ok. 1950');assert.equal(form.querySelectorAll('[name=personId]:checked').length,2);form.querySelector('[name=caption]').value='Nowy podpis rodzinny';form.dispatchEvent(new t.w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(t.app.data.sources[0].photo.caption,'Nowy podpis rodzinny');t.app.selectPerson('P002');assert(t.w.document.querySelector('[data-profile-section=photos]').textContent.includes('Rodzina razem'));t.app.qualityDialog();t.w.document.querySelector('#checkChronology').click();assert(t.w.document.querySelector('#modal').textContent.includes('Chronologia'));
console.log('PASS chronology precision/adoption safety; shared photo roundtrip, validation, source diff, focused source privacy, real gallery edit and multi-profile tags; mailto link encoding.');

// Mobile everyday controls are mounted once; archive actions stay accessible in More.
const d=t.w.document;
assert.equal(d.querySelector('#treeRail').parentElement.id,'mobileTreeSlot');
assert.equal(d.querySelector('#focusControl').parentElement.id,'mobileControlSlot');
assert.equal(d.querySelectorAll('#treeSearch').length,1);
assert.equal(d.querySelectorAll('#mobileNavigation button[data-tab]').length,3);
assert(d.querySelector('#researchNavigationItems [data-tab=photos]'));
t.w.document.querySelector('#modal').close();
t.app.switchTab('sources');
assert(d.querySelector('#mobileNavigation [data-tab=sources]').classList.contains('active'));
assert(!d.querySelector('#mobileMore').classList.contains('more-active'));
t.app.switchTab('photos');
assert(d.querySelector('#mobileMore').classList.contains('more-active'));
assert.equal(d.querySelector('#researchNavigationItems').hidden,false);
t.app.switchTab('tree');
t.app.setPresentation('graph');
t.app.switchBranch('all');
t.app.selectPerson('P002');
assert(d.querySelector('[data-person=P002]').classList.contains('selected'));
assert(d.querySelector('[data-person=P002] .node-meta .status-badge'));
d.querySelector('#mobileFit').click();
assert(d.querySelector('#inspector').hidden);
assert(!d.querySelector('[data-person=P002]').classList.contains('selected'));
t.app.toggleTreeOptions();
assert.equal(d.querySelector('#wheelBtn').closest('#treeOptionsDialog').id,'treeOptionsDialog');
d.querySelector('#closeTreeOptions').click();
console.log('PASS mobile navigation, archive disclosure, selected card metadata and fit clearing profile.');

// Selecting the full tree must show every non-candidate person and allow returning.
t.app.switchBranch('close');const picker=d.querySelector('#branchPicker');picker.value='all';picker.dispatchEvent(new t.w.Event('change',{bubbles:true}));assert.equal(t.app.branch,'all');assert.equal(d.body.dataset.branch,'all');assert.equal(t.app.visiblePeople().length,2);picker.value='close';picker.dispatchEvent(new t.w.Event('change',{bubbles:true}));assert.equal(t.app.branch,'close');assert.equal(d.body.dataset.branch,'close');
t.app.showFullTree();assert.equal(t.app.branch,'all');assert.equal(t.app.visiblePeople().length,2);
console.log('PASS full tree selection from the branch picker and full-tree action.');

// Filtering missing fields must not change family data and respects the account scope.
const snapshotBeforeGaps=JSON.stringify(t.app.data);t.app.qualityDialog();
const field=d.querySelector('#gapField');field.value='birth';field.dispatchEvent(new t.w.Event('change',{bubbles:true}));assert.equal(d.querySelectorAll('#gapReviewList article').length,0);
field.value='parents';field.dispatchEvent(new t.w.Event('change',{bubbles:true}));assert.equal(d.querySelectorAll('#gapReviewList article').length,2);assert(d.querySelector('[data-complete-person]'));
d.querySelector('#gapPersonSearch').value='Druga';d.querySelector('#gapPersonSearch').dispatchEvent(new t.w.Event('input',{bubbles:true}));assert.equal(d.querySelectorAll('#gapReviewList article').length,1);assert.equal(JSON.stringify(t.app.data),snapshotBeforeGaps);
console.log('PASS missing-data field and person filters without data mutations.');

// Legacy source preferences do not make a person incomplete.
assert.equal(d.querySelector('[data-gap-field=sources]'),null);assert.equal(d.querySelector('#sourceFilter').value,'all');
t.app.qualityDialog();assert.equal(d.querySelector('#gapField option[value=sources]'),null);assert(d.querySelector('#modal').textContent.includes('Brak źródła nie jest liczony jako brak danych.'));
console.log('PASS missing-data controls exclude source absence and show all source types by default.');

// A dashed household is explained when one recorded parent link is tentative.
const tentativeData={...base,relations:[{id:'R099',fromId:'P001',toId:'P002',type:'parent',status:'tentative',sources:[]}]};
const tentativeApp=await boot('local','owner',1,null,'manual',false,tentativeData,{seedSource:'window.FAMILY_SEED='+JSON.stringify(validateImport(tentativeData))+';'});tentativeApp.app.switchBranch('all');tentativeApp.app.setPresentation('graph');const td=tentativeApp.w.document;assert(td.querySelector('#edges [data-family] title')?.textContent.includes('do potwierdzenia'));assert(td.querySelector('.family-uncertain'));assert.equal(tentativeApp.app.data.relations[0].status,'tentative');tentativeApp.dom.window.close();
console.log('PASS uncertain family indicator and no relationship status changes.');

// Return from editing to the exact missing-data filters and keep family data intact.
d.querySelector('#modal [data-close-modal]').click();t.app.qualityDialog();
const gs=d.querySelector('#gapPersonSearch'),gf=d.querySelector('#gapField'),gc=d.querySelector('#gapIncludeCandidates');
gs.value='Druga';gs.dispatchEvent(new t.w.Event('input',{bubbles:true}));gf.value='parents';gf.dispatchEvent(new t.w.Event('change',{bubbles:true}));gc.checked=false;gc.dispatchEvent(new t.w.Event('change',{bubbles:true}));d.querySelector('#modal').scrollTop=42;
d.querySelector('[data-complete-person="P002"]').click();assert(d.querySelector('#personForm'));d.querySelector('#personForm [name=name]').value='Druga Osoba Zmieniona';d.querySelector('#personForm').dispatchEvent(new t.w.Event('submit',{bubbles:true,cancelable:true}));
assert(d.querySelector('#gapReviewList'));assert.equal(d.querySelector('#modal').scrollTop,42);assert.equal(d.querySelector('#gapPersonSearch').value,'Druga');assert.equal(d.querySelector('#gapField').value,'parents');assert.equal(d.querySelector('#gapIncludeCandidates').checked,false);assert.equal(t.app.data.people.find(p=>p.id==='P002').name,'Druga Osoba Zmieniona');
d.querySelector('[data-complete-person="P002"]').click();d.querySelector('#modal [data-close-modal]').click();assert.equal(d.querySelector('#gapPersonSearch').value,'Druga');d.querySelector('#modal [data-close-modal]').click();
// Card actions are explicit and use the same permission checks as the profile.
t.app.switchBranch('all');d.querySelector('#nodes [data-card-menu="P001"]').click();assert(d.querySelector('[data-card-command=edit]'));assert(d.querySelector('[data-card-command=photo]'));assert(d.querySelector('[data-card-command=relative]'));d.querySelector('[data-card-command=relations]').click();assert(d.querySelector('#modal').textContent.includes('Powiązania'));d.querySelector('#modal [data-close-modal]').click();
console.log('PASS research filter restoration after save and cancel; card action menu.');

const viewer=await boot('cloudflare','viewer',1,null,'manual',true,base,{seedSource:'window.FAMILY_SEED='+JSON.stringify(validateImport(base))+';'});viewer.app.setPresentation('graph');viewer.app.switchBranch('all');const vd=viewer.w.document;vd.querySelector('#nodes [data-card-menu="P001"]').click();assert(vd.querySelector('[data-card-command=profile]'));assert(vd.querySelector('[data-card-command=relations]'));assert.equal(vd.querySelector('[data-card-command=edit]'),null);assert.equal(vd.querySelector('[data-card-command=photo]'),null);assert.equal(vd.querySelector('[data-card-command=relative]'),null);viewer.dom.window.close();
console.log('PASS read-only card actions do not offer edit controls.');

t.app.setPresentation('generations');assert(d.querySelector('#generationList [data-card-menu="P001"]'));d.querySelector('#generationList [data-card-menu="P001"]').click();assert(d.querySelector('[data-card-command=photo]'));d.querySelector('#modal [data-close-modal]').click();
console.log('PASS everyday card actions are available in the mobile generation list.');
