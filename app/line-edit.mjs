// Visual geometry belongs to a relation record, never to its family identity.
export function lineControls(routes){
 const out=routes.families.filter(f=>f.routeRecord).map(f=>({id:f.routeRecord.id,scope:routes.scope,key:f.key,x:f.hub.x,y:f.hub.y,baseX:f.autoHub.x,baseY:f.autoHub.y,label:'Węzeł: '+f.parents.map(p=>p.name).join(' + '),kind:'family'}));
 for(const c of routes.paths.filter(c=>c.relation&&!c.relation.placeholder)){const segment=c.segments.filter(s=>s.y1===s.y2).sort((a,b)=>Math.abs(b.x2-b.x1)-Math.abs(a.x2-a.x1))[0]||c.segments[0];if(!segment)continue;out.push({id:c.relation.id,scope:routes.scope,key:c.key,x:c.via?.x??(segment.x1+segment.x2)/2,y:c.via?.y??(segment.y1+segment.y2)/2,baseX:(c.from.x+c.to.x)/2,baseY:(c.from.y+c.to.y)/2,label:'Przebieg powiązania '+c.relation.id,kind:'relation'});}
 return out;
}
export function setLinePoint(data,control,x,y){if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>30000||Math.abs(y)>30000)throw Error('Nieprawidłowa pozycja linii.');const r=data.relations.find(r=>r.id===control.id);if(!r)throw Error('Nie znaleziono powiązania.');r.lineLayout={version:1,scope:control.scope,dx:Math.round(x-control.baseX),dy:Math.round(y-control.baseY)};return r;}
export function resetLinePoints(data,ids){const set=new Set(ids);for(const r of data.relations)if(set.has(r.id))delete r.lineLayout;}
