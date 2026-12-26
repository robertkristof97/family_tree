import {foldSearch,unknownIdentity} from './genealogy-quality.mjs';
import {describeDate} from './date-editor.mjs';
import {nextId} from './model.mjs';
export const duplicateKey=ids=>[...new Set(ids)].sort().join('|');
const normalized=value=>foldSearch(value).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
function identity(p){const parts=normalized(p.name).split(' '),first=parts[0],surname=parts.at(-1);if(parts.length<2||unknownIdentity(p)||!first||!surname)return null;const variants=new Set([normalized(p.name)]);if(p.maiden)variants.add([...parts.slice(0,-1),normalized(p.maiden)].join(' '));return {first,surname,variants};}
function year(date){return ['exact','year'].includes(date.mode)?date.value.slice(0,4):null;}
export function comparePeople(data,firstId,secondId){
 const a=data.people.find(p=>p.id===firstId),b=data.people.find(p=>p.id===secondId);if(!a||!b||a.id===b.id)throw Error('Wybierz dwie różne istniejące osoby.');
 const ia=identity(a),ib=identity(b),reasons=[],conflicts=[];let score=0;
 if(ia&&ib&&[...ia.variants].some(v=>ib.variants.has(v))){score+=45;reasons.push(normalized(a.name)===normalized(b.name)?'Takie samo pełne imię i nazwisko':'Dopasowanie przez nazwisko panieńskie');}
 const birthA=describeDate(a.birth),birthB=describeDate(b.birth),deathA=describeDate(a.death),deathB=describeDate(b.death);
 if(birthA.mode==='exact'&&birthB.mode==='exact'){if(birthA.value===birthB.value){score+=30;reasons.push('Ta sama pełna data urodzenia');}else conflicts.push('Różne pełne daty urodzenia');}
 else if(year(birthA)&&year(birthB)){if(year(birthA)===year(birthB)){score+=10;reasons.push('Ten sam zapisany rok urodzenia');}else conflicts.push('Różne zapisane lata urodzenia');}
 if(deathA.mode==='exact'&&deathB.mode==='exact'&&deathA.value!==deathB.value)conflicts.push('Różne pełne daty śmierci');
 const relatives=(id,type)=>new Set(data.relations.filter(r=>r.type===type&&(type==='parent'?r.toId===id:r.fromId===id||r.toId===id)).map(r=>type==='parent'?r.fromId:r.fromId===id?r.toId:r.fromId));
 const shared=(x,y)=>[...x].filter(id=>y.has(id));
 if(shared(relatives(a.id,'parent'),relatives(b.id,'parent')).length){score+=25;reasons.push('Wspólny zapisany rodzic');}
 if(shared(relatives(a.id,'spouse'),relatives(b.id,'spouse')).length){score+=15;reasons.push('Wspólny zapisany partner');}
 if(a.place&&b.place&&normalized(a.place)===normalized(b.place)){score+=8;reasons.push('Ta sama zapisana miejscowość');}
 if(data.relations.some(r=>[r.fromId,r.toId].includes(a.id)&&[r.fromId,r.toId].includes(b.id)))conflicts.push('Istnieje wzajemne powiązanie — sprawdź, czy to dwie różne osoby');
 if(a.branch==='candidate'||b.branch==='candidate')conflicts.push('Jeden wpis może być niepotwierdzonym kandydatem');
 return {key:duplicateKey([a.id,b.id]),ids:[a.id,b.id].sort(),score,reasons,conflicts,level:conflicts.length?'conflict':score>=75?'strong':'possible'};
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
