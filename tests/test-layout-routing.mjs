import assert from 'node:assert/strict';
import {layoutFamily,overlaps} from '../app/layout.mjs';
import {fullTreeRoutes} from '../app/orthogonal-routes.mjs';
import {familyRoutingAreas} from '../app/family-panel-scene.mjs';
import {segmentHitsCard} from '../app/family-view.mjs';
function fixture(seed){let state=seed;const random=n=>{state=(state*1664525+1013904223)>>>0;return state%n};const people=Array.from({length:24},(_,i)=>({id:'T'+String(i).padStart(2,'0'),name:'Test '+i,branch:'other',gender:'unknown',sources:[]}));const relations=[];let serial=0;const add=(a,b,type)=>relations.push({id:'R'+(++serial),fromId:people[a].id,toId:people[b].id,type,status:'reported'});
 for(let i=8;i<16;i++){const k=Math.floor((i-8)/2)*2;add(k,i,'parent');add(k+1,i,'parent');}for(let i=0;i<4;i++)add(i*2,i*2+1,'spouse');const perm=[...Array(8).keys()];for(let i=perm.length-1;i>0;i--){const j=random(i+1);[perm[i],perm[j]]=[perm[j],perm[i]];}for(let i=0;i<4;i++){const a=8+perm[2*i],b=8+perm[2*i+1];add(a,b,'spouse');for(let k=0;k<2;k++){const child=16+2*i+k;add(a,child,'parent');add(b,child,'parent');}}for(let i=0;i<3;i++){let a=8+random(8),b=8+random(8);if(a!==b)add(a,b,'cousin');}return {people,relations};}
function metrics(data,p){const links=data.relations.filter(r=>r.type==='parent'),sec=data.relations.filter(r=>!['parent','spouse'].includes(r.type)),dx=r=>Math.abs(p[r.fromId].x-p[r.toId].x);let cross=0;for(let i=0;i<links.length;i++)for(let j=i+1;j<links.length;j++){let a=links[i],b=links[j],A=p[a.fromId],B=p[b.fromId],C=p[a.toId],D=p[b.toId];if(A.row===B.row&&C.row===D.row&&C.row===A.row+1&&(A.x-B.x)*(C.x-D.x)<0)cross++;}return cross*584+links.reduce((s,r)=>{const d=dx(r);return s+d+d*d/876},0)+2*sec.reduce((s,r)=>s+dx(r),0)+8*Math.max(0,...links.map(dx),...sec.map(dx));}

const d=fixture(256),snapshot=JSON.stringify(d),base=layoutFamily(d,d.people,'T08',{refine:false}),improved=layoutFamily(d,d.people,'T08');
assert(metrics(d,improved)<metrics(d,base),'Refinement should improve the complete placement score');
const maxParent=positions=>Math.max(...d.relations.filter(r=>r.type==='parent').map(r=>Math.abs(positions[r.fromId].x-positions[r.toId].x)));
assert(maxParent(improved)<=maxParent(base),'Refinement must not make the longest parent connection longer');
for(let i=0;i<d.people.length;i++)for(let j=i+1;j<d.people.length;j++)assert(!overlaps(improved[d.people[i].id],improved[d.people[j].id]),'Cards must not overlap');
for(const r of d.relations.filter(r=>r.type==='spouse'))assert.equal(Math.abs(improved[r.fromId].x-improved[r.toId].x),292,'Partners remain together');
assert.equal(JSON.stringify(d),snapshot,'Layout must not modify family data');
assert.deepEqual(layoutFamily(d,d.people,'T08'),improved,'Layout must be deterministic');

const graph=fixture(1),pos=layoutFamily(graph,graph.people,'T08'),people=graph.people.map(p=>({...p,...pos[p.id]})),areas=familyRoutingAreas(graph,people);
const old=fullTreeRoutes(graph,people),updated=fullTreeRoutes(graph,people,{avoidAreas:areas});
function panelHits(routes){let hits=0;for(const c of routes.paths){const own=c.family?[...c.family.parentIds,...c.family.childIds]:c.relation?[c.relation.fromId,c.relation.toId]:[];for(const segment of c.segments)for(const area of areas)if(!area.personIds.some(id=>own.includes(id))&&segmentHitsCard(segment,area,area.width,area.height))hits++;}return hits;}
assert(panelHits(old)>0,'Fixture should contain unrelated panel crossings');assert(panelHits(updated)<panelHits(old),'Routing should avoid unrelated family panels where possible');
assert.deepEqual(updated.records.map(x=>x.relation.id).sort(),old.records.map(x=>x.relation.id).sort(),'Every recorded relationship remains routed');
assert(areas.every(area=>!Object.hasOwn(area,'label')),'Routing areas do not carry family names or labels');
console.log('PASS family layout refinement, panel-aware routing and unchanged relationships.');

const {compactUnionLabel,unionLabel}=await import('../app/union-status.mjs');
const widow={type:'spouse',unionStatus:'widowed'};
assert.equal(compactUnionLabel(widow),'Śmierć partnera');
assert.equal(unionLabel(widow),'Śmierć partnera / partnerki');
assert.equal(widow.unionStatus,'widowed','Compact labels must not change relationship data');
