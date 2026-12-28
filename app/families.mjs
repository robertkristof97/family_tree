// Visual family cohorts and connector routes, derived only from existing links.
const palette=['#556f7d','#a55b40','#696e6d','#826958','#607d85','#a0725c','#6e7775'];
export function familyColor(key){let hash=0;for(const c of key)hash+=c.charCodeAt(0);return palette[hash%palette.length];}
function originTags(data,list,stable=false){
 const ids=new Set(list.map(p=>p.id)),parents=new Map(),counts=new Map();for(const r of data.relations)if(r.type==='parent'&&(stable||ids.has(r.toId))){if(!parents.has(r.toId))parents.set(r.toId,new Set());parents.get(r.toId).add(r.fromId);}for(const ps of parents.values())for(const id of ps)counts.set(id,(counts.get(id)||0)+1);
 const tags=new Map();for(const p of list){const choices=[...(parents.get(p.id)||[])].filter(id=>counts.get(id)>1).sort((a,b)=>counts.get(b)-counts.get(a)||a.localeCompare(b));if(choices.length)tags.set(p.id,choices[0]);}
 const population=stable?data.people:list,roots=new Map(population.map(p=>[p.id,p.id])),find=id=>{while(roots.get(id)!==id)id=roots.get(id);return id;};for(const r of data.relations)if(r.type==='sibling'&&roots.has(r.fromId)&&roots.has(r.toId))roots.set(find(r.toId),find(r.fromId));
 const components=new Map();for(const p of population){const root=find(p.id);if(!components.has(root))components.set(root,[]);components.get(root).push(p.id);}for(const members of components.values())if(members.length>1){const present=members.filter(id=>list.some(p=>p.id===id));if(present.length&&(!present.every(id=>tags.has(id))||new Set(present.map(id=>tags.get(id))).size>1)){const tag='siblings:'+members.slice().sort().join('|');for(const id of present)tags.set(id,tag);}}
 return {tags,parents};
}
export function familyClusters(data,list){
 const byId=new Map(data.people.map(p=>[p.id,p])),ids=new Set(list.map(p=>p.id)),parents=new Map();
 for(const r of data.relations)if(r.type==='parent'){if(!parents.has(r.toId))parents.set(r.toId,[]);parents.get(r.toId).push(r.fromId);}
 const roots=new Map(list.map(p=>[p.id,p.id]));
 const find=id=>{while(roots.get(id)!==id)id=roots.get(id);return id;};
 const join=(a,b)=>{if(ids.has(a)&&ids.has(b))roots.set(find(b),find(a));};
 for(const r of data.relations)if(r.type==='spouse')join(r.fromId,r.toId);
 for(const pair of parents.values())for(const a of pair)for(const b of pair)join(a,b);
 const blocks=new Map();for(const p of list){const key=find(p.id);if(!blocks.has(key))blocks.set(key,[]);blocks.get(key).push(p);}
 const blockIds=new Map();for(const [key,ps] of blocks)for(const p of ps)blockIds.set(p.id,key);
 const cohort=new Map([...blocks.keys()].map(id=>[id,id]));
 const head=id=>{while(cohort.get(id)!==id)id=cohort.get(id);return id;};
 const origins=new Map(),sharedOrigins=new Map();
 for(const p of list)for(const id of parents.get(p.id)||[]){const block=blockIds.get(p.id);if(sharedOrigins.has(id))cohort.set(head(block),head(sharedOrigins.get(id)));else sharedOrigins.set(id,block);}
 for(const r of data.relations)if(r.type==='sibling'&&ids.has(r.fromId)&&ids.has(r.toId))cohort.set(head(blockIds.get(r.fromId)),head(blockIds.get(r.toId)));
 for(const p of list){const parentIds=[...new Set(parents.get(p.id)||[])].sort();if(!parentIds.length)continue;const key=parentIds.join('|'),block=blockIds.get(p.id);if(origins.has(key))cohort.set(head(block),head(origins.get(key)));else origins.set(key,block);}
 const groups=new Map();for(const [key,ps] of blocks){const h=head(key);if(!groups.has(h))groups.set(h,[]);groups.get(h).push(ps);}
 const {tags}=originTags(data,list),tagOrder=[...new Set(tags.values())].sort((a,b)=>Number(byId.get(a.replace(/^siblings:/,'').split('|')[0])?.branch==='mother')-Number(byId.get(b.replace(/^siblings:/,'').split('|')[0])?.branch==='mother')||a.localeCompare(b));
 const blockRank=ps=>{const ranks=[...new Set(ps.map(p=>tags.get(p.id)).filter(Boolean))].map(tag=>tagOrder.indexOf(tag));return ranks.length?ranks.reduce((a,b)=>a+b,0)/ranks.length:Infinity;};
 return [...groups.values()].map(blocks=>{
  // A couple joining two sibling cohorts belongs between them, with each
  // side's siblings on the corresponding outside. Their partners stay attached.
  blocks.sort((a,b)=>blockRank(a)-blockRank(b)||Number(a.some(p=>p.branch==='mother'))-Number(b.some(p=>p.branch==='mother'))||a[0].id.localeCompare(b[0].id));
  const people=blocks.flatMap((ps,index)=>{ps.sort((a,b)=>{const count=p=>(parents.get(p.id)||[]).length;return count(b)-count(a)||a.id.localeCompare(b.id);});if(ps.length===3){const shared=ps.find(p=>data.relations.filter(r=>r.type==='spouse'&&(r.fromId===p.id||r.toId===p.id)&&ps.some(q=>q.id===(r.fromId===p.id?r.toId:r.fromId))).length===2);if(shared){const others=ps.filter(p=>p.id!==shared.id).sort((a,b)=>a.id.localeCompare(b.id));return [others[0],shared,others[1]];}}if(ps.length===2&&blocks.length>1&&index<blocks.length/2&&!ps.some(p=>p.branch==='core')&&!(ps.some(p=>p.branch==='father')&&ps.some(p=>p.branch==='mother')))return ps.slice().reverse();return ps;}),counts=new Map();
  for(const p of people){const key=[...new Set(parents.get(p.id)||[])].sort().join('|');if(key)counts.set(key,(counts.get(key)||0)+1);}
  const origin=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]||'';
  const key=origin?'origin:'+origin:'members:'+people.map(p=>p.id).sort().join('|');
  const names=origin?origin.split('|').map(id=>byId.get(id)?.name).filter(Boolean):people.map(p=>p.name);
  const orderedBlocks=blocks.map(ps=>people.filter(p=>ps.some(q=>q.id===p.id)));
  const originIds=origin?origin.split('|'):[],anchors=orderedBlocks.map(ps=>ps.filter(p=>(parents.get(p.id)||[]).some(id=>originIds.includes(id))).flatMap(p=>parents.get(p.id)||[]));
  const sharedOriginIds=orderedBlocks.length>1&&anchors.every(ids=>ids.length)?originIds.filter(id=>anchors.every(ids=>ids.includes(id))):[];
  const recordedPartners=data.relations.some(r=>r.type==='spouse'&&people.some(p=>p.id===r.fromId)&&people.some(p=>p.id===r.toId));
  return {key,people,blocks:orderedBlocks,originIds,sharedOriginIds,label:blocks.length>1?'Powiązane rodziny':people.length===2?(recordedPartners?'Partnerzy: ':'Rodzice wspólnych dzieci: ')+people.map(p=>p.name).join(' · '):people.length===1?people[0].name:'Powiązane osoby — osobne rodziny',color:familyColor(origin||key)};
 });
}

