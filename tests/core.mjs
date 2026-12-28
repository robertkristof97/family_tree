import assert from 'node:assert/strict';import {relationshipTo} from '../app/relationships.mjs';import {extendedKinship} from '../app/extended-kinship.mjs';import {chronologyFindings} from '../app/chronology.mjs';import {sharedSnapshot,diffSnapshots} from '../app/shared-core.mjs';
const p=(id,name,gender,birth='1900')=>({id,name,gender,birth,death:'',status:'reported',branch:'other',living:'unknown',sources:[],links:[],x:0,y:0}),r=(id,fromId,toId,type='parent')=>({id,fromId,toId,type,status:'reported',sources:[]});const data={schemaVersion:1,people:[p('P001','Person A','male'),p('P002','Person B','female'),p('P003','Person C','female'),p('P004','Person D','female'),p('P005','Person E','male')],relations:[r('R001','P002','P001'),r('R002','P002','P003','sibling'),r('R003','P003','P004'),r('R004','P004','P005')],sources:[],reviews:[]},before=JSON.stringify(data);assert.equal(relationshipTo(data,'P001','P005'),'Siostrzeniec cioteczny');assert(extendedKinship(data,'P001','P005').description.includes('Person D'));assert.equal(JSON.stringify(data),before);data.people[0].death='1890';assert(chronologyFindings(data).some(f=>f.code==='death-before-birth'));const base=sharedSnapshot(data),changed=structuredClone(base);changed.people[0].birth='1901';assert.equal(diffSnapshots(base,changed).operations.length,1);console.log('PASS synthetic relationship vocabulary, chronology, immutable read and patch model.');

import {addRelative} from '../app/relatives.mjs';
import {sectors} from '../app/wheel.mjs';
import {layoutFamily,overlaps} from '../app/layout.mjs';
import {relationshipPath} from '../app/relationship-trace.mjs';
import {validateRecord} from '../app/shared-core.mjs';
const direct={sources:[],reviews:[],trash:[],people:structuredClone(data.people),relations:[]};
addRelative(direct,'P001','cousin',{existingId:'P004'});
assert.equal(direct.relations.length,1);
validateRecord('relations',direct.relations[0]);
assert.equal(relationshipTo(direct,'P004','P001'),'Kuzyn');
assert.equal(relationshipTo(direct,'P001','P004'),'Kuzynka');
assert.throws(()=>addRelative(direct,'P004','cousin',{existingId:'P001'}));
direct.relations.push(r('R002','P004','P005'));
assert.equal(relationshipTo(direct,'P001','P005'),'Siostrzeniec cioteczny');
assert.equal(relationshipPath(direct,'P005','P001').personIds.length,3);
const pedigree={people:data.people,relations:[{...r('R001','P002','P001'),parentRole:'mother',parentage:'adoptive'}]};
const ring=sectors(pedigree,'P001',3);
assert.equal(ring.length,15);
assert.equal(ring[1].person,undefined);
assert.equal(ring.find(c=>c.person?.id==='P002').edge.parentage,'adoptive');
pedigree.relations.push({...r('R002','P005','P001'),parentRole:'father'},r('R003','P003','P002'),r('R004','P003','P005'));
assert.equal(sectors(pedigree,'P001',2).filter(c=>c.person?.id==='P003').length,2);
const scene={people:data.people,relations:[r('R001','P002','P004'),r('R002','P003','P005'),r('R003','P004','P001'),r('R004','P005','P001')]};
const pos=layoutFamily(scene,scene.people);
assert((pos.P002.x-pos.P003.x)*(pos.P004.x-pos.P005.x)>0);
for(const a of scene.people)for(const b of scene.people)if(a!==b)assert(!overlaps(pos[a.id],pos[b.id]));

import {JSDOM} from 'jsdom';
import {openWheel} from '../app/wheel.mjs';
const dom=new JSDOM('<div id="wheel"></div>');
const host=dom.window.document.getElementById('wheel');
openWheel(host,pedigree,'P001');
assert.equal(host.querySelectorAll('.wedge').length,15);
host.querySelector('[data-sector="1"]').dispatchEvent(new dom.window.Event('click',{bubbles:true}));
host.querySelector('.wheel-info button').click();
assert.equal(host.querySelector('select').value,'P005');
dom.window.close();

