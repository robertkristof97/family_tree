import {parentSlots} from './genealogy-quality.mjs';
import {CARD_WIDTH,COLUMN_STEP,ROW_STEP,overlaps} from './layout.mjs';
export const PLACEHOLDER_WIDTH=116,PLACEHOLDER_HEIGHT=108,PLACEHOLDER_OFFSET=230;
// View-only: no fake people or relationships are added to the family snapshot.
export function parentPlaceholderScene(data,people,{selected=null,focusId=null,enabled=true}={}){
 if(!enabled||!people.length)return {people:[],relations:[]};
 const targets=people.filter(p=>p.branch!=='candidate').sort((a,b)=>a.y-b.y||a.x-b.x||a.id.localeCompare(b.id));
 const ghosts=[],relations=[],occupied=people.slice();
 for(const p of targets){
  const slots=parentSlots(data,p.id).filter(s=>s.kind==='add');if(!slots.length)continue;
  // A dedicated lane above each child keeps prompts local. Full-sized phantom
  // ancestors used to push one another across the entire preceding generation.
  const y=p.y-PLACEHOLDER_OFFSET,step=128,preferredX=p.x+(slots.length===1&&slots[0].role==='mother'?step:0);
  let start=preferredX,found=false;
  for(let step=0;step<300&&!found;step++)for(const sign of step?[1,-1]:[1]){
   const x=preferredX+step*COLUMN_STEP*sign,cards=slots.map((s,i)=>({x:x+i*128,y,width:PLACEHOLDER_WIDTH,height:PLACEHOLDER_HEIGHT}));
   if(cards.every(card=>occupied.every(o=>!overlaps(card,o,o.isPlaceholder?10:24)))){start=x;found=true;break;}
  }
  if(!found)continue; // Never cover an existing record when the diagram is unusually crowded.
  for(const [i,slot] of slots.entries()){
   const id='VPH_'+p.id+'_'+slot.role,ghost={id,name:slot.label,childId:p.id,childName:p.name,parentRole:slot.role,x:start+i*128,y,row:(p.row??Math.round(p.y/ROW_STEP))-1,branch:p.branch,lane:p.lane,section:'placeholder',isPlaceholder:true,status:'unknown',width:PLACEHOLDER_WIDTH,height:PLACEHOLDER_HEIGHT};
   ghosts.push(ghost);occupied.push(ghost);relations.push({id:'VPR_'+p.id+'_'+slot.role,fromId:id,toId:p.id,type:'parent',status:'unknown',sources:[],placeholder:true});
  }
 }
 return {people:ghosts,relations};
}
export function placeholderRoutingData(data,scene){return {...data,people:[...data.people,...scene.people],relations:[...data.relations,...scene.relations]};}

// Keep a recorded single parent alongside the still-missing other parent at view boundaries.
export function includePartialParentContext(data,people){
 const ids=new Set(people.map(p=>p.id));
 for(const p of people){const rs=data.relations.filter(r=>r.type==='parent'&&r.toId===p.id);if(rs.length===1)ids.add(rs[0].fromId);}
 return data.people.filter(p=>ids.has(p.id)&&p.branch!=='candidate');
}
