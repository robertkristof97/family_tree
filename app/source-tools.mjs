// Detach evidence references without deleting facts or the source catalogue.
export function detachPersonSources(data,personIds,sourceIds){const people=new Set(personIds),sources=new Set(sourceIds);let references=0,affected=0;for(const p of data.people){if(!people.has(p.id))continue;let count=0;const filter=values=>(values||[]).filter(id=>{if(sources.has(id)){count++;return false;}return true;});p.sources=filter(p.sources);for(const item of [...(p.factClaims||[]),...(p.events||[])])item.citations=(item.citations||[]).filter(c=>{if(sources.has(c.sourceId)){count++;return false;}return true;});if(count)affected++;references+=count;}return {affected,references};}
export const sourcePrivate=s=>s?.visibility==='admin';
export function evidenceOnlyOperations(data,operations){
 const strip=v=>Array.isArray(v)?v.map(strip):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>!['sources','citations'].includes(k)).map(([k,x])=>[k,strip(x)])):v;
 return operations.every(op=>op.collection==='people'&&!op.remove&&data.people.some(p=>p.id===op.id&&JSON.stringify(strip(p))===JSON.stringify(strip(op.value))));
}
