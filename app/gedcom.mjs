// Interchange: common GEDCOM 5.5.1 / 7 records. Export is UTF-8 5.5.1.
// Reference: https://gedcom.io/specifications/ged551.pdf (DATE, FAM, SOUR/PAGE/DATA/TEXT).
import {clone,nextId,addRelation,validateImport,safeUrl} from './model.mjs';
import {validateReferences,snapshotRecords,byteLength,MAX_TREE_BYTES} from './shared-core.mjs';
import {FACT_FIELDS,EVENT_TYPES,recordId} from './research-records.mjs';
const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const eventTags={BIRT:'birth',DEAT:'death',BAPM:'baptism',CHR:'baptism',CHRA:'baptism',BURI:'burial',CREM:'burial',RESI:'residence',OCCU:'occupation',IMMI:'immigration',EMIG:'emigration',ADOP:'adoption',EVEN:'other',MARR:'marriage',DIV:'divorce'};
function validDay(day,month,year){return month>=1&&month<=12&&day>=1&&day<=[31,year%400===0||year%4===0&&year%100!==0?29:28,31,30,31,30,31,31,30,31,30,31][month-1];}
const statusSet=new Set(['reported','inferred','tentative','unknown','candidate','verified']);
const empty=()=>({schemaVersion:1,people:[],relations:[],sources:[],reviews:[],trash:[],log:[],changes:[],retiredIds:{},pendingRelations:[]});
const first=(n,tag)=>n?.children.find(c=>c.tag===tag),all=(n,tag)=>n?.children.filter(c=>c.tag===tag)||[];
function joined(n){if(!n)return '';let out=n.value;for(const c of n.children)if(c.tag==='CONT')out+='\n'+joined(c);else if(c.tag==='CONC')out+=joined(c);return out;}
function value(n){return joined(n).replace(/@@/g,'@');}
const val=(n,t)=>value(first(n,t));
function json(n){try{return JSON.parse(value(n));}catch{throw Error('Nieprawidłowe rozszerzenie Kroniki w wierszu '+n?.line+'.');}}
export function fromGedcomDate(raw){
 raw=String(raw||'').trim();const m=raw.match(/^(\d{1,2}) ([A-Z]{3}) (\d{4})$/i);if(m&&months.includes(m[2].toUpperCase())&&validDay(+m[1],months.indexOf(m[2].toUpperCase())+1,+m[3]))return m[1].padStart(2,'0')+'.'+String(months.indexOf(m[2].toUpperCase())+1).padStart(2,'0')+'.'+m[3];
 if(/^\d{4}$/.test(raw))return raw;
 if(raw.startsWith('(')&&raw.endsWith(')'))return raw.slice(1,-1);
 // Qualifiers, other calendars, month-only and ranges stay verbatim.
 return raw;
}
export function toGedcomDate(raw){
 raw=String(raw||'').trim();let m;if((m=raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/))&&validDay(+m[1],+m[2],+m[3]))return +m[1]+' '+months[+m[2]-1]+' '+m[3];
 if((m=raw.match(/^(\d{4})-(\d{2})-(\d{2})$/))&&validDay(+m[3],+m[2],+m[1]))return +m[3]+' '+months[+m[2]-1]+' '+m[1];
 if(/^\d{4}$/.test(raw)||/^(?:(?:ABT|CAL|EST|BEF|AFT|BET|FROM|TO|INT) )?[\dA-Z ()]+$/.test(raw)&&/\d{4}/.test(raw))return raw;
 return raw?'('+raw+')':'';
}
function tree(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>8*1024*1024)throw Error('GEDCOM przekracza 8 MB.');
 const rows=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);if(rows.length>150000)throw Error('Zbyt wiele wierszy w pliku GEDCOM.');
 const roots=[],stack=[],xrefs=new Set();
 for(let i=0;i<rows.length;i++){
  if(!rows[i].trim())continue;const m=rows[i].match(/^(\d+) (?:(@[^@\s]+@) )?([A-Za-z0-9_]+)(?: (.*))?$/);if(!m)throw Error('Nieprawidłowy wiersz GEDCOM: '+(i+1)+'.');
  const level=+m[1];if(level>32||level>stack.length)throw Error('Nieprawidłowy poziom w wierszu '+(i+1)+'.');
  const n={level,xref:m[2]||'',tag:m[3].toUpperCase(),value:m[4]||'',children:[],line:i+1,raw:rows[i]};
  if(n.xref){if(xrefs.has(n.xref))throw Error('Powtórzony identyfikator '+n.xref+'.');xrefs.add(n.xref);}
  if(!level)roots.push(n);else stack[level-1].children.push(n);stack.length=level;stack.push(n);
 }
 if(roots[0]?.tag!=='HEAD'||roots.at(-1)?.tag!=='TRLR')throw Error('Plik musi zawierać HEAD na początku i TRLR na końcu.');return roots;
}
function rawNode(n){return [n.raw,...n.children.flatMap(rawNode)];}
export function parseGedcom(text,{fileName='drzewo.ged'}={}){
 const roots=tree(text),header=roots[0],version=val(first(header,'GEDC'),'VERS'),encoding=val(header,'CHAR').toUpperCase();
 if(!/^(5\.5(?:\.1)?|7(?:\.\d+)*)$/.test(version))throw Error('Obsługujemy GEDCOM 5.5 / 5.5.1 oraz podstawowe rekordy wersji 7.');
 if(encoding&&!['UTF-8','UNICODE','ASCII'].includes(encoding))throw Error('Kodowanie '+encoding+' wymaga konwersji do UTF-8 przed importem. Polskie znaki nie mogą zostać zgadnięte.');
 const snapshot=empty(),warnings=[],unsupported=new Map(),peopleMap=new Map(),sourceMap=new Map(),rootById=new Map(roots.filter(n=>n.xref).map(n=>[n.xref,n]));
 const warn=s=>{if(warnings.length<300)warnings.push(s);};
 const source=(n,title=null)=>{const id=nextId(snapshot,'S');let s={id,title:title||val(n,'TITL')||'Źródło z GEDCOM '+(n?.xref||''),url:safeUrl(val(n,'WWW')||val(n,'_URL')),kind:'Import GEDCOM — źródło nieobejrzane',summary:[val(n,'AUTH'),val(n,'PUBL'),all(n,'TEXT').map(value).join('\n'),all(n,'NOTE').map(value).join('\n')].filter(Boolean).join('\n'),access:'Treść źródła nie została zweryfikowana przy imporcie.',reviewed:'',gedcom:{fileName,xref:n?.xref||'',original:n?rawNode(n).join('\n'):''}};
  const extension=first(n,'_KRONIKA_SOURCE');if(extension){const original=json(extension);s={...original,id,url:safeUrl(original.url)||''};}snapshot.sources.push(s);if(n?.xref)sourceMap.set(n.xref,id);return id;};
 for(const n of roots.filter(n=>n.tag==='SOUR'))source(n);
 const provenance=source(null,'Plik GEDCOM: '+fileName);snapshot.sources.at(-1).summary='Import danych z pliku '+fileName+'. Jest to pochodzenie danych, a nie dowód poszczególnych dat ani relacji.';
 function citations(n){return all(n,'SOUR').map(c=>{const pointer=value(c);let id;if(/^@[^@\s]+@$/.test(pointer)){id=sourceMap.get(pointer);if(!id)throw Error('Brak źródła '+pointer+' wskazanego w wierszu '+c.line+'.');}else id=source(null,pointer||'Źródło bez tytułu');return {sourceId:id,page:val(c,'PAGE'),text:val(first(c,'DATA'),'TEXT')||val(c,'TEXT'),note:[...all(c,'NOTE').map(value),val(c,'QUAY')?'Ocena źródła w GEDCOM (QUAY): '+val(c,'QUAY'):''].filter(Boolean).join('\n')};});}
 function notes(n){return all(n,'NOTE').map(c=>{const v=value(c);return /^@[^@\s]+@$/.test(v)?value(rootById.get(v))||v:v;}).join('\n');}
 function unknown(n,known){const leftover=n.children.filter(c=>!known.has(c.tag));for(const c of leftover)unsupported.set(c.tag,(unsupported.get(c.tag)||0)+1);return leftover.flatMap(rawNode).join('\n');}
 for(const n of roots.filter(n=>n.tag==='INDI')){
  if(!n.xref)throw Error('Osoba INDI w wierszu '+n.line+' nie ma identyfikatora.');
  const id=nextId(snapshot,'P'),names=all(n,'NAME'),primary=names[0],displayName=value(primary).replace(/\//g,'').replace(/\s+/g,' ').trim()||[val(primary,'GIVN'),val(primary,'SURN')].filter(Boolean).join(' ')||'Osoba nieustalona '+n.xref;
  const p={id,name:displayName,gender:({M:'male',F:'female',X:'other'})[val(n,'SEX')]||'unknown',maiden:val(n,'_MAIDEN')||'',birth:'',death:'',place:'',notes:notes(n),role:'',branch:'other',status:'unknown',living:first(n,'DEAT')?'deceased':'unknown',photo:'',sources:[provenance,...citations(n).map(c=>c.sourceId)],links:[],x:0,y:0,events:[],factClaims:[],gedcom:{fileName,xref:n.xref,originalId:val(n,'_KRONIKA_ID'),sex:val(n,'SEX'),preserved:unknown(n,new Set(['NAME','SEX','BIRT','DEAT','BAPM','CHR','CHRA','BURI','CREM','RESI','OCCU','IMMI','EMIG','ADOP','EVEN','NOTE','SOUR','FAMC','FAMS','OBJE','_MAIDEN','_KRONIKA_ID','_KRONIKA_RESEARCH']))}};
  snapshot.people.push(p);peopleMap.set(n.xref,id);
  const claim=(field,v,cs=[],note='')=>{if(v)p.factClaims.push({id:recordId(p,'factClaims','C'),field,value:v,status:'unknown',note,citations:cs});};
  claim('name',p.name,citations(primary));if(val(primary,'TYPE').toLowerCase()==='birth'&&!p.maiden){p.maiden=val(primary,'SURN')||value(primary).split('/')[1]||'';claim('maiden',p.maiden,citations(primary),'Nazwisko z NAME.TYPE birth.');}for(const name of names.slice(1)){const v=value(name).replace(/\//g,'').trim();if(val(name,'TYPE').toLowerCase()==='birth'){const maiden=val(name,'SURN')||value(name).split('/')[1]||'';if(maiden&&!p.maiden)p.maiden=maiden;claim('maiden',maiden,citations(name),'Nazwisko z NAME.TYPE birth.');}else claim('name',v,citations(name),'Inna wersja imienia i nazwiska w pliku.');}
  for(const e of n.children.filter(c=>eventTags[c.tag])){
   const dateNode=first(e,'DATE'),date=val(e,'_KRONIKA_DATE')||fromGedcomDate(value(dateNode)||val(dateNode,'PHRASE')),type=eventTags[e.tag],cs=citations(e),place=val(e,'PLAC');
   p.events.push({id:recordId(p,'events','E'),type,title:val(e,'TYPE')||EVENT_TYPES[type],date,place,notes:[notes(e),!['','Y'].includes(value(e))?value(e):''].filter(Boolean).join('\n'),status:'unknown',citations:cs,participantIds:[],gedcomTag:e.tag});
   if(['birth','death'].includes(type)){if(!p[type])p[type]=date;claim(type,date,cs,'Wersja z rekordu '+e.tag+'; źródło nie zostało obejrzane.');}
   // A birth place remains attached to the birth event, never conflated with current residence.
  }
  const media=all(n,'OBJE').flatMap(o=>{const target=rootById.get(value(o))||o;return all(target,'FILE').map(value);});if(media.length){p.gedcom.media=media;warn(p.name+': odwołania do '+media.length+' plików mediów. Fotografie nie są pobierane automatycznie.');}
  const extension=first(n,'_KRONIKA_RESEARCH');if(extension){const saved=json(extension);const remapC=cs=>(cs||[]).map(c=>({...c,sourceId:sourceMap.get(c.sourceId)||c.sourceId}));
   for(const field of ['name','gender','maiden','birth','death','place','role','branch','living','notes'])if(typeof saved[field]==='string')p[field]=saved[field];if(statusSet.has(saved.status))p.status=saved.status;
   if(saved.gedcom&&typeof saved.gedcom==='object')p.gedcom={...saved.gedcom,lastImportedFile:fileName,xref:n.xref,originalId:val(n,'_KRONIKA_ID')};
   if(saved.events)p.events=saved.events.map(e=>({...e,citations:remapC(e.citations)}));if(saved.factClaims)p.factClaims=saved.factClaims.map(c=>({...c,citations:remapC(c.citations)}));
   p._participantsArePointers=true;
  }
 }
 if(!snapshot.people.length)throw Error('Plik nie zawiera osób INDI.');
 const personRef=(ptr,line)=>{const id=peopleMap.get(ptr);if(!id)throw Error('Brak osoby '+ptr+' wskazanej w wierszu '+line+'.');return id;};
 for(const p of snapshot.people)if(p._participantsArePointers){for(const e of p.events)e.participantIds=(e.participantIds||[]).map(ptr=>personRef(ptr,0));delete p._participantsArePointers;}
 const extensionRelations=all(header,'_KRONIKA_RELATION');
 if(extensionRelations.length){for(const n of extensionRelations){const rel=json(n);addRelation(snapshot,{...rel,id:nextId(snapshot,'R'),fromId:personRef(rel.fromId,n.line),toId:personRef(rel.toId,n.line),sources:(rel.sources||[]).map(ptr=>sourceMap.get(ptr)||ptr)});}}
 for(const f of roots.filter(n=>n.tag==='FAM')){
  const husb=val(f,'HUSB'),wife=val(f,'WIFE'),parentPointers=[husb,wife].filter(Boolean),parents=parentPointers.map(ptr=>personRef(ptr,f.line)),children=all(f,'CHIL').map(c=>personRef(value(c),c.line));
  if(!extensionRelations.length){
   for(const child of children)for(const [i,ptr] of parentPointers.entries()){
    const individual=rootById.get([...peopleMap].find(([,id])=>id===child)[0]),fc=all(individual,'FAMC').find(c=>value(c)===f.xref),pedi=val(fc,'PEDI').toLowerCase(),adoption=all(individual,'ADOP').find(e=>val(e,'FAMC')===f.xref),adoptedBy=val(first(adoption,'FAMC'),'ADOP');
    const parentage=adoption&&(['BOTH',''].includes(adoptedBy)||adoptedBy===(ptr===husb?'HUSB':'WIFE'))?'adoptive':pedi==='adopted'&&!adoption?'adoptive':pedi==='birth'?'birth':'unspecified';
    addRelation(snapshot,{fromId:parents[i],toId:child,type:'parent',parentRole:ptr===husb?'father':'mother',parentage,status:'unknown',sources:[...citations(fc),...citations(f)].map(c=>c.sourceId),note:'Import rodziny '+f.xref+(notes(f)?'; '+notes(f):'')+(pedi&&!['birth','adopted'].includes(pedi)?'; PEDI '+pedi+' — rodzaj rodzicielstwa do sprawdzenia.':'')});
   }
   if(parents.length===2&&(first(f,'MARR')||first(f,'DIV'))){const divorce=first(f,'DIV'),event=divorce||first(f,'MARR');addRelation(snapshot,{fromId:parents[0],toId:parents[1],type:'spouse',unionStatus:divorce?'divorced':'married',unionDate:fromGedcomDate(val(event,'DATE')||val(first(event,'DATE'),'PHRASE')),status:'unknown',sources:citations(event).map(c=>c.sourceId),note:(divorce?'Rozwód':'Małżeństwo')+' zapisane w rekordzie '+f.xref+'.'});}
   else if(parents.length===2)warn('Rodzina '+f.xref+': zapisano rodziców, ale nie dodano małżeństwa bez tagu MARR.');
  }
  if(!extensionRelations.length&&parents.length)for(const e of f.children.filter(e=>['MARR','DIV','RESI','EVEN'].includes(e.tag))){const p=snapshot.people.find(p=>p.id===parents[0]);p.events.push({id:recordId(p,'events','E'),type:eventTags[e.tag],title:val(e,'TYPE')||EVENT_TYPES[eventTags[e.tag]],date:fromGedcomDate(val(e,'DATE')||val(first(e,'DATE'),'PHRASE')),place:val(e,'PLAC'),notes:notes(e),status:'unknown',participantIds:parents.slice(1),citations:citations(e)});}
  const extras=unknown(f,new Set(['HUSB','WIFE','CHIL','MARR','DIV','RESI','EVEN','NOTE','SOUR']));if(extras&&parents.length)snapshot.people.find(p=>p.id===parents[0]).gedcom.preserved+='\n'+extras;
 }
 for(const tag of ['FAMC','FAMS'])for(const n of roots.filter(n=>n.tag==='INDI'))for(const pointer of all(n,tag))if(rootById.get(value(pointer))?.tag!=='FAM')throw Error('Brak rodziny '+value(pointer)+' w wierszu '+pointer.line+'.');
 for(const n of roots.filter(n=>!['HEAD','TRLR','INDI','FAM','SOUR','SUBM','NOTE','SNOTE','OBJE','REPO'].includes(n.tag)))unsupported.set(n.tag,(unsupported.get(n.tag)||0)+1);
 if(unsupported.size)warn('Inne tagi zachowano w metadanych tam, gdzie należą do osoby/rodziny. Nie są automatycznie interpretowane: '+[...unsupported].map(([t,n])=>t+' ('+n+')').join(', ')+'. Oryginalny plik należy zachować.');
 if(snapshot.people.length>2000||snapshot.sources.length>5000)throw Error('Plik przekracza limit 2000 osób lub 5000 źródeł.');
 snapshot.log.push({date:new Date().toISOString().slice(0,10),text:'Import GEDCOM '+version+': '+fileName+'. Dane nie zostały zweryfikowane.'});
 return {snapshot:validateReferences(snapshot),version,warnings,unsupported:[...unsupported],fileName};
}
export function planGedcomImport(base,parsed,mapping={}){
 const out=clone(base),sourceMap=new Map(),personMap=new Map(),stats={added:0,linked:0,relations:0,claims:0,events:0},warnings=[];
 for(const s of parsed.snapshot.sources){const id=nextId(out,'S');sourceMap.set(s.id,id);out.sources.push({...clone(s),id});}
 for(const p of parsed.snapshot.people){const target=mapping[p.id];if(target){if(!out.people.some(x=>x.id===target))throw Error('Wybrana osoba już nie istnieje.');personMap.set(p.id,target);stats.linked++;}else{const id=nextId(out,'P');personMap.set(p.id,id);out.people.push({...clone(p),id,sources:[],events:[],factClaims:[]});stats.added++;}}
 const citations=cs=>cs.map(c=>({...c,sourceId:sourceMap.get(c.sourceId)}));
 for(const imported of parsed.snapshot.people){const p=out.people.find(p=>p.id===personMap.get(imported.id)),linked=Boolean(mapping[imported.id]);p.sources=[...new Set([...(p.sources||[]),...imported.sources.map(id=>sourceMap.get(id))])];p.factClaims??=[];p.events??=[];
  const claims=clone(imported.factClaims||[]);if(linked)for(const field of Object.keys(FACT_FIELDS))if(imported[field]&&!claims.some(c=>c.field===field&&c.value===imported[field]))claims.push({field,value:imported[field],status:'unknown',note:'Wersja z importowanego GEDCOM. Bieżąca wartość pozostaje bez zmian.',citations:[]});
  for(const c of claims){p.factClaims.push({...c,id:recordId(p,'factClaims','C'),citations:citations(c.citations)});stats.claims++;}
  for(const e of imported.events||[]){p.events.push({...clone(e),id:recordId(p,'events','E'),participantIds:[...new Set(e.participantIds.map(id=>personMap.get(id)))].filter(id=>id!==p.id),citations:citations(e.citations)});stats.events++;}
 }
 for(const r of parsed.snapshot.relations){const fromId=personMap.get(r.fromId),toId=personMap.get(r.toId);if(fromId===toId)throw Error('Mapowanie osób tworzy powiązanie osoby z samą sobą. Zmień dopasowania.');const sources=r.sources.map(id=>sourceMap.get(id)),existing=out.relations.find(x=>x.type===r.type&&((x.fromId===fromId&&x.toId===toId)||(['spouse','sibling','relative'].includes(r.type)&&x.fromId===toId&&x.toId===fromId)));
  if(existing){warnings.push('Istniejące powiązanie '+existing.id+' zachowano bez zmiany statusu i rodzicielstwa.');continue;}
  addRelation(out,{...clone(r),id:nextId(out,'R'),fromId,toId,sources});stats.relations++;
 }
 out.log.push(...clone(parsed.snapshot.log));out.changes.push({at:new Date().toISOString(),description:'Wczytano GEDCOM '+parsed.fileName+': '+stats.added+' nowych osób, '+stats.linked+' świadomie połączonych wpisów.'});
 const validated=validateReferences(out);snapshotRecords(validated);if(byteLength(JSON.stringify(validated))>MAX_TREE_BYTES)throw Error('Drzewo po imporcie przekracza 24 MB.');return {data:validated,stats,warnings};
}
export function exportGedcom(data,{personIds=data.people.map(p=>p.id),createdAt=new Date()}={}){
 const scope=new Set(personIds),people=data.people.filter(p=>scope.has(p.id)),refs=new Map(people.map((p,i)=>[p.id,'@I'+(i+1)+'@'])),sourceRefs=new Map(data.sources.map((s,i)=>[s.id,'@S'+(i+1)+'@'])),lines=[],families=[],warnings=[];
 const write=(level,tag,text='')=>{const chunks=String(text).replace(/@/g,'@@').split(/\r\n|\n|\r/);for(const [i,chunk] of chunks.entries()){const points=[...chunk],pieces=[];while(points.length)pieces.push(points.splice(0,100).join(''));if(!pieces.length)pieces.push('');pieces.forEach((part,j)=>lines.push((i||j?level+1:level)+' '+(j?'CONC':i?'CONT':tag)+(part?' '+part:'')));}};
 const pointer=(level,tag,ref)=>lines.push(level+' '+tag+' '+ref);
 const cite=(level,cs)=>{for(const c of cs||[])if(sourceRefs.has(c.sourceId)){pointer(level,'SOUR',sourceRefs.get(c.sourceId));if(c.page)write(level+1,'PAGE',c.page);if(c.text){write(level+1,'DATA');write(level+2,'TEXT',c.text);}if(c.note)write(level+1,'NOTE',c.note);}};
 const event=(level,tag,e)=>{write(level,tag);if(e.date){write(level+1,'DATE',toGedcomDate(e.date));write(level+1,'_KRONIKA_DATE',e.date);}if(e.place)write(level+1,'PLAC',e.place);if(e.title&&tag==='EVEN')write(level+1,'TYPE',e.title);if(e.notes)write(level+1,'NOTE',e.notes);cite(level+1,e.citations);};
 lines.push('0 HEAD');write(1,'SOUR','KRONIKA_RODZINY');write(2,'NAME','Kronika rodziny');write(2,'VERS','2026.10');pointer(1,'SUBM','@SUB1@');write(1,'DATE',toGedcomDate(createdAt.toISOString().slice(0,10)));write(1,'GEDC');write(2,'VERS','5.5.1');write(2,'FORM','LINEAGE-LINKED');write(1,'CHAR','UTF-8');write(1,'LANG','Polish');
 for(const r of data.relations.filter(r=>scope.has(r.fromId)&&scope.has(r.toId)))write(1,'_KRONIKA_RELATION',JSON.stringify({...r,fromId:refs.get(r.fromId),toId:refs.get(r.toId),sources:(r.sources||[]).map(id=>sourceRefs.get(id)).filter(Boolean)}));
 const familyMap=new Map();
 for(const child of people){const parentRels=data.relations.filter(r=>r.type==='parent'&&r.toId===child.id&&scope.has(r.fromId)),parents=[...new Set(parentRels.map(r=>r.fromId))];if(!parents.length)continue;
  // Separate every parent pair. Half siblings do not inherit a parent's other partner.
  const sets=parents.length<=2?[parents]:parents.map(id=>[id]);if(parents.length>2)warnings.push(child.name+': więcej niż dwoje rodziców, pokazanych w osobnych rodzinach. Szczegóły zapisano w rozszerzeniu.');
  for(const parentIds of sets){const key=parentIds.slice().sort().join('|');let f=familyMap.get(key);if(!f){f={key,parents:parentIds,children:[],relations:[]};familyMap.set(key,f);families.push(f);}f.children.push(child.id);f.relations.push(...parentRels.filter(r=>parentIds.includes(r.fromId)));}
 }
 for(const r of data.relations.filter(r=>r.type==='spouse'&&scope.has(r.fromId)&&scope.has(r.toId))){const key=[r.fromId,r.toId].sort().join('|');let f=familyMap.get(key);if(!f){f={key,parents:[r.fromId,r.toId],children:[],relations:[]};familyMap.set(key,f);families.push(f);}f.spouse=r;}
 families.forEach((f,i)=>{f.ref='@F'+(i+1)+'@';const roles=id=>f.relations.find(r=>r.fromId===id)?.parentRole;f.parents.sort((a,b)=>(roles(a)==='father'?-2:roles(a)==='mother'?2:0)-(roles(b)==='father'?-2:roles(b)==='mother'?2:0));});
 for(const p of people){lines.push('0 '+refs.get(p.id)+' INDI');write(1,'NAME',p.name);cite(2,(p.factClaims||[]).filter(c=>c.field==='name'&&c.value===p.name).flatMap(c=>c.citations));write(1,'_KRONIKA_ID',p.id);if(p.maiden)write(1,'_MAIDEN',p.maiden);if(p.gender==='male'||p.gender==='female')write(1,'SEX',p.gender==='male'?'M':'F');else if(p.gender||p.gedcom?.sex)write(1,'SEX','U');
  for(const type of ['birth','death']){const matching=(p.events||[]).find(e=>e.type===type&&e.date===p[type]);if(p[type]||type==='death'&&p.living==='deceased'){event(1,type==='birth'?'BIRT':'DEAT',{...(matching||{}),date:p[type],citations:[...(matching?.citations||[]),...(p.factClaims||[]).filter(c=>c.field===type&&c.value===p[type]).flatMap(c=>c.citations)]});}}
  for(const e of p.events||[])if(!['birth','death','marriage','divorce'].includes(e.type))event(1,Object.entries(eventTags).find(([,type])=>type===e.type)?.[0]||'EVEN',e);
  if(p.notes)write(1,'NOTE',p.notes);if(p.place)write(1,'NOTE','Miejscowość (rodzaj nieustalony): '+p.place);cite(1,(p.sources||[]).map(sourceId=>({sourceId})));
  for(const f of families){if(f.parents.includes(p.id))pointer(1,'FAMS',f.ref);if(f.children.includes(p.id)){pointer(1,'FAMC',f.ref);const kinds=f.relations.filter(r=>r.toId===p.id).map(r=>r.parentage);if(kinds.length&&kinds.every(k=>k==='adoptive'))write(2,'PEDI','adopted');else if(kinds.length&&kinds.every(k=>k==='birth'))write(2,'PEDI','birth');}}
  const research={...Object.fromEntries(['name','gender','maiden','birth','death','place','role','branch','status','living','notes'].map(k=>[k,k==='gender'?(p.gender||'unknown'):(p[k]||'')])),events:clone(p.events||[]),factClaims:clone(p.factClaims||[]),gedcom:clone(p.gedcom||{})};
  for(const r of [...research.events,...research.factClaims]){r.citations=r.citations.map(c=>({...c,sourceId:sourceRefs.get(c.sourceId)}));if(r.participantIds){const excluded=r.participantIds.filter(id=>!refs.has(id));if(excluded.length)warnings.push(p.name+': uczestnicy spoza zakresu pozostali wyłącznie w pełnej kopii JSON.');r.participantIds=r.participantIds.filter(id=>refs.has(id)).map(id=>refs.get(id));}}
  write(1,'_KRONIKA_RESEARCH',JSON.stringify(research));
 }
 for(const f of families){lines.push('0 '+f.ref+' FAM');f.parents.forEach((id,i)=>pointer(1,f.parents.length===1&&f.relations.some(r=>r.fromId===id&&r.parentRole==='mother')?'WIFE':i?'WIFE':'HUSB',refs.get(id)));f.children.forEach(id=>pointer(1,'CHIL',refs.get(id)));
  for(const r of [...f.relations,...(f.spouse?[f.spouse]:[])])write(1,'NOTE','Powiązanie '+r.id+' ('+r.status+'): '+(r.note||'')+(r.type==='parent'?'; rodzicielstwo: '+(r.parentage||'unspecified'):'') );
  if(f.spouse)write(1,'NOTE','Relacja partnerów / małżeństwo według Kroniki. Sam zapis partnerów nie ustala daty ślubu.');
  if(f.spouse&&['divorced','married'].includes(f.spouse.unionStatus)){const tag=f.spouse.unionStatus==='divorced'?'DIV':'MARR',hasEvent=people.some(p=>f.parents.includes(p.id)&&(p.events||[]).some(e=>e.type===(tag==='DIV'?'divorce':'marriage')&&e.participantIds?.length===1&&f.parents.includes(e.participantIds[0])));if(!hasEvent){write(1,tag,'Y');if(f.spouse.unionDate){write(2,'DATE',toGedcomDate(f.spouse.unionDate));write(2,'_KRONIKA_DATE',f.spouse.unionDate);}cite(2,(f.spouse.sources||[]).map(sourceId=>({sourceId})));}}
  for(const p of people.filter(p=>f.parents.includes(p.id)))for(const e of p.events||[])if(['marriage','divorce'].includes(e.type)&&e.participantIds.length===1&&f.parents.includes(e.participantIds[0]))event(1,e.type==='marriage'?'MARR':'DIV',e);
 }
 for(const s of data.sources){lines.push('0 '+sourceRefs.get(s.id)+' SOUR');write(1,'TITL',s.title);if(s.summary)write(1,'TEXT',s.summary);if(s.url)write(1,'_URL',s.url);write(1,'_KRONIKA_SOURCE',JSON.stringify(s));}
 lines.push('0 @SUB1@ SUBM');write(1,'NAME','Kronika rodziny');lines.push('0 TRLR');
 if(people.some(p=>p.photo))warnings.push('GEDCOM nie zawiera zdjęć osadzonych w aplikacji. Pełna kopia JSON zachowuje fotografie, układ i ustalenia.');
 return {text:lines.join('\r\n')+'\r\n',people:people.length,families:families.length,warnings:[...new Set(warnings)]};
}
