import {familyConnectionStyles} from './connection-evidence.mjs';

// The connector envelope remains fixed; each real route is extended behind the
// narrower shield so its line meets the outline without inventing relationships.
export function routeParentPorts(routes){const ports=new Map();for(const family of routes?.families||[]){for(const id of family.childIds){const links=family.relations.filter(r=>r.toId===id),dashes=family.placeholder?'7 6':links.length&&links.every(r=>r.status==='tentative')?'6 5':'';ports.set(id,{color:family.color,dashes,visible:true,familyKey:family.key});}}return ports;}
export function shieldStubs(routes,p,selected=null){
 const result=[];for(const connection of routes?.paths||[]){
  const family=connection.family,style=family?familyConnectionStyles(family).find(item=>item.d===connection.d):null;
  const dashed=family?(family.placeholder?true:Boolean(style?.dashed)):true;
  const active=!selected||(family?(family.parentIds.includes(selected)||family.childIds.includes(selected)):(connection.relation?.fromId===selected||connection.relation?.toId===selected));
  for(const point of [connection.start,connection.end]){if(!point)continue;const x=point.x-p.x,y=point.y-p.y,near=(a,b)=>Math.abs(a-b)<.01;let target;
   if(x>=0&&x<=244&&near(y,0))target={x,y:75};else if(x>=0&&x<=244&&near(y,150))target={x,y:75};else if(y>=0&&y<=150&&near(x,0))target={x:122,y};else if(y>=0&&y<=150&&near(x,244))target={x:122,y};else continue;
   result.push({x1:x,y1:y,x2:target.x,y2:target.y,color:family?.color||connection.color||'#9b9288',dashes:dashed?(family?.placeholder||connection.placeholder?'7 6':family?'6 5':'3 4'):'',opacity:active?1:.35});
  }
 }return result;
}
export function paintCardPorts(root,routes,selected){for(const node of root.querySelectorAll('.person-node')){
 const group=node.querySelector('.shield-stubs'),old=node.querySelector('.shield-port');if(old)old.style.display='none';if(!group)continue;
 const p={x:Number.parseFloat(node.style.left),y:Number.parseFloat(node.style.top)};if(!Number.isFinite(p.x)||!Number.isFinite(p.y)){group.replaceChildren();continue;}
 const lines=shieldStubs(routes,p,selected).map(segment=>{const line=root.ownerDocument.createElementNS('http://www.w3.org/2000/svg','line');for(const key of ['x1','y1','x2','y2'])line.setAttribute(key,String(segment[key]));line.setAttribute('stroke',segment.color);line.setAttribute('stroke-width','2.6');line.setAttribute('stroke-linecap','round');if(segment.dashes)line.setAttribute('stroke-dasharray',segment.dashes);line.setAttribute('opacity',String(segment.opacity));return line;});group.replaceChildren(...lines);
}}
