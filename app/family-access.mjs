// Traverse recorded lineage, then add partners/co-parents as terminal people.
// A terminal person's ancestors never open automatically through marriage.
export function focusedFamilyScope(data,personId,{includeIds=[],excludeIds=[]}={}){
 const people=new Map(data.people.filter(p=>p.branch!=='candidate').map(p=>[p.id,p])),parents=new Map(),children=new Map(),siblings=new Map(),partners=new Map();
 const add=(map,a,b)=>{if(!map.has(a))map.set(a,[]);map.get(a).push(b);};
 for(const r of data.relations){if(!people.has(r.fromId)||!people.has(r.toId)||['candidate','tentative','unknown'].includes(r.status))continue;
  if(r.type==='parent'){add(parents,r.toId,r.fromId);add(children,r.fromId,r.toId);}
  if(r.type==='sibling'){add(siblings,r.fromId,r.toId);add(siblings,r.toId,r.fromId);}
  if(r.type==='spouse'){add(partners,r.fromId,r.toId);add(partners,r.toId,r.fromId);}
 }
 const ancestors=new Set(),up=people.has(personId)?[personId]:[];
 for(let i=0;i<up.length;i++){const id=up[i];if(ancestors.has(id))continue;ancestors.add(id);up.push(...(parents.get(id)||[]));}
 const core=new Set(),down=[...ancestors];for(let i=0;i<down.length;i++){const id=down[i];if(core.has(id))continue;core.add(id);down.push(...(children.get(id)||[]),...(siblings.get(id)||[]));}
 const ids=new Set(core);for(const id of core){for(const other of [...(partners.get(id)||[]),...(parents.get(id)||[])])ids.add(other);for(const child of children.get(id)||[])for(const other of parents.get(child)||[])ids.add(other);}
 const all=new Set(data.people.map(p=>p.id));for(const id of includeIds)if(all.has(id))ids.add(id);for(const id of excludeIds)ids.delete(id);return {ids,core};
}
export function focusedFamilyIds(data,personId,policy){return focusedFamilyScope(data,personId,policy).ids;}
