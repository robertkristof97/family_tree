// A shared segment is dashed only when every relationship using it is tentative.
// Mixed segments stay solid; individual tentative records get their own controls.
export function familyConnectionStyles(family){
 if(family.placeholder)return (family.paths||[]).map(d=>({d,dashed:true}));
 const statuses=records=>records.length>0&&records.every(r=>r.status==='tentative');
 const spouse=family.spouse?[family.spouse]:[];
 const arms=(family.arms||[]).map(arm=>({d:arm.d,dashed:statuses([...(family.relations||[]).filter(r=>r.fromId===arm.personId),...spouse])}));
 const drops=(family.drops||[]).map(drop=>({d:drop.d,dashed:statuses((family.relations||[]).filter(r=>r.toId===drop.childId))}));
 return [...arms,...drops];
}
