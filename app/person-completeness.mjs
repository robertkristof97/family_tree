export const GAP_FIELDS=Object.freeze({identity:'Imię i nazwisko',birth:'Data urodzenia',death:'Data śmierci (osoby zmarłe)',place:'Miejscowość',parents:'Zapisani rodzice',photo:'Zdjęcie',sources:'Przypisane źródło'});
export const DEFAULT_GAPS=['identity','birth','death','place','parents','sources'];
export function personGaps(data,p,fields=DEFAULT_GAPS){
 const missing={identity:!p.name||/nieznan|^partner\b/i.test(p.name)||p.name.trim().split(/\s+/).length<2,birth:!p.birth,death:p.living==='deceased'&&!p.death,place:!p.place,parents:!p.scopeRestricted&&data.relations.filter(r=>r.type==='parent'&&r.toId===p.id).length<2,photo:!p.photo,sources:!p.scopeRestricted&&!p.sourceScopeRestricted&&!(p.sources||[]).length};
 return fields.filter(k=>Object.hasOwn(GAP_FIELDS,k)&&missing[k]).map(key=>({key,label:GAP_FIELDS[key]}));
}