// A marriage joins two large sibling cohorts beside a single-parent household.
const family={people:Array.from({length:24},(_,i)=>p('N'+i,'Test '+i,'unknown')),relations:[]};
function link(a,b,type='parent'){
 family.relations.push(r('E'+family.relations.length,'N'+a,'N'+b,type));
}
for(const i of [1,2,3])link(0,i);
for(const i of [7,8,9,10])link(1,i);
for(const i of [10,11,12,13])link(4,i);
for(const i of [14,15,16])link(2,i);
for(const i of [7,8,9,10,11,12,13])link(i,i+10);
const original=JSON.stringify(family);
const placed=layoutFamily(family,family.people,'N10');
assert.equal(JSON.stringify(family),original);
assert.equal(Object.keys(placed).length,24);
for(const a of Object.values(placed))for(const b of Object.values(placed))if(a!==b)assert(!overlaps(a,b));
assert(Math.abs(placed.N2.x-placed.N15.x)<=322);

import {descendantSectors} from '../app/wheel.mjs';
const descendants=descendantSectors({people:data.people,relations:[r('DX1','P001','P002'),r('DX2','P002','P003'),r('DX3','P001','P004')]},'P001',2);
assert.equal(descendants.length,4);assert(descendants.some(c=>c.person.id==='P003'&&c.level===2));assert.equal(descendants[0].start,-90);assert.equal(descendants[0].end,270);
const wheelDom=new JSDOM('<div id="wheel"></div>');const wheelHost=wheelDom.window.document.getElementById('wheel');openWheel(wheelHost,{people:data.people,relations:[r('WX1','P001','P002')]},'P001');const direction=wheelHost.querySelector('[aria-label="Kierunek koła"]');direction.value='descendants';direction.dispatchEvent(new wheelDom.window.Event('change',{bubbles:true}));assert.equal(wheelHost.querySelector('svg').getAttribute('aria-label'),'Koło potomków');assert.equal(wheelHost.querySelectorAll('[data-sector]').length,2);assert(wheelHost.querySelector('[data-sector="1"] path').getAttribute('d').includes(' A '));wheelDom.window.close();
console.log('PASS circular descendant mode and single-child full-ring rendering.');

const photoDom=new JSDOM('<div id="wheel"></div>');const photoHost=photoDom.window.document.getElementById('wheel');const photoPeople=structuredClone(data.people);photoPeople[0].photo='data:image/png;base64,AA==';openWheel(photoHost,{people:photoPeople,relations:[]},'P001');assert.equal(photoHost.querySelector('svg image'),null);const photoToggle=photoHost.querySelector('[aria-label="Pokaż zdjęcia w kole"]');photoToggle.checked=true;photoToggle.dispatchEvent(new photoDom.window.Event('change',{bubbles:true}));assert.equal(photoHost.querySelector('svg image').getAttribute('href'),'data:image/png;base64,AA==');assert(photoHost.querySelector('[data-wheel-pdf]').hidden);photoDom.window.close();
console.log('PASS optional circular portraits and PDF action availability.');

import {exportWheelPdf} from '../app/wheel.mjs';
const exportDom=new JSDOM('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="3"/></svg>');
const ew=exportDom.window,downloads=[],revoked=[];
ew.URL.createObjectURL=()=> 'blob:fixture-'+downloads.length;
ew.URL.revokeObjectURL=value=>revoked.push(value);
ew.Image=class {set src(value){this.onload();}};
ew.HTMLCanvasElement.prototype.getContext=()=>({fillRect(){},drawImage(){},set fillStyle(v){}});
ew.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==';
ew.HTMLAnchorElement.prototype.click=function(){downloads.push(this.download);};
ew.setTimeout=fn=>{fn();return 1;};
await exportWheelPdf(ew.document.querySelector('svg'),ew.document,'descendants');
assert.deepEqual(downloads,['kolo-potomkow.pdf']);assert.equal(revoked.length,2);
exportDom.window.close();
console.log('PASS circular PDF generation and temporary URL cleanup.');

