const copy=v=>({...v});
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function pinchView(base,start,current){
 const a=midpoint(...start),b=midpoint(...current);
 const scale=Math.max(.08,Math.min(2.2,base.scale*distance(...current)/Math.max(1,distance(...start))));
 const ratio=scale/base.scale;
 return {x:b.x-(a.x-base.x)*ratio,y:b.y-(a.y-base.y)*ratio,scale};
}
// Pointer coordinates are local to the canvas. Gesture state never mutates data.
export class TreeGestures {
 constructor(){this.pointers=new Map();this.mode=null;}
 down(point,view,card=null,allowMove=false){
  if(this.pointers.size>=2)return null;
  this.pointers.set(point.id,copy(point));
  if(this.pointers.size===2){
   const previous=this.mode;
   this.mode={kind:'pinch',start:[...this.pointers.values()].map(copy),view:copy(view)};
   return previous?.kind==='card'?{kind:'rollback',card:previous.card}:null;
  }
  this.mode={kind:card&&allowMove?'card':'pan',start:copy(point),view:copy(view),card:card?copy(card):null,moved:false};
  return null;
 }
 move(point){
  if(!this.pointers.has(point.id)||!this.mode)return null;
  this.pointers.set(point.id,copy(point));const m=this.mode;
  if(m.kind==='pinch')return {kind:'view',view:pinchView(m.view,m.start,[...this.pointers.values()])};
  const dx=point.x-m.start.x,dy=point.y-m.start.y;
  if(Math.hypot(dx,dy)>6)m.moved=true;
  if(!m.moved)return null;
  return m.kind==='card'?{kind:'move',id:m.card.id,x:m.card.x+dx/m.view.scale,y:m.card.y}:{kind:'view',view:{...m.view,x:m.view.x+dx,y:m.view.y+dy}};
 }
 up(point,view,cancel=false){
  if(!this.pointers.has(point.id))return null;
  const m=this.mode;this.pointers.delete(point.id);
  if(m?.kind==='pinch'){
   const remaining=[...this.pointers.values()][0];
   this.mode=remaining?{kind:'pan',start:copy(remaining),view:copy(view),card:null,moved:true}:null;
   return this.pointers.size?null:{kind:'save-view'};
  }
  this.mode=null;
  if(!m)return null;
  if(m.kind==='card')return cancel?{kind:'rollback',card:m.card}:m.moved?{kind:'commit',card:m.card}:{kind:'tap',id:m.card.id};
  if(m.moved)return {kind:'save-view'};
  return !cancel&&m.card?{kind:'tap',id:m.card.id}:null;
 }
 reset(){const m=this.mode;this.pointers.clear();this.mode=null;return m?.kind==='card'?{kind:'rollback',card:m.card}:null;}
}
