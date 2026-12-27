import {gendered} from './gender.mjs';
import {unionLabel} from './union-status.mjs';
// Display recorded family connections; inferred siblings retain the shared-parent explanation.
// Input is already the account's permitted snapshot. Never read a seed or expand its scope.
export function immediateFamily(data,id){
 const people=new Map(data.people.map(p=>[p.id,p])),rows=data.relations.filter(r=>people.has(r.fromId)&&people.has(r.toId)),parents=rows.filter(r=>r.type==='parent'&&r.toId===id),children=rows.filter(r=>r.type==='parent'&&r.fromId===id),groups={partners:[],children:[],siblings:[]};
 const entry=(personId,label,relations,note='')=>({person:people.get(personId),label,note,tentative:relations.some(r=>['tentative','candidate','unknown'].includes(r.status)),relationIds:relations.map(r=>r.id)});
 const partners=new Map();for(const r of rows.filter(r=>r.type==='spouse'&&(r.fromId===id||r.toId===id))){const other=r.fromId===id?r.toId:r.fromId;partners.set(other,entry(other,unionLabel(r,{date:true})||gendered(people.get(other),'Partner','Partnerka','Partner / partnerka'),[r]));}
 const childIds=new Set(children.map(r=>r.toId));for(const r of rows.filter(r=>r.type==='parent'&&childIds.has(r.toId)&&r.fromId!==id))if(!partners.has(r.fromId)){const joint=children.filter(c=>c.toId===r.toId);partners.set(r.fromId,entry(r.fromId,'Wspólny rodzic dzieci',[r,...joint],'Zapisano wspólne dziecko; nie określa to statusu związku.'));}
 groups.partners=[...partners.values()];
 for(const childId of childIds){const links=children.filter(r=>r.toId===childId);groups.children.push(entry(childId,gendered(people.get(childId),'Syn','Córka','Dziecko'),links));}
 const siblings=new Map();for(const r of rows.filter(r=>r.type==='sibling'&&(r.fromId===id||r.toId===id))){const other=r.fromId===id?r.toId:r.fromId;siblings.set(other,entry(other,gendered(people.get(other),'Brat','Siostra','Rodzeństwo'),[r]));}
 const parentIds=new Set(parents.map(r=>r.fromId));for(const other of data.people){if(other.id===id||siblings.has(other.id))continue;const shared=rows.filter(r=>r.type==='parent'&&r.toId===other.id&&parentIds.has(r.fromId));if(!shared.length)continue;const evidence=[...shared,...parents.filter(r=>shared.some(s=>s.fromId===r.fromId))],names=[...new Set(shared.map(r=>people.get(r.fromId).name))];siblings.set(other.id,entry(other.id,gendered(other,'Brat','Siostra','Rodzeństwo'),evidence,(names.length===1?'Wspólny rodzic: ':'Wspólni rodzice: ')+names.join(' i ')));}
 groups.cousins=[];
 for(const r of rows){
  if(!['cousin','secondCousin'].includes(r.type)||![r.fromId,r.toId].includes(id))continue;
  const other=r.fromId===id?r.toId:r.fromId;
  groups.cousins.push(entry(other,gendered(people.get(other),'Kuzyn','Kuzynka','Kuzyn / kuzynka')+(r.type==='secondCousin'?' 2. stopnia':''),[r]));
 }
 groups.siblings=[...siblings.values()];for(const key of Object.keys(groups))groups[key].sort((a,b)=>a.person.name.localeCompare(b.person.name,'pl'));
 groups.children.sort(compareChildren);groups.childGroups=childrenByParents(data,id,groups.children);
 return groups;
}

function birthOrder(value=''){
 let m;if((m=String(value).trim().match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)))return [+m[3],+m[2],+m[1]];
 if((m=String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)))return [+m[1],+m[2],+m[3]];
 if((m=String(value).trim().match(/^(?:ok\.\s*)?(\d{4})$/i)))return [+m[1],13,32];
 return [Infinity,13,32];
}
export function compareChildren(a,b){const x=birthOrder(a.person.birth),y=birthOrder(b.person.birth);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]<y[i]?-1:1;return a.person.name.localeCompare(b.person.name,'pl');}
// Group by exactly the parents recorded for each child, never by the parent's
// current spouse. Hidden people cannot be looked up or inferred here.
export function childrenByParents(data,id,children){
 const people=new Map(data.people.map(p=>[p.id,p])),groups=new Map();
 for(const child of children){
  const links=data.relations.filter(r=>r.type==='parent'&&r.toId===child.person.id&&r.fromId!==id&&people.has(r.fromId)),ids=[...new Set(links.map(r=>r.fromId))].sort(),boundary=Boolean(child.person.hiddenParentRoles?.length),key=ids.length?ids.join('|'):boundary?'restricted':'unknown';
  if(!groups.has(key)){const parents=ids.map(id=>people.get(id)),union=ids.length===1?data.relations.find(r=>r.type==='spouse'&&[r.fromId,r.toId].includes(id)&&[r.fromId,r.toId].includes(ids[0])):null;groups.set(key,{key,parents,union,boundary,children:[]});}
  groups.get(key).children.push({...child,tentative:child.tentative||links.some(r=>['tentative','candidate','unknown'].includes(r.status))});
 }
 for(const group of groups.values())group.children.sort(compareChildren);
 return [...groups.values()].sort((a,b)=>Number(!a.parents.length)-Number(!b.parents.length)||(a.parents.map(p=>p.name).join(' i ')).localeCompare(b.parents.map(p=>p.name).join(' i '),'pl'));
}
