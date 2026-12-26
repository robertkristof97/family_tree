// Facts and events are nested in a person record: existing D1 entities, backups and IDs remain valid.
export const FACT_FIELDS={name:'Imię i nazwisko',maiden:'Nazwisko panieńskie',birth:'Urodzenie',death:'Śmierć',place:'Miejscowość'};
export const EVENT_TYPES={birth:'Urodzenie',death:'Śmierć',baptism:'Chrzest',marriage:'Ślub',divorce:'Rozwód',burial:'Pochówek',residence:'Zamieszkanie',occupation:'Zawód',immigration:'Przyjazd',emigration:'Wyjazd',adoption:'Adopcja',other:'Inne wydarzenie'};
const statuses=new Set(['reported','inferred','tentative','unknown','candidate','verified']);
const idPattern=/^[A-Z][A-Za-z0-9_-]{0,63}$/;
const copy=v=>JSON.parse(JSON.stringify(v));
export function validatePersonResearch(p){
 for(const [key,limit] of [['events',300],['factClaims',300]]){
  if(p[key]===undefined)continue;
  if(!Array.isArray(p[key])||p[key].length>limit)throw Error('Nieprawidłowe '+key+' osoby '+p.id+'.');
  const ids=new Set();
  for(const r of p[key]){
   if(!r||!idPattern.test(r.id)||ids.has(r.id)||!statuses.has(r.status))throw Error('Nieprawidłowy identyfikator lub status ustalenia osoby '+p.id+'.');ids.add(r.id);
   if(key==='factClaims'&&(!FACT_FIELDS[r.field]||typeof r.value!=='string'||!r.value.trim()||r.value.length>(r.field==='name'?160:2000)))throw Error('Nieprawidłowa wersja danych osoby '+p.id+'.');
   if(key==='events'&&(!EVENT_TYPES[r.type]||!Array.isArray(r.participantIds)||r.participantIds.some(id=>!idPattern.test(id))||r.participantIds.length>40))throw Error('Nieprawidłowe wydarzenie osoby '+p.id+'.');
   for(const field of key==='events'?['title','date','place','notes']:['note'])if(r[field]!==undefined&&(typeof r[field]!=='string'||r[field].length>20000))throw Error('Nieprawidłowy opis ustalenia.');
   if(key==='factClaims'&&r.historical!==undefined&&typeof r.historical!=='boolean')throw Error('Nieprawidłowy status archiwalnej wersji.');
   if(!Array.isArray(r.citations)||r.citations.length>100)throw Error('Nieprawidłowe przypisy osoby '+p.id+'.');
   for(const c of r.citations){if(!c||!idPattern.test(c.sourceId))throw Error('Wybierz istniejące źródło przypisu.');for(const field of ['page','text','note'])if(c[field]!==undefined&&(typeof c[field]!=='string'||c[field].length>20000))throw Error('Nieprawidłowy opis przypisu.');}
  }
 }
 return p;
}
export function validateResearchReferences(data,sources,people){
 for(const p of [...data.people,...data.trash.map(t=>t.person)]){
  validatePersonResearch(p);
  for(const r of [...(p.events||[]),...(p.factClaims||[])]){
   for(const c of r.citations)if(!sources.has(c.sourceId))throw Error('Brak źródła przypisu '+c.sourceId+'.');
   for(const id of r.participantIds||[])if(!people.has(id))throw Error('Wydarzenie wskazuje nieistniejącą osobę '+id+'.');
  }
 }
}
export function recordId(p,key,prefix){const ids=new Set((p[key]||[]).map(r=>r.id));let n=1;while(ids.has(prefix+String(n).padStart(3,'0')))n++;return prefix+String(n).padStart(3,'0');}
export function preservePreviousFacts(updated,old){
 for(const field of Object.keys(FACT_FIELDS))if(old?.[field]&&updated[field]!==old[field]&&!(updated.factClaims||[]).some(c=>c.field===field&&c.value===old[field])){
  updated.factClaims??=[];const previous=(old.factClaims||[]).find(c=>c.field===field&&c.value===old[field]);updated.factClaims.push(previous?{...copy(previous),id:recordId(updated,'factClaims','C')}:{id:recordId(updated,'factClaims','C'),field,value:old[field],status:'unknown',historical:true,note:'Wartość wcześniej wyświetlana w drzewie. Źródło tego faktu nie zostało przypisane osobno.',citations:[]});
 }
 return updated;
}
export function saveClaim(data,personId,values,{preferred=false}={}){
 const p=data.people.find(p=>p.id===personId);if(!p)throw Error('Brak osoby.');
 const claim={...copy(values),id:values.id||recordId(p,'factClaims','C')};const probe=copy(p);probe.factClaims=(probe.factClaims||[]).filter(c=>c.id!==claim.id).concat(claim);validatePersonResearch(probe);
 if(preferred){probe[claim.field]=claim.value;preservePreviousFacts(probe,p);validatePersonResearch(probe);}
 p.factClaims=probe.factClaims;if(preferred)p[claim.field]=claim.value;return claim;
}
export function preferClaim(data,personId,claimId){const p=data.people.find(p=>p.id===personId),c=p?.factClaims?.find(c=>c.id===claimId);if(!c)throw Error('Brak wersji danych.');return saveClaim(data,personId,{...c,historical:false},{preferred:true});}
export function saveEvent(data,personId,values){const p=data.people.find(p=>p.id===personId);if(!p)throw Error('Brak osoby.');const e={...copy(values),id:values.id||recordId(p,'events','E'),participantIds:[...new Set(values.participantIds||[])].filter(id=>id!==personId)};const probe={...p,events:(p.events||[]).filter(x=>x.id!==e.id).concat(e)};validatePersonResearch(probe);p.events=probe.events;return e;}
export function dateOrder(raw=''){
 const s=String(raw).trim();let m;
 if((m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/)))return {year:+m[1],key:+m[1]*10000+(+m[2])*100+(+m[3]),precision:'exact'};
 if((m=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)))return {year:+m[3],key:+m[3]*10000+(+m[2])*100+(+m[1]),precision:'exact'};
 if(/^\d{4}$/.test(s))return {year:+s,key:+s*10000,precision:'year'};
 // Approximate/ranged dates remain unpositioned. No artificial year or birthday.
 return {year:null,key:Infinity,precision:s?'uncertain':'unknown'};
}
export function timelineEntries(data,personIds){
 const visible=new Set(personIds),entries=[];
 for(const p of data.people){
  if(visible.has(p.id))for(const field of ['birth','death'])if(p[field]&&!(p.events||[]).some(e=>e.type===field&&e.date===p[field])){
   const claims=(p.factClaims||[]).filter(c=>c.field===field&&c.value===p[field]);
   entries.push({id:p.id+':'+field,ownerId:p.id,type:field,title:EVENT_TYPES[field],date:p[field],place:'',notes:'Wartość wyświetlana w drzewie',citations:claims.flatMap(c=>c.citations),status:claims[0]?.status||'unknown',primary:true,participantIds:[],...dateOrder(p[field])});
  }
  for(const e of p.events||[])if(visible.has(p.id)||(e.participantIds||[]).some(id=>visible.has(id)))entries.push({...copy(e),id:p.id+':'+e.id,eventId:e.id,ownerId:p.id,...dateOrder(e.date)});
 }
 return entries.sort((a,b)=>a.key-b.key||String(a.date).localeCompare(String(b.date),'pl')||a.ownerId.localeCompare(b.ownerId));
}

export function isHistoricalClaim(c){return c.historical===true||c.historical===undefined&&String(c.note||'').startsWith('Wartość wcześniej wyświetlana w drzewie.');}
