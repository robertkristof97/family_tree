import {describeDate} from './date-editor.mjs';
// Only exact dates and explicit years can establish an ordering. Free text,
// approximations, ranges and month/day without a year deliberately stay unknown.
export function dateBounds(raw){const d=describeDate(raw);if(d.mode==='exact')return {min:d.value,max:d.value,year:+d.value.slice(0,4)};if(d.mode==='year')return {min:d.value+'-01-01',max:d.value+'-12-31',year:+d.value};return null;}
export function chronologyFindings(data,today=new Date().toISOString().slice(0,10)){
 const out=[],people=new Map(data.people.map(p=>[p.id,p])),add=(code,ids,message)=>out.push({code,personIds:[...new Set(ids)],message}),before=(a,b)=>a&&b&&a.max<b.min;
 for(const p of data.people){const birth=dateBounds(p.birth),death=dateBounds(p.death);
  if(before(death,birth))add('death-before-birth',[p.id],`${p.name}: śmierć poprzedza urodzenie.`);
  if(p.living==='living'&&p.death)add('living-with-death',[p.id],`${p.name}: status „żyje” i zapisana data śmierci.`);
  for(const [label,d] of [['urodzenie',birth],['śmierć',death]])if(d&&d.min>today)add('future-date',[p.id],`${p.name}: ${label} w przyszłości.`);
  if(birth&&death&&death.year-birth.year>125)add('long-lifespan',[p.id],`${p.name}: możliwy wiek ponad 125 lat — sprawdź daty.`);
  for(const e of p.events||[]){const d=dateBounds(e.date);if(!d)continue;
   if(before(d,birth))add('event-before-birth',[p.id],`${p.name}: wydarzenie „${e.title||e.type}” poprzedza urodzenie.`);
   if(!['burial','other'].includes(e.type)&&before(death,d))add('event-after-death',[p.id],`${p.name}: wydarzenie „${e.title||e.type}” po śmierci — sprawdź, czy dotyczy tej osoby.`);
  }
 }
 for(const r of data.relations){const a=people.get(r.fromId),b=people.get(r.toId);if(!a||!b)continue;
  if(r.type==='parent'&&r.parentage!=='adoptive'){const parent=dateBounds(a.birth),child=dateBounds(b.birth),death=dateBounds(a.death);if(parent&&child){if(before(child,parent))add('parent-after-child',[a.id,b.id],`${a.name}: urodzenie po dziecku (${b.name}).`);else if(child.year-parent.year<12)add('young-parent',[a.id,b.id],`${a.name} i ${b.name}: możliwy wiek rodzica poniżej 12 lat.`);else if(child.year-parent.year>80)add('old-parent',[a.id,b.id],`${a.name} i ${b.name}: możliwy wiek rodzica ponad 80 lat.`);}if(child&&death&&child.year-death.year>1)add('parent-death',[a.id,b.id],`${a.name}: dziecko (${b.name}) urodzone ponad rok po śmierci rodzica — sprawdź daty lub rodzaj relacji.`);}
  if(r.type==='spouse'){const date=dateBounds(r.unionDate);for(const p of [a,b])if(before(date,dateBounds(p.birth)))add('union-before-birth',[a.id,b.id],`${p.name}: data związku poprzedza urodzenie.`);}
 }
 return out;
}
