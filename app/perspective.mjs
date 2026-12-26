import {suggestedParentRole} from './gender.mjs';
// Read-only perspective. Stored research groups and evidence authors are unchanged.
const genitives={Robert:'Roberta',Piotr:'Piotra',Elżbieta:'Elżbiety',Rudolf:'Rudolfa',Renata:'Renaty',Jacek:'Jacka',Artur:'Artura',Marcelina:'Marceliny',Mieczysław:'Mieczysława',Andrzej:'Andrzeja',Zygmunt:'Zygmunta',Anna:'Anny',Teodor:'Teodora',Bożena:'Bożeny',Grażyna:'Grażyny',Adrianna:'Adrianny',Karolina:'Karoliny',Szymon:'Szymona',Nicolas:'Nicolasa',Izabela:'Izabeli',Alicja:'Alicji',Wioletta:'Wioletty',Monika:'Moniki',Małgorzata:'Małgorzaty',Adam:'Adama',Mirosław:'Mirosława',Kamil:'Kamila',Teresa:'Teresy',Kornelia:'Kornelii',Jadwiga:'Jadwigi',Martin:'Martina',Katrin:'Katrin',Scarlet:'Scarlet'};
export function ownerName(person){const first=person?.name?.trim().split(/\s+/)[0];return (Object.hasOwn(genitives,first)?genitives[first]:null)|| (person?'osoby „'+person.name+'”':'wybranej osoby');}
// Legacy role hints for early imports. These apply only to existing parent links.
const reportedRoles={P002:'father',P003:'mother',P004:'father',P005:'mother',P015:'father',P016:'mother',P018:'mother'};
export function parentRole(data,r){if(r.parentRole)return ['father','mother'].includes(r.parentRole)?r.parentRole:'unknown';if(reportedRoles[r.fromId])return reportedRoles[r.fromId];const p=data.people.find(p=>p.id===r.fromId);if(/^Ojciec\b/.test(p?.role||''))return 'father';if(/^Matka\b/.test(p?.role||''))return 'mother';return suggestedParentRole(p);}
export function perspective(data,focusId){
 const people=new Map(data.people.filter(p=>p.branch!=='candidate').map(p=>[p.id,p])),parents=new Map(),children=new Map(),siblings=new Map();
 const add=(map,a,b)=>{if(!map.has(a))map.set(a,[]);map.get(a).push(b);};
 for(const r of data.relations){if(!people.has(r.fromId)||!people.has(r.toId))continue;if(r.type==='parent'){add(parents,r.toId,r);add(children,r.fromId,r.toId);}if(r.type==='sibling'){add(siblings,r.fromId,r.toId);add(siblings,r.toId,r.fromId);}}
 const direct=parents.get(focusId)||[];
 function side(role){const roots=direct.filter(r=>parentRole(data,r)===role).map(r=>r.fromId),ancestors=new Set(),up=[...roots];for(let i=0;i<up.length;i++){const id=up[i];if(ancestors.has(id))continue;ancestors.add(id);for(const r of parents.get(id)||[])up.push(r.fromId);}
 const blood=new Set(),down=[...ancestors];for(let i=0;i<down.length;i++){const id=down[i];if(blood.has(id))continue;blood.add(id);if(id===focusId)continue;down.push(...(children.get(id)||[]),...(siblings.get(id)||[]));}
 const ids=new Set(blood);for(const r of data.relations)if(r.type==='spouse'&&r.fromId!==focusId&&r.toId!==focusId){if(blood.has(r.fromId)&&people.has(r.toId))ids.add(r.toId);if(blood.has(r.toId)&&people.has(r.fromId))ids.add(r.fromId);}
 ids.add(focusId);return {roots,blood,ids};}
 const father=side('father'),mother=side('mother'),unknown=direct.filter(r=>parentRole(data,r)==='unknown').map(r=>r.fromId);
 function lane(id){if(id===focusId)return 'core';const f=father.blood.has(id),m=mother.blood.has(id);return f&&m?'core':f?'father':m?'mother':'other';}
 return {father,mother,unknown,lane};
}
export function expandedPeople(data,base,expanded){const ids=new Set(base.map(p=>p.id));for(const id of expanded)for(const r of data.relations)if(r.type==='parent'&&r.toId===id)ids.add(r.fromId);return data.people.filter(p=>ids.has(p.id)&&p.branch!=='candidate');}
