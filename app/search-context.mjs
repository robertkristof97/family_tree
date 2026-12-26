import {foldSearch} from './genealogy-quality.mjs';
export function personContexts(data){
 const byId=new Map(data.people.map(p=>[p.id,p])),parents=new Map(),partners=new Map(),add=(m,a,b,r)=>{if(!m.has(a))m.set(a,[]);if(byId.has(b))m.get(a).push(byId.get(b).name+(['tentative','candidate','unknown'].includes(r.status)?' (do potwierdzenia)':''));};
 for(const r of data.relations){if(r.type==='parent')add(parents,r.toId,r.fromId,r);if(r.type==='spouse'){add(partners,r.fromId,r.toId,r);add(partners,r.toId,r.fromId,r);}}
 return new Map(data.people.map(p=>{const parent=parents.get(p.id)||[],partner=partners.get(p.id)||[];return [p.id,[p.maiden?'z domu '+p.maiden:'',p.birth?'ur. '+p.birth:'data urodzenia nieustalona',parent.length?'Rodzic: '+parent.slice(0,2).join(' i '):partner.length?'Partner: '+partner[0]:'',p.id].filter(Boolean).join(' · ')];}));
}
export function searchPeople(data,query,{limit=20}={}){
 const q=foldSearch(query.trim()),tokens=q.split(/\s+/).filter(Boolean);if(!tokens.length)return [];const contexts=personContexts(data);
 return data.people.map(p=>({person:p,context:contexts.get(p.id)})).filter(({person:p,context})=>tokens.every(t=>foldSearch([p.name,p.maiden,p.notes,context].join(' ')).includes(t))).sort((a,b)=>{
  const rank=p=>foldSearch(p.id)===q?0:foldSearch(p.name)===q?1:foldSearch(p.name).startsWith(q)?2:3;
  return rank(a.person)-rank(b.person)||a.person.name.localeCompare(b.person.name,'pl')||a.person.id.localeCompare(b.person.id);
 }).slice(0,limit);
}
