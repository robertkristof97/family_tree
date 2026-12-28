import {foldSearch,unknownIdentity} from './genealogy-quality.mjs';
import {describeDate} from './date-editor.mjs';
import {nextId} from './model.mjs';
export const duplicateKey=ids=>[...new Set(ids)].sort().join('|');
const normalized=value=>foldSearch(value).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
function identity(p){const parts=normalized(p.name).split(' '),first=parts[0],surname=parts.at(-1);if(parts.length<2||unknownIdentity(p)||!first||!surname)return null;const variants=new Set([normalized(p.name)]);if(p.maiden)variants.add([...parts.slice(0,-1),normalized(p.maiden)].join(' '));return {first,surname,variants};}
function year(date){return ['exact','year'].includes(date.mode)?date.value.slice(0,4):null;}
// Compare only dates with a known year; descriptions and partial dates are not contradictions.
function dateConflict(a,b){const x=describeDate(a),y=describeDate(b),aYear=year(x),bYear=year(y);return Boolean(aYear&&bYear&&(aYear!==bYear||(x.mode==='exact'&&y.mode==='exact'&&x.value!==y.value)));}
export function comparisonRelatives(data,id,type){
 const people=new Map(data.people.map(p=>[p.id,p])),result=new Map();
 for(const r of data.relations){let other;if(type==='parent'&&r.type==='parent'&&r.toId===id)other=r.fromId;else if(type==='child'&&r.type==='parent'&&r.fromId===id)other=r.toId;else if(type==='partner'&&r.type==='spouse'&&(r.fromId===id||r.toId===id))other=r.fromId===id?r.toId:r.fromId;if(!other||!people.has(other))continue;const uncertain=['tentative','candidate','unknown'].includes(r.status);if(!result.has(other))result.set(other,{person:people.get(other),uncertain});else result.get(other).uncertain=result.get(other).uncertain||uncertain;}
 return [...result.values()].sort((a,b)=>a.person.name.localeCompare(b.person.name,'pl')||a.person.id.localeCompare(b.person.id));
}
export function comparePeople(data,firstId,secondId){
 const a=data.people.find(p=>p.id===firstId),b=data.people.find(p=>p.id===secondId);if(!a||!b||a.id===b.id)throw Error('Wybierz dwie różne istniejące osoby.');
 const ia=identity(a),ib=identity(b),reasons=[],conflicts=[],conflictFields=[];let score=0;
 if(ia&&ib&&[...ia.variants].some(v=>ib.variants.has(v))){score+=45;reasons.push(normalized(a.name)===normalized(b.name)?'Takie samo pełne imię i nazwisko':'Dopasowanie przez nazwisko panieńskie');}
 const birthA=describeDate(a.birth),birthB=describeDate(b.birth);
 if(dateConflict(a.birth,b.birth)){conflicts.push('Różne porównywalne daty urodzenia');conflictFields.push('birth');}
 else if(birthA.mode==='exact'&&birthB.mode==='exact'&&birthA.value===birthB.value){score+=30;reasons.push('Ta sama pełna data urodzenia');}
 else if(year(birthA)&&year(birthB)&&year(birthA)===year(birthB)){score+=10;reasons.push('Ten sam zapisany rok urodzenia');}
 if(dateConflict(a.death,b.death)){conflicts.push('Różne porównywalne daty śmierci');conflictFields.push('death');}
 const relatives={};for(const id of [a.id,b.id])relatives[id]={parents:comparisonRelatives(data,id,'parent'),partners:comparisonRelatives(data,id,'partner'),children:comparisonRelatives(data,id,'child')};
 for(const [key,weight,label] of [['parents',25,'Wspólny zapisany rodzic'],['partners',15,'Wspólny zapisany partner'],['children',15,'Wspólne zapisane dziecko']]){const right=new Map(relatives[b.id][key].map(x=>[x.person.id,x])),shared=relatives[a.id][key].filter(x=>right.has(x.person.id));if(shared.length){score+=weight;reasons.push(label+(shared.some(x=>x.uncertain||right.get(x.person.id).uncertain)?' · co najmniej jedno powiązanie do potwierdzenia':''));}}
 if(a.place&&b.place&&normalized(a.place)===normalized(b.place)){score+=8;reasons.push('Ta sama zapisana miejscowość');}
 if(data.relations.some(r=>[r.fromId,r.toId].includes(a.id)&&[r.fromId,r.toId].includes(b.id)))conflicts.push('Istnieje wzajemne powiązanie — sprawdź, czy to dwie różne osoby');
 if(a.branch==='candidate'||b.branch==='candidate')conflicts.push('Jeden wpis może być niepotwierdzonym kandydatem');
 return {key:duplicateKey([a.id,b.id]),ids:[a.id,b.id].sort(),score,reasons,conflicts,conflictFields,relatives,level:conflicts.length?'conflict':score>=75?'strong':'possible'};
}

export function duplicateSuggestions(data){
 const buckets=new Map(),pairs=new Set();for(const p of data.people){const id=identity(p);if(!id)continue;for(const name of id.variants){if(!buckets.has(name))buckets.set(name,[]);buckets.get(name).push(p.id);}}
 for(const ids of buckets.values())for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)pairs.add(duplicateKey([ids[i],ids[j]]));
 const decisions=new Map();for(const q of data.reviews)if(q.kind==='duplicate'&&Array.isArray(q.duplicatePair)&&q.duplicatePair.length===2){const key=duplicateKey(q.duplicatePair);decisions.set(key,q);if(q.duplicatePair.every(id=>data.people.some(p=>p.id===id)))pairs.add(key);}
 return [...pairs].map(key=>({...comparePeople(data,...key.split('|')),decision:decisions.get(key)||null})).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
}
export function saveDuplicateDecision(data,ids,state,{note='',sources=[],actor=''}={}){
 if(!['open','confirmed','rejected'].includes(state))throw Error('Nieznana decyzja o podobieństwie.');const pair=comparePeople(data,...ids),key=pair.key,people=pair.ids.map(id=>data.people.find(p=>p.id===id));
 let q=data.reviews.find(q=>q.kind==='duplicate'&&duplicateKey(q.duplicatePair||[])===key);if(!q){q={id:nextId(data,'Q'),kind:'duplicate',duplicatePair:pair.ids,title:'Podobne wpisy: '+people.map(p=>p.name).join(' / '),description:'Porównanie tożsamości dwóch wpisów. Sama zgodność nazwiska nie potwierdza, że to jedna osoba.',people:pair.ids,priority:'medium',state:'open',resolution:'',sourceIds:[]};data.reviews.push(q);}
 q.state=state;q.resolution=String(note).trim();q.sourceIds=[...new Set(sources)];q.reviewedAt=new Date().toISOString();q.reviewedBy=actor;q.decisionLabel=state==='confirmed'?'Ta sama osoba — wpisy do ręcznego scalenia':state==='rejected'?'Dwie różne osoby':'Tożsamość do sprawdzenia';
 return q;
}

