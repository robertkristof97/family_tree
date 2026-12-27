import {genderOf} from './gender.mjs';
// Old snapshots explicitly recorded “Syn/Córka …” before gender became a field.
// This is display-only; an explicit gender (including unknown) always wins.
const knownGender=p=>p?.gender!==undefined?genderOf(p):/^(Syn|Brat|Ojciec|Dziadek)\b/i.test(p?.role||'')?'male':/^(Córka|Siostra|Matka|Babcia)\b/i.test(p?.role||'')?'female':'unknown';
const sexWord=(p,m,f,n)=>knownGender(p)==='male'?m:knownGender(p)==='female'?f:n;
export function extendedKinship(data,fromId,toId){
 const people=new Map(data.people.filter(p=>p.branch!=='candidate').map(p=>[p.id,p]));if(fromId===toId||!people.has(fromId)||!people.has(toId))return null;
 const parents=new Map(),siblings=new Map(),add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v);};
 for(const r of data.relations){if(!people.has(r.fromId)||!people.has(r.toId))continue;if(r.type==='parent')add(parents,r.toId,r);if(r.type==='sibling'){add(siblings,r.fromId,{id:r.toId,proof:[r],steps:1});add(siblings,r.toId,{id:r.fromId,proof:[r],steps:1});}}
 // A recorded cousin relationship bridges two lines without inventing ancestors.
 for(const r of data.relations){
  if(!['cousin','secondCousin'].includes(r.type)||!people.has(r.fromId)||!people.has(r.toId))continue;
  const steps=r.type==='cousin'?2:3;
  add(siblings,r.fromId,{id:r.toId,proof:[r],steps});
  add(siblings,r.toId,{id:r.fromId,proof:[r],steps});
 }
 const uncertain=proof=>proof.some(r=>['tentative','candidate','unknown'].includes(r.status));
 const ancestors=id=>{const map=new Map([[id,{id,depth:0,ids:[id],proof:[]}]]),queue=[map.get(id)];for(let i=0;i<queue.length;i++){const a=queue[i];if(a.depth>=6)continue;for(const r of parents.get(a.id)||[]){if(a.ids.includes(r.fromId))continue;const next={id:r.fromId,depth:a.depth+1,ids:[...a.ids,r.fromId],proof:[...a.proof,r]},old=map.get(next.id);if(old){const oldUncertain=uncertain(old.proof),nextUncertain=uncertain(next.proof);if(!oldUncertain&&nextUncertain||oldUncertain===nextUncertain&&old.depth<=next.depth)continue;}map.set(next.id,next);queue.push(next);}}return map;};
 const aa=ancestors(fromId),bb=ancestors(toId),choices=[];
 const push=(a,b,da,db,bridge=[])=>{if(!da||!db||da===1&&db===1)return;const proof=[...a.proof,...bridge,...b.proof],ids=[...new Set([...a.ids,...b.ids])];choices.push({a,b,da,db,proof,ids,score:(uncertain(proof)?100:0)+da+db});};
 for(const a of aa.values()){const b=bb.get(a.id);if(b)push(a,b,a.depth,b.depth);for(const bridge of siblings.get(a.id)||[]){const b=bb.get(bridge.id);if(b)push(a,b,a.depth+bridge.steps,b.depth+bridge.steps,bridge.proof);}}
 choices.sort((a,b)=>a.score-b.score||Math.abs(a.da-a.db)-Math.abs(b.da-b.db));const result=choices[0];if(!result)return null;
 const {a,b,da,db,proof}=result,p=people.get(toId),removed=Math.abs(da-db),degree=Math.min(da,db)-1;let label,description;
 if(degree===1&&!removed){
  label=sexWord(p,'Kuzyn','Kuzynka','Kuzyn / kuzynka');
  description=proof.some(r=>r.type==='cousin')?'Kuzynostwo zapisane bezpośrednio.':'Wasi rodzice są rodzeństwem.';
 }
 else if(degree===0){const n=Math.max(da,db)-1;if(da<db){label=n===2?sexWord(p,'Wnuk rodzeństwa','Wnuczka rodzeństwa','Wnuk / wnuczka rodzeństwa'):n===3?sexWord(p,'Prawnuk rodzeństwa','Prawnuczka rodzeństwa','Prawnuk / prawnuczka rodzeństwa'):sexWord(p,'Potomek brata / siostry','Potomkini brata / siostry','Potomek rodzeństwa');description=`Potomek twojego rodzeństwa: ${n} pokolenia w dół.`;}else{label=n===2?sexWord(p,'Brat dziadka / babci','Siostra dziadka / babci','Rodzeństwo dziadka / babci'):n===3?sexWord(p,'Brat pradziadka / prababci','Siostra pradziadka / prababci','Rodzeństwo pradziadka / prababci'):sexWord(p,'Brat przodka','Siostra przodka','Rodzeństwo przodka');description=`Rodzeństwo twojego przodka: ${n} pokolenia w górę.`;}}
 else if(degree===1&&removed===1&&db>da){const parentId=b.ids[1],parent=people.get(parentId),parentGender=knownGender(parent);description=sexWord(p,'Syn','Córka','Dziecko')+' '+(parentGender==='female'?'twojej kuzynki':parentGender==='male'?'twojego kuzyna':'twojego kuzyna / twojej kuzynki')+(parent?' — '+parent.name:'')+'.';label=parentGender==='female'?sexWord(p,'Siostrzeniec cioteczny','Siostrzenica cioteczna','Dziecko kuzynki'):sexWord(p,'Syn kuzyna / kuzynki','Córka kuzyna / kuzynki','Dziecko kuzyna / kuzynki');}
 else if(degree===1&&removed===1&&da>db){const parent=people.get(a.ids[1]);label=sexWord(p,'Wujek cioteczny','Ciocia cioteczna','Kuzyn / kuzynka rodzica');description=sexWord(p,'Kuzyn','Kuzynka','Kuzyn / kuzynka')+' twojego rodzica'+(parent?' — '+parent.name:'')+'.';}
 else{label=sexWord(p,`Kuzyn ${degree}. stopnia`,`Kuzynka ${degree}. stopnia`,`Kuzyn / kuzynka ${degree}. stopnia`);description=`Stopień kuzynostwa: ${degree}.`+(removed?` Różnica pokoleń: ${removed}; osoba jest ${db>da?'w młodszym':'w starszym'} pokoleniu.`:' To samo pokolenie.');if(removed)label+=` · różnica ${removed} pokoleń`;description+=' Nie jest to prawny stopień pokrewieństwa.';}
 const adopted=proof.some(r=>r.parentage==='adoptive');if(adopted){label+=' · przez adopcję';description+=' W zapisanej ścieżce występuje adopcja.';}if(uncertain(proof))label+=' · powiązanie niepewne';
 return {label,description,personIds:result.ids,relationIds:[...new Set(proof.map(r=>r.id))],uncertain:uncertain(proof),adoptive:adopted};
}
