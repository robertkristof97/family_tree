import {households} from './family-view.mjs';
// Folding is navigation only. Every person, source and relationship stays intact.
export function protectedAncestors(data,focusId){const out=new Set(),queue=[focusId];for(let i=0;i<queue.length;i++){const id=queue[i];if(!id||out.has(id))continue;out.add(id);for(const r of data.relations)if(r.type==='parent'&&r.toId===id)queue.push(r.fromId);}return out;}
export function householdBranch(data,key,baseIds,focusId){
 const visible=new Set(baseIds),protectedIds=protectedAncestors(data,focusId),family=households(data).find(f=>f.key===key),hidden=new Set();
 if(!family)return hidden;const children=new Map();for(const r of data.relations)if(r.type==='parent'){if(!children.has(r.fromId))children.set(r.fromId,[]);children.get(r.fromId).push(r.toId);}
 const queue=family.childIds.slice();for(let i=0;i<queue.length;i++){const id=queue[i];if(hidden.has(id)||protectedIds.has(id))continue;hidden.add(id);queue.push(...(children.get(id)||[]));}
 // Partners with another visible branch stay in that branch.
 let changed=true;while(changed){changed=false;for(const r of data.relations.filter(r=>r.type==='spouse')){const id=hidden.has(r.fromId)?r.toId:hidden.has(r.toId)?r.fromId:null;if(!id||hidden.has(id)||protectedIds.has(id))continue;const outside=data.relations.some(edge=>{if(edge.fromId!==id&&edge.toId!==id)return false;const other=edge.fromId===id?edge.toId:edge.fromId;return visible.has(other)&&!hidden.has(other)&&['parent','spouse'].includes(edge.type);});if(!outside){hidden.add(id);changed=true;}}}
 return new Set([...hidden].filter(id=>visible.has(id)&&!protectedIds.has(id)));
}
export function foldedView(data,people,keys,focusId){const ids=people.map(p=>p.id),hidden=new Set(),branches=new Map();for(const key of keys){const set=householdBranch(data,key,ids,focusId);branches.set(key,set);for(const id of set)hidden.add(id);}return {people:people.filter(p=>!hidden.has(p.id)),hidden,branches};}
export function foldChoices(data,people,focusId){const ids=people.map(p=>p.id),visible=new Set(ids);return households(data).filter(f=>f.parentIds.some(id=>visible.has(id))).map(f=>({...f,hiddenCount:householdBranch(data,f.key,ids,focusId).size})).filter(f=>f.hiddenCount>0);}
