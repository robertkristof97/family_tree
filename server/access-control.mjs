import {memberSourceData,memberSourcePatch,visibleSourceIds} from './source-visibility.mjs';
import {preservePreviousFacts} from '../app/research-records.mjs';
import {focusedFamilyIds,focusedFamilyScope} from '../app/family-access.mjs';
import {parentRole} from '../app/perspective.mjs';
import {fromRows,applyPatch,validateMetadata} from '../app/shared-core.mjs';
import {StoreError,treeRead} from './store.mjs';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
export const DEFAULT_POLICY=Object.freeze({mode:'focused',includeIds:[],excludeIds:[],sourceIds:[],assetPaths:[],shareNotes:false});
export function validatePolicy(value=DEFAULT_POLICY,data=null,personId=null){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!Object.keys(DEFAULT_POLICY).includes(k)))throw new StoreError(400,'Nieprawidłowy zakres dostępu.');
 const mode=value.mode||'focused';if(!['focused','all'].includes(mode))throw new StoreError(400,'Nieprawidłowy tryb dostępu.');
 const out={mode,shareNotes:value.shareNotes===true};
 for(const key of ['includeIds','excludeIds','sourceIds','assetPaths']){const ids=value[key]??[];if(!Array.isArray(ids)||ids.length>(key==='assetPaths'?30:500)||ids.some(id=>typeof id!=='string'||!(key==='assetPaths'?/^\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/:/^[A-Z][A-Za-z0-9_-]{0,63}$/).test(id)))throw new StoreError(400,'Nieprawidłowa lista: '+key+'.');out[key]=[...new Set(ids)];}
 if(out.excludeIds.includes(personId))throw new StoreError(400,'Nie można wykluczyć osoby przypisanej do konta.');
 if(data){const people=new Set(data.people.map(p=>p.id)),sources=new Set(data.sources.map(p=>p.id));for(const id of [...out.includeIds,...out.excludeIds])if(!people.has(id))throw new StoreError(400,'Nie znaleziono osoby wybranej do zakresu.');for(const id of out.sourceIds)if(!sources.has(id))throw new StoreError(400,'Nie znaleziono wybranego źródła.');}
 return out;
}
export async function readAccess(db,actor,personId,isOwner=false){
 if(isOwner)return {actor,personId,version:0,policy:{...DEFAULT_POLICY,mode:'all'},restricted:false,isOwner:true};
 let row;try{row=await q(db,'SELECT policy,version FROM account_access WHERE actor=?',actor).first();}catch{throw new StoreError(503,'Uruchom migrację 0005_family_access.sql w bazie D1. Zakres rodzinny nie został jeszcze skonfigurowany.');}
 let policy;try{policy=validatePolicy(row?JSON.parse(row.policy):DEFAULT_POLICY,null,personId);}catch{throw new StoreError(403,'Nie można potwierdzić zakresu dostępu. Skontaktuj się z administratorem.');}
 return {actor,personId,version:row?.version||0,policy,restricted:policy.mode!=='all',isOwner:false};
}
export const accessInfo=access=>({mode:access.policy.mode,version:access.version,shareNotes:access.policy.shareNotes,assetPaths:access.policy.assetPaths});
export async function accessData(db){const {head,rows}=await treeRead(db);return {head,data:fromRows(head.metadata,rows)};}
const idsFor=(data,access)=>focusedFamilyIds(data,access.personId,access.policy);
function parentBoundaries(data,visible,id){return [...new Set(data.relations.filter(r=>r.type==='parent'&&r.toId===id&&!visible.has(r.fromId)).map(r=>parentRole(data,r)))];}
export function scopedData(data,access){
 if(access.isOwner)return data;
 if(!access.restricted)return memberSourceData(data,access);
 const scope=focusedFamilyScope(data,access.personId,access.policy),ids=scope.ids,sourceIds=visibleSourceIds(data,access),relations=data.relations.filter(r=>ids.has(r.fromId)&&ids.has(r.toId));
 const people=data.people.filter(p=>ids.has(p.id)).map(p=>{
  const out={};for(const key of ['id','name','maiden','birth','death','gender','place','living','status','photo','x','y','row'])if(p[key]!==undefined)out[key]=p[key];
  out.branch=p.branch==='candidate'?'candidate':'other';out.sources=(p.sources||[]).filter(id=>sourceIds.has(id));out.links=access.policy.shareNotes?(p.links||[]).filter(l=>!data.sources.some(s=>s.visibility==='admin'&&s.url&&s.url===l.url)):[];out.notes=access.policy.shareNotes?(p.notes||''):'';out.role='';out.scopeRestricted=true;out.scopeBoundary=!scope.core.has(p.id);
  out.hiddenParentRoles=parentBoundaries(data,ids,p.id);
  if(access.policy.shareNotes){out.factClaims=(p.factClaims||[]).map(c=>({...c,citations:(c.citations||[]).filter(c=>sourceIds.has(c.sourceId))}));out.events=(p.events||[]).map(e=>({...e,participantIds:(e.participantIds||[]).filter(id=>ids.has(id)),citations:(e.citations||[]).filter(c=>sourceIds.has(c.sourceId))}));}
  return out;
 });
 return {schemaVersion:1,seedVersion:'scoped-v1',people,relations:relations.map(r=>{const out={};for(const key of ['id','fromId','toId','type','parentRole','parentage','status','unionStatus','unionDate'])if(r[key]!==undefined)out[key]=r[key];if(r.type==='parent')out.parentRole=parentRole(data,r);out.sources=(r.sources||[]).filter(id=>sourceIds.has(id));out.note=access.policy.shareNotes?(r.note||r.notes||''):'';out.notes=access.policy.shareNotes?(r.notes||''):'';return out;}),sources:data.sources.filter(s=>sourceIds.has(s.id)),reviews:[],trash:[],log:[],changes:[],retiredIds:{},pendingRelations:[],unplacedSurnames:[],sharedPositions:Object.fromEntries(Object.entries(data.sharedPositions||{}).filter(([id])=>ids.has(id)))};
}
const denied=()=>{throw new StoreError(403,'Ta zmiana wykracza poza zakres konta. Poproś administratora o pomoc.');};
export function scopedPatch(data,body,access){
 if(access.isOwner)return body;
 if(!access.restricted)return memberSourcePatch(data,body,access);
 if(!body||!Array.isArray(body.operations)||body.operations.length>30)throw new StoreError(400,'Nieprawidłowy pakiet zmian.');
 const before=idsFor(data,access),byPerson=new Map(data.people.map(p=>[p.id,p])),byRelation=new Map(data.relations.map(r=>[r.id,r])),sourceIds=visibleSourceIds(data,access),newPeople=new Set();
 for(const op of body.operations)if(op?.collection==='people'&&!byPerson.has(op.id)&&!op.remove)newPeople.add(op.id);
 const permitted=id=>before.has(id)||newPeople.has(id),operations=[];
 for(const op of body.operations){if(!op||typeof op!=='object'||Array.isArray(op)||typeof op.id!=='string'||!['people','relations'].includes(op.collection))denied();
  if(op.collection==='people'){
   const old=byPerson.get(op.id);if(op.remove||old&&!before.has(op.id)||!op.value||op.value.id!==op.id)denied();
   const value=old?structuredClone(old):{id:op.id,branch:'other',role:'',notes:'',links:[],sources:[],x:0,y:0,status:'reported',living:'unknown'};
   for(const key of ['name','maiden','birth','death','gender','place','living','status','photo','x','y'])if(Object.hasOwn(op.value,key))value[key]=op.value[key];
   // Retain hidden research fields. Only explicit portrait changes replace crop metadata.
   if(value.photo!==old?.photo||Object.hasOwn(op.value,'photoSource')){if(op.value.photoSource){value.photoSource=op.value.photoSource;value.photoCrop=op.value.photoCrop;}else{delete value.photoSource;delete value.photoCrop;}}
   if(access.policy.shareNotes){for(const key of ['notes','links'])if(Object.hasOwn(op.value,key))value[key]=op.value[key];if(Object.hasOwn(op.value,'links')){const hiddenUrls=new Set(data.sources.filter(s=>!sourceIds.has(s.id)).map(s=>s.url).filter(Boolean));value.links=[...(old?.links||[]).filter(l=>hiddenUrls.has(l.url)),...(op.value.links||[]).filter(l=>!hiddenUrls.has(l.url))];}}
   const sources=op.value.sources||[];if(!Array.isArray(sources)||sources.some(id=>!sourceIds.has(id)))denied();value.sources=[...new Set([...(old?.sources||[]).filter(id=>!sourceIds.has(id)),...sources])];
   if(old)preservePreviousFacts(value,old);operations.push({...op,value});
  }else{
   const old=byRelation.get(op.id);if(old&&(!before.has(old.fromId)||!before.has(old.toId)))denied();if(op.remove){operations.push(op);continue;}
   const r=op.value;if(!r||r.id!==op.id||!permitted(r.fromId)||!permitted(r.toId))denied();if(r.type==='parent'&&(!old||old.type!=='parent'||old.fromId!==r.fromId||old.toId!==r.toId)&&data.relations.some(link=>link.type==='parent'&&link.toId===r.toId&&!before.has(link.fromId)))denied();
   const value=old?structuredClone(old):{id:op.id,sources:[],notes:''};for(const key of ['fromId','toId','type','parentRole','parentage','status','unionStatus','unionDate'])if(Object.hasOwn(r,key))value[key]=r[key];
   if(value.type!=='spouse'){delete value.unionStatus;delete value.unionDate;}if(value.type!=='parent'){delete value.parentRole;delete value.parentage;}
   if(access.policy.shareNotes)for(const key of ['note','notes'])if(Object.hasOwn(r,key))value[key]=r[key];
   if(!Array.isArray(r.sources||[])||(r.sources||[]).some(id=>!sourceIds.has(id)))denied();value.sources=[...new Set([...(old?.sources||[]).filter(id=>!sourceIds.has(id)),...(r.sources||[])])];operations.push({...op,value});
  }
 }
 let metadata=null;if(body.metadata){validateMetadata(body.metadata);const shared=body.metadata.sharedPositions||{};if(Object.keys(shared).some(id=>!permitted(id)))denied();metadata={sharedPositions:{...(data.sharedPositions||{}),...shared}};}
 const next=applyPatch(data,{operations,metadata}),after=idsFor(next,access);for(const id of after)if(!before.has(id)&&byPerson.has(id))denied();for(const id of newPeople)if(!after.has(id))denied();
 return {...body,operations,metadata,summary:'Zmiana w udostępnionym zakresie rodzinnym'};
}
export function focusedAssetAllowed(path,access){
 if(access.isOwner)return true;
 if(path==='/'||path==='/index.html'||path==='/seed.js'||path==='/app.js')return true;
 if(access.policy.assetPaths.includes(path))return true;
 // Static prose, downloads and images are withheld unless specifically granted.
 return /^\/[A-Za-z0-9_-]+\.(mjs|js|css|svg)$/.test(path)&&path!=='/setup-references.js';
}
export const emptySeed=`window.FAMILY_SEED=${JSON.stringify({schemaVersion:1,seedVersion:'scoped-v1',people:[],relations:[],sources:[],reviews:[],trash:[],log:[],changes:[],retiredIds:{},pendingRelations:[],unplacedSurnames:[]})};`;