// A marriage can join two sibling cohorts into one placement block. Background
// panels must still distinguish each person's family of origin, especially at
// the focal parents' bridge between the paternal and maternal sides.
export function familyPanels(data,list){const {tags,parents}=originTags(data,list,true),panels=[];for(const group of familyClusters(data,list)){const roots=[...new Set(group.people.map(p=>tags.get(p.id)).filter(Boolean))];if(!roots.length||group.people.length===2&&group.blocks.length===1){panels.push(group);continue;}const assigned=new Set();for(const root of roots){const anchors=group.people.filter(p=>tags.get(p.id)===root),anchorIds=new Set(anchors.map(p=>p.id)),people=group.people.filter(p=>anchorIds.has(p.id)||!tags.has(p.id)&&!assigned.has(p.id)&&group.blocks.some(block=>block.some(q=>anchorIds.has(q.id))&&block.some(q=>q.id===p.id)));for(const p of people)assigned.add(p.id);const shared=[...(parents.get(anchors[0].id)||[])].filter(id=>anchors.every(p=>parents.get(p.id)?.has(id))).sort(),blocks=group.blocks.map(b=>b.filter(p=>people.some(q=>q.id===p.id))).filter(b=>b.length);panels.push({...group,key:'panel:'+root,people,blocks,sharedOriginIds:shared,color:familyColor(root),label:'Rodzeństwo i ich rodziny'});}const unassigned=group.people.filter(p=>!assigned.has(p.id));if(unassigned.length)panels.push({...group,key:group.key+':other',people:unassigned,sharedOriginIds:[],blocks:group.blocks.map(b=>b.filter(p=>unassigned.some(q=>q.id===p.id))).filter(b=>b.length),label:'Powiązane osoby'});}return panels;}

