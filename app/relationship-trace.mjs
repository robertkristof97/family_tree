// A shortest path of recorded links, not a claim about degree or blood kinship.
export function relationshipPath(data,fromId,toId,{includeTentative=false}={}){
 const people=new Map(data.people.filter(p=>p.branch!=='candidate').map(p=>[p.id,p]));if(!people.has(fromId)||!people.has(toId))return null;
 const graph=new Map([...people.keys()].map(id=>[id,[]]));
 for(const r of data.relations){if(!['parent','spouse','sibling','cousin','secondCousin','uncle'].includes(r.type)||!people.has(r.fromId)||!people.has(r.toId)||!includeTentative&&['tentative','candidate','unknown'].includes(r.status))continue;graph.get(r.fromId).push({id:r.toId,r});graph.get(r.toId).push({id:r.fromId,r});}
 for(const links of graph.values())links.sort((a,b)=>a.r.id.localeCompare(b.r.id));const seen=new Map([[fromId,null]]),queue=[fromId];
 for(let i=0;i<queue.length&&!seen.has(toId);i++)for(const link of graph.get(queue[i]))if(!seen.has(link.id)){seen.set(link.id,{previous:queue[i],relation:link.r});queue.push(link.id);}
 if(!seen.has(toId))return null;const personIds=[toId],relations=[];for(let id=toId;id!==fromId;){const link=seen.get(id);relations.push(link.relation);id=link.previous;personIds.push(id);}personIds.reverse();relations.reverse();return {personIds,relationIds:relations.map(r=>r.id),relations,tentative:relations.some(r=>['tentative','candidate','unknown'].includes(r.status))};
}
