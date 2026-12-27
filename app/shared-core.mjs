import {validateSharedPhoto} from './shared-photos.mjs';
import {validateUnion} from './union-status.mjs';
import {validatePhotoEdit} from './photo-crop-core.mjs';
import {GENDERS} from './gender.mjs';
import {validatePersonResearch,validateResearchReferences} from './research-records.mjs';
import {validateImport,clone,safeUrl} from './model.mjs';
export const COLLECTIONS=['people','relations','sources','reviews','trash'];
export const METADATA_KEYS=['schemaVersion','seedVersion','log','retiredIds','pendingRelations','unplacedSurnames','sharedPositions'];
export const MAX_TREE_BYTES=24*1024*1024,MAX_RECORD_BYTES=320*1024,MAX_PHOTO_CHARS=256*1024;
const encoder=new TextEncoder();
export const byteLength=s=>encoder.encode(s).length;
export const recordId=(collection,value)=>collection==='trash'?value?.person?.id:value?.id;
export function sharedSnapshot(value){
 const d=validateImport(value),out={schemaVersion:1,seedVersion:String(d.seedVersion||''),log:d.log,changes:[],retiredIds:d.retiredIds,pendingRelations:d.pendingRelations,unplacedSurnames:d.unplacedSurnames||[],sharedPositions:d.sharedPositions||{}};
 for(const c of COLLECTIONS)out[c]=clone(d[c]);
 return out;
}
export function snapshotMetadata(data){const out={};for(const k of METADATA_KEYS)out[k]=data[k]??({schemaVersion:1,seedVersion:'',log:[],retiredIds:{},pendingRelations:[],unplacedSurnames:[],sharedPositions:{}})[k];return out;}
export function validateMetadata(value){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!METADATA_KEYS.includes(k)))throw Error('Nieprawidłowe metadane drzewa. Kolekcje osób i powiązań wymagają osobnych zapisów.');if(value.schemaVersion!==undefined&&value.schemaVersion!==1)throw Error('Nieprawidłowa wersja drzewa.');for(const k of ['log','pendingRelations','unplacedSurnames'])if(value[k]!==undefined&&!Array.isArray(value[k]))throw Error('Nieprawidłowe metadane: '+k+'.');for(const k of ['retiredIds','sharedPositions'])if(value[k]!==undefined&&(!value[k]||typeof value[k]!=='object'||Array.isArray(value[k])))throw Error('Nieprawidłowe metadane: '+k+'.');return value;}
export function validateRecord(collection,value){
 if(!COLLECTIONS.includes(collection))throw Error('Nieznany typ zapisu.');
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Nieprawidłowy zapis.');
 const id=recordId(collection,value);if(typeof id!=='string'||!/^[A-Z][A-Za-z0-9_-]{0,63}$/.test(id))throw Error('Nieprawidłowy identyfikator.');
 const payload=JSON.stringify(value);if(byteLength(payload)>MAX_RECORD_BYTES)throw Error('Zapis jest zbyt duży.');
 const person=collection==='people'?value:collection==='trash'?value.person:null;
 if(person){validatePhotoEdit(person);if(person.gender!==undefined&&(typeof person.gender!=='string'||!Object.hasOwn(GENDERS,person.gender)))throw Error('Nieprawidłowa płeć osoby.');validatePersonResearch(person);if(!['reported','inferred','tentative','unknown','candidate','verified'].includes(person.status))throw Error('Nieprawidłowy status osoby.');if(typeof person.name!=='string'||!person.name.trim()||person.name.length>160)throw Error('Nieprawidłowe imię.');if(person.photo&&(!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(person.photo)||person.photo.length>MAX_PHOTO_CHARS))throw Error('Zdjęcie jest zbyt duże lub nieprawidłowe.');for(const l of person.links||[])if(!safeUrl(l.url))throw Error('Nieprawidłowy link.');}
 if(collection==='sources')validateSharedPhoto(value);
 if(collection==='sources'&&value.visibility!==undefined&&!['family','admin'].includes(value.visibility))throw Error('Nieprawidłowa widoczność źródła.');
 if(collection==='sources'&&value.url&&!safeUrl(value.url))throw Error('Nieprawidłowy adres źródła.');
 if(collection==='relations'){validateUnion(value);if(!value.fromId||!value.toId||!['parent','spouse','sibling','cousin','secondCousin','uncle','relative'].includes(value.type))throw Error('Nieprawidłowe powiązanie.');if(value.parentRole!==undefined&&!['father','mother','unknown'].includes(value.parentRole))throw Error('Nieprawidłowa rola rodzica.');if(value.parentage!==undefined&&!['birth','adoptive','unspecified'].includes(value.parentage))throw Error('Nieprawidłowy rodzaj rodzicielstwa.');}
 if(collection==='reviews'&&typeof value.title!=='string')throw Error('Nieprawidłowe ustalenie.');
 return {id,payload,bytes:byteLength(payload)};
}
export function snapshotRecords(data){return COLLECTIONS.flatMap(c=>data[c].map(value=>({collection:c,...validateRecord(c,value)})));}
export function fromRows(metadata,rows){const data={...JSON.parse(metadata),schemaVersion:1,changes:[],trash:[],log:[],retiredIds:{},pendingRelations:[],...JSON.parse(metadata)};for(const c of COLLECTIONS)data[c]=[];for(const r of rows)if(COLLECTIONS.includes(r.collection))data[r.collection].push(JSON.parse(r.payload));return validateImport(data);}
export function validateReferences(data){
 const d=validateImport(data);for(const [id,pos] of Object.entries(d.sharedPositions||{}))if(!/^[A-Z][A-Za-z0-9_-]{0,63}$/.test(id)||!pos||!Number.isFinite(pos.x)||Math.abs(pos.x)>30000||(pos.locked!==undefined&&typeof pos.locked!=='boolean'))throw Error('Nieprawidłowy układ kart.');const sources=new Set(d.sources.map(s=>s.id)),people=new Set([...d.people.map(p=>p.id),...d.trash.map(t=>t.person.id)]);
 for(const p of d.people)for(const id of p.sources||[])if(!sources.has(id))throw Error('Brak źródła '+id+'.');
 for(const r of d.relations)for(const id of r.sources||[])if(!sources.has(id))throw Error('Brak źródła '+id+'.');
 for(const q of d.reviews){for(const id of q.sourceIds||[])if(!sources.has(id))throw Error('Brak źródła '+id+'.');for(const id of q.people||[])if(!people.has(id))throw Error('Ustalenie wskazuje nieistniejącą osobę '+id+'.');}
 validateResearchReferences(d,sources,people);return d;
}
export function diffSnapshots(base,next){
 const operations=[];
 for(const c of COLLECTIONS){const a=new Map(base[c].map(v=>[recordId(c,v),v])),b=new Map(next[c].map(v=>[recordId(c,v),v]));for(const [id,value] of b)if(!jsonEqual(a.get(id),value))operations.push({collection:c,id,value});for(const id of a.keys())if(!b.has(id))operations.push({collection:c,id,remove:true});}
 const meta=snapshotMetadata(next),metadata=!jsonEqual(meta,snapshotMetadata(base))?meta:null;
 return {operations,metadata};
}
// Validated snapshots contain plain JSON. Compare fields rather than allocating
// two serialized photographs, and ignore object-key order while preserving array order.
export function jsonEqual(a,b){const stack=[[a,b]];while(stack.length){const [left,right]=stack.pop();if(left===right)continue;if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)!==Array.isArray(right))return false;const keys=Object.keys(left);if(keys.length!==Object.keys(right).length)return false;for(const key of keys){if(!Object.hasOwn(right,key))return false;stack.push([left[key],right[key]]);}}return true;}
export function applyPatch(base,{operations,metadata}){const out=clone(base);if(metadata!==undefined&&metadata!==null)Object.assign(out,validateMetadata(metadata));for(const op of operations){if(!COLLECTIONS.includes(op.collection))throw Error('Nieprawidłowa kolekcja.');const list=out[op.collection],at=list.findIndex(v=>recordId(op.collection,v)===op.id);if(op.remove){if(at>=0)list.splice(at,1);}else if(at>=0)list[at]=clone(op.value);else list.push(clone(op.value));}return out;}
export function utcBackupInfo(time=Date.now()){const stamp=typeof time==='number'?time:new Date(time).getTime();if(!Number.isFinite(stamp))throw Error('Nieprawidłowa data kopii.');const days=Math.floor(stamp/86400000);return {day:new Date(days*86400000).toISOString().slice(0,10),slot:((days%7)+7)%7,cutoff:new Date((days-6)*86400000).toISOString().slice(0,10)};}
