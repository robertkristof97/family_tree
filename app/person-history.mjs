// Bounded field history intentionally excludes photos, notes and evidence arrays.
export const HISTORY_FIELDS=Object.freeze({name:'Imię i nazwisko',maiden:'Nazwisko rodowe',birth:'Urodzenie',death:'Śmierć',place:'Miejscowość',gender:'Płeć',living:'Status życia',status:'Wiarygodność wpisu',evidence:'Wersje danych i przypisy'});
const text=v=>String(v??'');
const canonical=v=>Array.isArray(v)?v.map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export function personChanges(before,after,ids){
 const old=new Map(before.people.map(p=>[p.id,p])),next=new Map(after.people.map(p=>[p.id,p])),result=[];
 for(const id of new Set(ids)){const a=old.get(id),b=next.get(id);if(!a||!b)continue;
  for(const field of Object.keys(HISTORY_FIELDS).filter(f=>f!=='evidence')){const from=text(a[field]),to=text(b[field]);if(from===to)continue;const restorable=from.length<=4000&&to.length<=4000&&(field!=='name'||Boolean(from.trim()));result.push({personId:id,field,before:from.slice(0,4000),after:to.slice(0,4000),restorable});}
  if(JSON.stringify(canonical(a.factClaims||[]))!==JSON.stringify(canonical(b.factClaims||[]))){const label=p=>`${(p.factClaims||[]).length} wersji · ${(p.factClaims||[]).filter(c=>c.status==='verified').length} oznaczonych jako potwierdzone · ${(p.factClaims||[]).reduce((n,c)=>n+(c.citations||[]).length,0)} przypisów`;result.push({personId:id,field:'evidence',before:label(a),after:label(b),restorable:false});}
 }return result;
}
export function auditPayload(summary,changes=[]){

 const kept=[];let omitted=0;for(const c of changes){if(new TextEncoder().encode(JSON.stringify([...kept,c])).length>24*1024){omitted++;continue;}kept.push(c);}
 return 'KRONIKA-FIELD-HISTORY-V2:'+JSON.stringify({v:2,summary:String(summary||'Zmiana drzewa').slice(0,280),personChanges:kept,omitted});
}
export function parseAudit(value){try{const raw=String(value||''),prefix='KRONIKA-FIELD-HISTORY-V2:';if(!raw.startsWith(prefix))throw Error('Legacy summary');const v=JSON.parse(raw.slice(prefix.length));if(v?.v===2&&Array.isArray(v.personChanges))return {...v,personChanges:v.personChanges.filter(c=>c&&typeof c.personId==='string'&&Object.hasOwn(HISTORY_FIELDS,c.field)&&typeof c.before==='string'&&typeof c.after==='string'&&typeof c.restorable==='boolean')};}catch{}return {summary:String(value||''),personChanges:[],omitted:0};}
export function historyEntries(rows,personId){return rows.flatMap(row=>parseAudit(row.summary).personChanges.filter(c=>c.personId===personId&&Object.hasOwn(HISTORY_FIELDS,c.field)).map(c=>({...c,operation:row.operation,revision:row.revision,actor:row.actor,at:row.at})));}
