import {focusedFamilyIds} from '../app/family-access.mjs';
import {StoreError} from './store.mjs';
export const visibleSourceIds=(data,access)=>{const ids=access.restricted?focusedFamilyIds(data,access.personId,access.policy):null;return new Set(data.sources.filter(s=>s.visibility!=='admin'&&(!access.restricted||access.policy.sourceIds.includes(s.id))&&(!s.photo||!ids||s.photo.personIds.length>0&&s.photo.personIds.every(id=>ids.has(id)))).map(s=>s.id));};
// Strip references recursively, including fact/event citations and review links.
export function filterSourceReferences(value,allowed){
 if(Array.isArray(value))return value.filter(v=>!v?.sourceId||allowed.has(v.sourceId)).map(v=>filterSourceReferences(v,allowed));
 if(!value||typeof value!=='object')return value;
 const out={};for(const [key,v] of Object.entries(value)){
  if(key==='sources'||key==='sourceIds'){out[key]=Array.isArray(v)?v.filter(id=>allowed.has(id)):v;continue;}
  if(key==='sourceId'&&!allowed.has(v))continue;
  out[key]=filterSourceReferences(v,allowed);
 }return out;
}
export function memberSourceData(data,access){
 const allowed=visibleSourceIds(data,access),out=filterSourceReferences(data,allowed);
 out.sources=data.sources.filter(s=>allowed.has(s.id));
 // These histories and retired records may quote an old private source verbatim.
 out.log=[];out.changes=[];out.trash=[];out.reviews=[];out.pendingRelations=[];out.retiredIds={};out.unplacedSurnames=[];
 const privateUrls=new Set(data.sources.filter(s=>!allowed.has(s.id)).map(s=>s.url).filter(Boolean));
 for(const p of out.people){p.sourceScopeRestricted=true;p.links=(p.links||[]).filter(l=>!privateUrls.has(l.url));}
 return out;
}
// Merge invisible references back into edited records so ordinary saves cannot
// erase private evidence. Non-admins cannot modify the source catalogue.
function preserveReferences(value,old,allowed){
 if(Array.isArray(value)){return value.map(v=>v&&typeof v==='object'?preserveReferences(v,old?.find?.(x=>x?.id&&x.id===v.id),allowed):v);}
 if(!value||typeof value!=='object')return value;
 const out={...value};for(const [key,v] of Object.entries(value)){
  if(key==='sources'||key==='sourceIds'){if(!Array.isArray(v)||v.some(id=>!allowed.has(id)))throw new StoreError(403,'Źródło nie jest udostępnione temu kontu.');out[key]=[...new Set([...(old?.[key]||[]).filter(id=>!allowed.has(id)),...v])];}
  else if(key==='citations'){if(!Array.isArray(v)||v.some(c=>!allowed.has(c.sourceId)))throw new StoreError(403,'Źródło nie jest udostępnione temu kontu.');out[key]=[...(old?.[key]||[]).filter(c=>!allowed.has(c.sourceId)),...v];}
  else out[key]=preserveReferences(v,old?.[key],allowed);
 }
 return out;
}
export function memberSourcePatch(data,body,access){
 if(!body||!Array.isArray(body.operations))throw new StoreError(400,'Nieprawidłowy pakiet zmian.');
 const allowed=visibleSourceIds(data,access);
 const operations=body.operations.map(op=>{
  if(!['people','relations'].includes(op?.collection))throw new StoreError(403,'Źródłami i ustaleniami zarządza administrator.');
  const old=data[op.collection].find(v=>v.id===op.id);
  if(op.remove){if(old&&JSON.stringify(old)!==JSON.stringify(filterSourceReferences(old,allowed)))throw new StoreError(403,'Osoba lub relacja zawiera prywatne źródła. Poproś administratora o usunięcie.');return op;}
  const value=preserveReferences(op.value,old,allowed);
  for(const key of ['sourceScopeRestricted','scopeRestricted','scopeBoundary','hiddenParentRoles'])delete value[key];
  const hiddenUrls=new Set(data.sources.filter(s=>!allowed.has(s.id)).map(s=>s.url).filter(Boolean));
  if(old?.links)value.links=[...(old.links||[]).filter(l=>hiddenUrls.has(l.url)),...(value.links||[]).filter(l=>!hiddenUrls.has(l.url))];
  // Full-account editors may update facts, but cannot delete records carrying
  // invisible citations (or drop their citation array to erase the evidence).
  for(const field of ['factClaims','events'])for(const record of old?.[field]||[]){const hidden=(record.citations||[]).filter(c=>!allowed.has(c.sourceId));if(!hidden.length)continue;const next=value[field]?.find(v=>v.id===record.id);if(!next)throw new StoreError(403,'Nie można usunąć faktu z prywatnymi cytowaniami.');if(!Object.hasOwn(next,'citations'))next.citations=structuredClone(record.citations);}
  for(const key of ['sources'])if(old?.[key]&&!Object.hasOwn(value,key))value[key]=structuredClone(old[key]);
  return {...op,value};
 });
 // Preserve metadata that the member projection deliberately withheld.
 const metadata=body.metadata?{...body.metadata}:body.metadata;
 if(metadata)for(const key of ['log','retiredIds','pendingRelations','unplacedSurnames'])if(Object.hasOwn(metadata,key))metadata[key]=data[key];
 return {...body,operations,metadata};
}
