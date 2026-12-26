import {routeFamilies,familyColor} from './families.mjs';
// Display-only household navigation. Single known parents remain single parents.
export function households(data){
 const people=new Map(data.people.filter(p=>p.branch!=='candidate').map(p=>[p.id,p])),parents=new Map();
 for(const r of data.relations)if(r.type==='parent'&&people.has(r.fromId)&&people.has(r.toId)){if(!parents.has(r.toId))parents.set(r.toId,new Set());parents.get(r.toId).add(r.fromId);}
 const groups=new Map();for(const [child,ids] of parents){const parentIds=[...ids].sort(),key=parentIds.join('|');if(!groups.has(key))groups.set(key,{key,parentIds,childIds:[],relations:[]});groups.get(key).childIds.push(child);}
 for(const r of data.relations)if(r.type==='spouse'&&people.has(r.fromId)&&people.has(r.toId)){const ids=[r.fromId,r.toId].sort(),key=ids.join('|');if(!groups.has(key))groups.set(key,{key,parentIds:ids,childIds:[],relations:[]});}
 const list=[...groups.values()].sort((a,b)=>a.key.localeCompare(b.key));
 return list.map((f,i)=>({...f,code:'F'+String(i+1).padStart(2,'0'),childIds:f.childIds.sort(),label:f.parentIds.map(id=>people.get(id).name).join(' + '),color:familyColor(f.key),relations:data.relations.filter(r=>(r.type==='parent'&&f.parentIds.includes(r.fromId)&&f.childIds.includes(r.toId))||(r.type==='spouse'&&f.parentIds.includes(r.fromId)&&f.parentIds.includes(r.toId)))}));
}
export function householdPositions(data,f,width=244,step=292,rowStep=460){
 const out={};for(const [row,ids] of [f.parentIds,f.childIds].entries()){const total=width+(ids.length-1)*step;ids.forEach((id,i)=>out[id]={x:Math.round(-total/2+i*step),y:row*rowStep,row,generation:row,lane:'core',section:'known',familyKey:f.key});}return out;
}
export function pathSegments(d){const tokens=d.match(/[MHV]|-?\d+(?:\.\d+)?/g)||[];let i=0,x=0,y=0,out=[];while(i<tokens.length){const op=tokens[i++];if(op==='M'){x=Number(tokens[i++]);y=Number(tokens[i++]);}else{let nx=x,ny=y;if(op==='H')nx=Number(tokens[i++]);else if(op==='V')ny=Number(tokens[i++]);else break;if(nx!==x||ny!==y)out.push({x1:x,y1:y,x2:nx,y2:ny});x=nx;y=ny;}}return out;}
const bounds=s=>({l:Math.min(s.x1,s.x2),r:Math.max(s.x1,s.x2),t:Math.min(s.y1,s.y2),b:Math.max(s.y1,s.y2)});
export function segmentHitsCard(segment,p,width=p.width??244,height=p.height??150){const b=bounds(segment);return b.l<p.x+width-2&&b.r>p.x+2&&b.t<p.y+height-2&&b.b>p.y+2;}
export function segmentsCross(a,b){const x=bounds(a),y=bounds(b);if(a.y1===a.y2&&b.y1===b.y2)return a.y1===b.y1&&Math.max(x.l,y.l)<Math.min(x.r,y.r);if(a.x1===a.x2&&b.x1===b.x2)return a.x1===b.x1&&Math.max(x.t,y.t)<Math.min(x.b,y.b);const h=a.y1===a.y2?x:y,v=a.y1===a.y2?y:x;return v.l>=h.l&&v.l<=h.r&&h.t>=v.t&&h.t<=v.b;}
// Never draw a connector through a card or another family's connector.
// The full relationship remains accessible through paired family codes.
export function readableRoutes(people,relations,catalog){
 const routes=routeFamilies(people,relations),kept=[];
 routes.sort((a,b)=>(a.maxX-a.minX)-(b.maxX-b.minX)||a.key.localeCompare(b.key));
 for(const f of routes){const match=catalog.find(h=>h.key===f.parentIds.join('|'))||catalog.find(h=>f.parentIds.every(id=>h.parentIds.includes(id))&&f.children.every(p=>h.childIds.includes(p.id)));f.householdKey=match?.key||f.parentIds.join('|');f.code=match?.code||'F';f.segments=f.paths.flatMap(pathSegments);f.portal=f.segments.some(s=>people.some(p=>segmentHitsCard(s,p)))||kept.some(g=>f.segments.some(s=>g.segments.some(t=>segmentsCross(s,t))));if(!f.portal)kept.push(f);}
 return routes;
}

export function secondaryRelations(data,people){const visible=new Set(people.map(p=>p.id)),parents=id=>data.relations.filter(r=>r.type==='parent'&&r.toId===id).map(r=>r.fromId);return data.relations.filter(r=>!['parent','spouse'].includes(r.type)&&visible.has(r.fromId)&&visible.has(r.toId)&&!(r.type==='sibling'&&parents(r.fromId).some(id=>parents(r.toId).includes(id))));}
