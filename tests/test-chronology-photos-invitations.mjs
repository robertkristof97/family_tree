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

// Lock survives automatic arrangement and cannot be moved using keyboard browsing.
t.app.selectPerson('P002');
const lockButton=d.querySelector('[data-action=toggle-card-lock]');assert(lockButton);lockButton.click();
const lockX=t.app.activePositions().P002.x;assert.equal(t.app.data.sharedPositions.P002.locked,true);
assert(d.querySelector('[data-person=P002]').classList.contains('position-locked'));
d.querySelector('#arrangeBtn').click();assert.equal(t.app.activePositions().P002.x,lockX);assert.equal(t.app.data.sharedPositions.P002.locked,true);
const el=d.querySelector('[data-person=P002]');el.dispatchEvent(new t.w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));assert.equal(t.app.activePositions().P002.x,lockX);
d.querySelector('[data-action=toggle-card-lock]').click();assert.equal(t.app.data.sharedPositions.P002.locked,false);
console.log('PASS card lock interaction, auto-layout preservation and keyboard protection.');

// Switching tree scopes restores the pending camera even before its debounce flush.
d.querySelector('#centerRobert').click();d.querySelector('#zoomOut').click();const savedZoom=t.app.view.scale;
t.app.switchBranch('close');d.querySelector('#zoomIn').click();t.app.switchBranch('all');assert.equal(t.app.view.scale,savedZoom);
console.log('PASS camera restoration across tree scopes.');
