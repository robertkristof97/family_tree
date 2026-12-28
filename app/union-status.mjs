// A couple's history is separate from the evidence status and parent-child records.
export const UNION_STATUS={unknown:'Nieustalony',married:'Małżeństwo',partnered:'Związek partnerski',divorced:'Rozwód',separated:'Separacja',ended:'Związek zakończony',widowed:'Śmierć partnera / partnerki'};
export function validateUnion(relation){
 if(relation.unionStatus!==undefined&&(relation.type!=='spouse'||!Object.hasOwn(UNION_STATUS,relation.unionStatus)))throw Error('Nieprawidłowy status związku.');
 if(relation.unionDate!==undefined&&(relation.type!=='spouse'||typeof relation.unionDate!=='string'||relation.unionDate.length>120))throw Error('Nieprawidłowa data zmiany statusu związku.');
}
export function unionLabel(relation,{date=false}={}){const value=relation?.unionStatus;return value&&value!=='unknown'?(UNION_STATUS[value]||'')+(date&&relation.unionDate?' · '+relation.unionDate:''):'';}
export function familyUnion(data,ids){return ids.length===2?data.relations.find(r=>r.type==='spouse'&&ids.includes(r.fromId)&&ids.includes(r.toId)):null;}
export function formerUnion(relation){return ['divorced','ended'].includes(relation?.unionStatus);}


// Compact labels keep names visible while the full status remains available.
export function compactUnionLabel(relation){return ({partnered:'Partnerzy',ended:'Zakończony',widowed:'Śmierć partnera'})[relation?.unionStatus]||unionLabel(relation);}
