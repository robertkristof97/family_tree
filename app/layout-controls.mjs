import {CARD_WIDTH,COLUMN_STEP,overlaps} from './layout.mjs';

export const validCardX=x=>Number.isFinite(x)&&Math.abs(x)<=30000;
const sorted=positions=>Object.keys(positions).sort((a,b)=>positions[a].row-positions[b].row||positions[a].x-positions[b].x||a.localeCompare(b));
const copy=positions=>Object.fromEntries(Object.entries(positions).map(([id,p])=>[id,{...p}]));
// Search the exact edges of occupied cards, then choose the closest legal slot.
export function nearestCardX(occupied,point,desired,{bounded=true}={}){
 const same=Object.values(occupied).filter(p=>Math.abs(p.y-point.y)<170);
 const target=Math.round(desired),allowed=x=>Number.isFinite(x)&&(!bounded||validCardX(x)),clear=x=>!same.some(p=>overlaps({...point,x},p));
 if(allowed(target)&&clear(target))return target;
 const candidates=[target,...same.flatMap(p=>[Math.floor(p.x-CARD_WIDTH-20),Math.ceil(p.x+(p.width??CARD_WIDTH)+20)])];
 return candidates.filter(allowed).sort((a,b)=>Math.abs(a-desired)-Math.abs(b-desired)||a-b).find(clear);
}
// Locks reserve their coordinates first, then manual positions, then automatic cards.
// In a different perspective two locked cards can land on the same row; show the
// nearest available slot without silently overwriting the stored lock.
export function placeWithOverrides(base,overrides={},version){
 const result={},ids=sorted(base),usable=id=>overrides[id]?.layoutVersion===version&&validCardX(overrides[id].x);
 for(const id of ids.sort((a,b)=>Number(usable(b)&&overrides[b].locked===true)-Number(usable(a)&&overrides[a].locked===true)||Number(usable(b))-Number(usable(a)))){
  const point=base[id],target=usable(id)?overrides[id].x:point.x,x=nearestCardX(result,point,target,{bounded:false});
  if(x===undefined)throw Error('Brak miejsca w tym pokoleniu.');
  result[id]={...point,x};
 }
 return result;
}
// Only the selected household is movable. Keep all other cards fixed, including
// invisible folded cards and locked cards. No relationship or generation changes.
export function arrangeHousehold(positions,family,locked=new Set()){
 const result=copy(positions),parents=family.parentIds.filter(id=>positions[id]),children=family.childIds.filter(id=>positions[id]);
 if(!parents.length||!children.length)return result;
 const rows=new Map();
 for(const id of children)if(!locked.has(id)){const row=positions[id].row;if(!rows.has(row))rows.set(row,[]);rows.get(row).push(id);}
 const parentCenter=parents.reduce((sum,id)=>sum+positions[id].x,0)/parents.length;
 for(const ids of rows.values()){
  ids.sort((a,b)=>positions[a].x-positions[b].x||a.localeCompare(b));
  const others=Object.fromEntries(Object.entries(result).filter(([id])=>!ids.includes(id)));
  const start=Math.round(parentCenter-(ids.length-1)*COLUMN_STEP/2);
  // Try a contiguous child group, sliding it around other cards. Also retain
  // the existing placement if compacting would increase total parent distance.
  const offsets=[0,...Object.values(others).filter(p=>Math.abs(p.y-result[ids[0]].y)<170).flatMap(p=>[p.x-CARD_WIDTH-20-(ids.length-1)*COLUMN_STEP-start,p.x+CARD_WIDTH+20-start])];
  const score=points=>{const xs=points.map(p=>p.x);return xs.reduce((sum,x)=>sum+parents.reduce((n,id)=>n+Math.abs(x-result[id].x),0),0)+Math.max(...xs)-Math.min(...xs);};
  let best=ids.map(id=>result[id]),cost=score(best);
  for(const delta of offsets){
   const points=ids.map((id,i)=>({...result[id],x:Math.round(start+delta+i*COLUMN_STEP)}));
   if(points.some(p=>!validCardX(p.x)||Object.values(others).some(q=>overlaps(p,q))))continue;
   const candidate=score(points);
   if(candidate<cost){best=points;cost=candidate;}
  }
  ids.forEach((id,i)=>result[id]=best[i]);
 }
 return result;
}