import {personGaps,DEFAULT_GAPS,GAP_FIELDS} from '../app/person-completeness.mjs';
import {factConfidence} from '../app/fact-confidence.mjs';
import {CARD_STATUS_LABELS} from '../app/card-geometry.mjs';
const manualPerson={id:'P901',name:'Anna Example',birth:'1950',place:'Example',living:'living',sources:[],factClaims:[]};
const noSource={people:[manualPerson],relations:[r('G1','P902','P901'),r('G2','P903','P901')],sources:[]};
assert.equal(personGaps(noSource,manualPerson).length,0);assert(!DEFAULT_GAPS.includes('sources'));assert(!Object.hasOwn(GAP_FIELDS,'sources'));assert.equal(personGaps(noSource,manualPerson,['sources']).length,0);assert.equal(factConfidence(noSource,manualPerson,'birth').label,'Informacja zapisana');
const claim={field:'birth',value:'1950',status:'verified',citations:[{sourceId:'S1'}]};const personWithClaim={...manualPerson,factClaims:[claim]};
const familyEvidence={...noSource,sources:[{id:'S1',kind:'family',title:'Relacja rodzinna'}]};const documentEvidence={...noSource,sources:[{id:'S1',kind:'archive',title:'Akt'}]};assert.equal(factConfidence(familyEvidence,personWithClaim,'birth').state,'verified');assert.equal(factConfidence(documentEvidence,personWithClaim,'birth').state,'verified');assert.equal(CARD_STATUS_LABELS.verified,'Potwierdzone');
console.log('PASS missing-data counts exclude sources and treat verified family and document sources equally.');

import {familyConnectionStyles} from '../app/connection-evidence.mjs';
import {routeParentPorts,shieldStubs} from '../app/card-ports.mjs';
const mixed={color:'#000',key:'f',parentIds:['P1','P2'],childIds:['C1','C2'],arms:[{personId:'P1',d:'a1'},{personId:'P2',d:'a2'}],drops:[{childId:'C1',d:'d1'},{childId:'C2',d:'d2'}],relations:[{fromId:'P1',toId:'C1',status:'tentative'},{fromId:'P1',toId:'C2',status:'reported'},{fromId:'P2',toId:'C1',status:'reported'},{fromId:'P2',toId:'C2',status:'reported'}]};
assert(familyConnectionStyles(mixed).every(x=>!x.dashed),'A shared path with mixed statuses stays solid');
const allUncertain={...mixed,relations:mixed.relations.map(r=>({...r,status:r.toId==='C1'?'tentative':'reported'}))};
assert.equal(familyConnectionStyles(allUncertain).find(x=>x.d==='d1').dashed,true);assert.equal(familyConnectionStyles(allUncertain).find(x=>x.d==='d2').dashed,false);
assert.equal(routeParentPorts({families:[mixed]}).get('C1').dashes,'');assert.equal(routeParentPorts({families:[allUncertain]}).get('C1').dashes,'6 5');
assert.equal(familyConnectionStyles({placeholder:true,paths:['ghost']})[0].dashed,true);
const testFamily={...allUncertain,color:'#556f7d',parentIds:['P1','P2'],childIds:['C1','C2']};
const portRoutes={families:[testFamily],paths:[{family:testFamily,d:'d1',end:{x:122,y:0}},{family:testFamily,d:'a1',start:{x:122,y:150}},{relation:{fromId:'C1',toId:'C3'},start:{x:0,y:60}}]};
const stubs=shieldStubs(portRoutes,{x:0,y:0});assert.equal(stubs.length,3);assert.equal(stubs[0].dashes,'6 5');assert.equal(stubs[1].dashes,'');assert.equal(stubs[2].dashes,'3 4');assert.equal(shieldStubs(portRoutes,{x:500,y:500}).length,0,'Unconnected cards have no connector extensions');
console.log('PASS mixed-status shared paths and relationship-specific child ports.');


import {createTreePdf} from '../app/tree-pdf.mjs';
const pdfPeople=[p('T1','Anna Kowalska','female','1905-12-10'),p('T2','Jan Kowalski','male','1904-03-10'),p('T3','Marta Kowalska','female','1930-04-04')];pdfPeople[0].maiden='Nowak';pdfPeople[0].death='1980-03-20';
const pdfTree={people:pdfPeople,relations:[{...r('TR1','T1','T3'),status:'tentative'},r('TR2','T2','T3')],sources:[],reviews:[]};
for(const format of ['poster','atlas','tiles']){const result=await createTreePdf(pdfTree,{shape:'shield',format});assert(result.bytes.length>1000);assert(result.pageCount>0);if(format==='tiles'){const {PDFDocument}=await import('../app/pdf-vendor.mjs');const doc=await PDFDocument.load(result.bytes);assert.equal(doc.getPageCount(),result.pageCount);assert(result.pageCount>1,'A poster wider than A4 must span multiple pages');for(const page of doc.getPages()){assert(Math.abs(page.getWidth()-841.89)<.01);assert(Math.abs(page.getHeight()-595.28)<.01);}}} 
console.log('PASS shield PDF with dates, maiden name, multiple parents and uncertainty.');
