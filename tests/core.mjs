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

import {placeWithOverrides,arrangeHousehold,nearestCardX} from '../app/layout-controls.mjs';
import {CameraStore} from '../app/camera-store.mjs';
const point=(x,row=0)=>({x,y:row*360,row});
const fixture={P1:point(0),P2:point(0,1),P3:point(1200,1),P4:point(1600,1),P5:point(-600,1)};
const lockedPlacement=placeWithOverrides(fixture,{P3:{x:0,layoutVersion:'test',locked:true},P2:{x:0,layoutVersion:'test'}},'test');
assert.equal(lockedPlacement.P3.x,0);assert.notEqual(lockedPlacement.P2.x,0);
for(const [id,p] of Object.entries(lockedPlacement))for(const [other,q] of Object.entries(lockedPlacement))if(id!==other)assert(!overlaps(p,q));
const beforeLocal=JSON.stringify(fixture),afterLocal=arrangeHousehold(fixture,{parentIds:['P1'],childIds:['P3','P4']},new Set(['P4']));
assert.equal(JSON.stringify(fixture),beforeLocal);assert.equal(afterLocal.P4.x,1600);assert.equal(afterLocal.P2.x,0);assert.equal(afterLocal.P5.x,-600);assert(Math.abs(afterLocal.P3.x)<1200);assert.equal(afterLocal.P3.row,1);
for(const [id,p] of Object.entries(afterLocal))for(const [other,q] of Object.entries(afterLocal))if(id!==other)assert(!overlaps(p,q));
assert.equal(nearestCardX({P1:point(0)},point(0),20),264);
const cameraStorage=new Map(),camera=new CameraStore({getItem:k=>cameraStorage.get(k),setItem:(k,v)=>cameraStorage.set(k,v)},{schedule:()=>1,cancel:()=>{}});
camera.save('all',{x:10,y:20,scale:.7});camera.save('family',{x:100,y:200,scale:1.2});assert.deepEqual(camera.read('all'),{x:10,y:20,scale:.7});assert.equal(camera.read('family').scale,1.2);camera.flush();assert.deepEqual(camera.read('family'),{x:100,y:200,scale:1.2});assert.equal(camera.read('another-account'),null);
console.log('PASS locked placement priority, collision avoidance, local household arrangement, camera pending reads and scoped persistence.');
