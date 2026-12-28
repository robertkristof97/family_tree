import {unionLabel,familyUnion} from './union-status.mjs';
import {familyPanels,familyColor} from './families.mjs';
const tones=[['#c5d6dd','#e4ecee'],['#ddc3ba','#f0e2dd'],['#c8d3be','#e6ebe1'],['#cec3d0','#ece5ed'],['#d9c99f','#f0e8d4'],['#c1d3cb','#e2ebe6']];
export function familyTone(key,unit=false){let n=0;for(const c of key)n=(n*31+c.charCodeAt(0))>>>0;return tones[n%tones.length][unit?1:0];}
const box=people=>{const x=Math.min(...people.map(p=>p.x)),y=Math.min(...people.map(p=>p.y));return {x,y,width:Math.max(...people.map(p=>p.x+244))-x,height:Math.max(...people.map(p=>p.y+150))-y};};
export function framedBounds(content,padding,header){return {x:content.x-padding,y:content.y-padding-header,width:content.width+padding*2,height:content.height+padding*2+header,padding,header,content};}
const names=(data,ids)=>ids.map(id=>data.people.find(p=>p.id===id)?.name).filter(Boolean).join(' + ');
function coupleLabel(data,ids){const links=data.relations.filter(r=>r.type==='spouse'&&ids.includes(r.fromId)&&ids.includes(r.toId));if(ids.length===2){const label=(links.length?'Para: ':'Wspólni rodzice: ')+names(data,ids),status=unionLabel(familyUnion(data,ids));return label+(status?' · '+status:'');}if(links.length>1){const counts=new Map();for(const r of links)for(const id of [r.fromId,r.toId])counts.set(id,(counts.get(id)||0)+1);const common=[...counts].find(([,count])=>count>1)?.[0];return 'Osobne związki'+(common?' · '+names(data,[common]):'');}return 'Powiązane rodziny: '+names(data,ids);}
export function familyPanelScene(data,people){
 const out=[];for(const row of new Set(people.map(p=>p.row))){const list=people.filter(p=>p.row===row);
  for(const group of familyPanels(data,list)){
   const ids=new Set(group.people.map(p=>p.id)),sorted=group.people.slice().sort((a,b)=>a.x-b.x),runs=[];
   for(const p of sorted){const last=runs.at(-1),prev=last?.at(-1);if(!prev||p.x-prev.x>500||list.some(q=>!ids.has(q.id)&&q.x>prev.x&&q.x<p.x))runs.push([p]);else last.push(p);}
   for(const run of runs){
    const siblings=group.blocks.length>1,runIds=run.map(p=>p.id),origin=group.sharedOriginIds,identity=group.key.startsWith('panel:')?group.key:run.length>1?runIds.slice().sort().join('|'):group.originIds?.length?'origin:'+group.originIds.slice().sort().join('|'):'person:'+run[0].id;
    const label=run.length===1?'Gałąź: '+run[0].name:siblings?(origin.length?'Rodzeństwo · '+(origin.length===1?'wspólny rodzic: ':'rodzice: ')+names(data,origin):'Rodzeństwo i ich rodziny'):coupleLabel(data,runIds);
    const units=siblings?group.blocks.filter(block=>block.length>1&&block.every(p=>runIds.includes(p.id))).map(block=>{const ids=block.map(p=>p.id),key=ids.slice().sort().join('|');return {...framedBounds(box(block),12,24),key:'unit:'+key,identity:key,personIds:ids,unit:true,label:coupleLabel(data,ids),color:familyColor(key),fill:familyTone(key,true)};}):[];
    const raw=box(run),content={x:Math.min(raw.x,...units.map(u=>u.x)),y:Math.min(raw.y,...units.map(u=>u.y))};content.width=Math.max(raw.x+raw.width,...units.map(u=>u.x+u.width))-content.x;content.height=Math.max(raw.y+raw.height,...units.map(u=>u.y+u.height))-content.y;
    out.push({...framedBounds(content,20,26),key:group.key+':run:'+runIds.join('|'),identity,personIds:runIds,unit:false,label,color:familyColor(identity.replace(/^panel:|^origin:/,'')),fill:familyTone(identity)},...units);
   }
  }
 }return out;
}


// Route workers receive only the group bounds and IDs, never panel labels.
export function familyRoutingAreas(data,people){return familyPanelScene(data,people.filter(p=>!p.isPlaceholder)).filter(p=>!p.unit).map(p=>({x:p.x,y:p.y,width:p.width,height:p.height,personIds:p.personIds}));}
