// Describe recorded relationship changes without changing people or links.
import {TYPES,STATUS} from './model.mjs';
import {UNION_STATUS} from './union-status.mjs';
const roles={unknown:'Nieustalona',father:'Ojciec',mother:'Matka'};
const parentages={unspecified:'Nieokreślony',birth:'Biologiczne',adoptive:'Adopcyjne'};
export function relationshipChanges(old,next,data,secondParentId='',secondParentRole='unknown'){
 const person=id=>data.people.find(p=>p.id===id)?.name||id||'Nie wybrano',source=id=>data.sources.find(s=>s.id===id)?.title||id;
 const fields=[['Pierwsza osoba',r=>person(r.fromId)],['Druga osoba',r=>person(r.toId)],['Rodzaj powiązania',r=>TYPES[r.type]||r.type],['Wiarygodność',r=>STATUS[r.status]||r.status||'Nieustalona'],['Rola rodzica',r=>r.type==='parent'?(roles[r.parentRole||'unknown']||r.parentRole):'Nie dotyczy'],['Rodzaj rodzicielstwa',r=>r.type==='parent'?(parentages[r.parentage||'unspecified']||r.parentage):'Nie dotyczy'],['Status związku',r=>r.type==='spouse'?(UNION_STATUS[r.unionStatus||'unknown']||r.unionStatus):'Nie dotyczy'],['Data statusu',r=>r.type==='spouse'?(r.unionDate||'Nie podano'):'Nie dotyczy'],['Źródła',r=>(r.sources||[]).map(source).sort().join(', ')||'Brak'],['Uzasadnienie',r=>r.note||r.notes||'Brak']];
 const changes=fields.map(([label,read])=>({label,before:String(read(old)),after:String(read(next))})).filter(x=>x.before!==x.after);
 if(secondParentId)changes.push({label:'Dodatkowe powiązanie',before:'Brak',after:person(secondParentId)+' → '+person(next.toId)+' (rodzic: '+(roles[secondParentRole]||secondParentRole)+', '+(parentages[next.parentage||'unspecified']||next.parentage)+', '+(STATUS[next.status]||next.status)+'). Źródła: '+((next.sources||[]).map(source).sort().join(', ')||'Brak')+'. Uzasadnienie: '+(next.note||'Brak')});
 return changes;
}