export function routeFamilies(people,relations,width=244,height=150){
 const byId=new Map(people.map(p=>[p.id,p])),visible=relations.filter(r=>r.type==='parent'&&byId.has(r.fromId)&&byId.has(r.toId)),children=new Map();
 for(const r of visible){if(!children.has(r.toId))children.set(r.toId,[]);children.get(r.toId).push(r);}
 const groups=new Map();
 for(const [childId,rs] of children){const parentIds=rs.map(r=>r.fromId).sort(),key=parentIds.join('|')+'@'+byId.get(childId).y;if(!groups.has(key))groups.set(key,{key,parentIds,parents:parentIds.map(id=>byId.get(id)),children:[],relations:[]});const f=groups.get(key);f.children.push(byId.get(childId));f.relations.push(...rs);}
 const families=[...groups.values()],buckets=new Map();
 for(const f of families){const xs=f.parents.map(p=>p.x+width/2),childXs=f.children.map(p=>p.x+width/2);f.x=xs.reduce((a,b)=>a+b,0)/xs.length;f.sy=Math.max(...f.parents.map(p=>p.y+height));f.ey=Math.min(...f.children.map(p=>p.y));f.join=f.sy+16;f.minX=Math.min(f.x,...xs,...childXs);f.maxX=Math.max(f.x,...xs,...childXs);f.color=familyColor(f.parentIds.join('|'));f.tentative=f.relations.some(r=>r.status==='tentative');const key=f.sy+'|'+f.ey;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(f);}
 for(const list of buckets.values()){
  const ends=[];list.sort((a,b)=>a.minX-b.minX||a.key.localeCompare(b.key));
  for(const f of list){let track=ends.findIndex(end=>end+24<f.minX);if(track<0)track=ends.length;ends[track]=f.maxX;f.track=track;}
  const step=Math.min(10,Math.max(2,(list[0].ey-list[0].sy-82)/Math.max(1,ends.length-1)));
  for(const f of list){f.join=f.sy+12+f.track*step;f.bus=f.sy+36+f.track*step;}
 }
 for(const f of families){
  const xs=f.parents.map(p=>p.x+width/2),cx=f.children.map(p=>p.x+width/2);
  f.paths=f.parents.map(p=>`M ${p.x+width/2} ${p.y+height} V ${f.join}`);
  if(xs.length>1)f.paths.push(`M ${Math.min(...xs)} ${f.join} H ${Math.max(...xs)}`);
  f.paths.push(`M ${f.x} ${f.join} V ${f.bus}`);
  f.paths.push(`M ${Math.min(f.x,...cx)} ${f.bus} H ${Math.max(f.x,...cx)}`);
  f.paths.push(...f.children.map(p=>`M ${p.x+width/2} ${f.bus} V ${p.y}`));
  f.junctions=[...(xs.length>1?[{x:f.x,y:f.join}]:[]),...(cx.length>1?cx.map(x=>({x,y:f.bus})):[])];
  f.relationPaths=f.relations.map(r=>{const p=byId.get(r.fromId),c=byId.get(r.toId);return {relation:r,d:`M ${p.x+width/2} ${p.y+height} V ${f.join} H ${f.x} V ${f.bus} H ${c.x+width/2} V ${c.y}`};});
 }
 return families;
}

