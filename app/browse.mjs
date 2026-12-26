import {generationTitle} from './layout.mjs';

export function generationGroups(visible,allPeople,relations){
 const people=new Map(allPeople.map(p=>[p.id,p])),rows=new Map();
 for(const p of visible){if(!rows.has(p.row))rows.set(p.row,[]);rows.get(p.row).push(p);}
 return [...rows].sort((a,b)=>a[0]-b[0]).map(([row,list])=>{
  const section=list[0].section;
  const title=section==='known'?generationTitle(list[0].generation):section==='candidate'?'Kandydaci — pokrewieństwo nieustalone':'Pokolenie nieustalone';
  const order={father:0,mother:1,core:2,candidate:3};
  return {row,section,title,people:[...list].sort((a,b)=>(order[a.lane]??4)-(order[b.lane]??4)||a.name.localeCompare(b.name,'pl')).map(p=>({...p,parentNames:relations.filter(r=>r.type==='parent'&&r.toId===p.id).map(r=>{const name=people.get(r.fromId)?.name;return name?name+(r.status==='tentative'?' (do potwierdzenia)':''):null;}).filter(Boolean)}))};
 });
}

export class ViewportMetrics {
 constructor(){this.width=null;this.baseline=0;}
 update({width,height,layoutHeight,focused=false}){
  if(this.width===null||Math.abs(width-this.width)>60){this.width=width;this.baseline=Math.max(height,layoutHeight);}
  if(!focused)this.baseline=Math.max(this.baseline,height,layoutHeight);
  const keyboard=focused&&Math.max(this.baseline,layoutHeight)-height>140;
  return {height:Math.round(height),keyboard};
 }
}
