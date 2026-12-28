import {parentRole as declaredParentRole} from './perspective.mjs';
import {familyClusters} from './families.mjs';
// Visual placement only. This module never adds or changes family relationships.
export const LAYOUT_VERSION='family-median-8';
export const CARD_WIDTH=244, CARD_HEIGHT=150, COLUMN_STEP=292, ROW_STEP=360;
export function generationMap(data,focusId='P001'){
  const graph=new Map(data.people.map(p=>[p.id,[]]));
  for(const r of data.relations){
    if(!graph.has(r.fromId)||!graph.has(r.toId)||r.type==='relative')continue;
    const delta=['parent','uncle'].includes(r.type)?1:0;
    graph.get(r.fromId).push([r.toId,delta]);graph.get(r.toId).push([r.fromId,-delta]);
  }
  const levels=new Map(),queue=[];
  if(graph.has(focusId)){levels.set(focusId,3);queue.push(focusId);}
  for(let i=0;i<queue.length;i++)for(const [next,delta] of graph.get(queue[i]))if(!levels.has(next)){levels.set(next,levels.get(queue[i])+delta);queue.push(next);}
  return levels;
}
export const generationTitle=g=>({0:'Pradziadkowie i ich pokolenie',1:'Dziadkowie i ich pokolenie',2:'Rodzice, wujkowie i ciocie',3:'Dzieci, rodzeństwo i kuzyni',4:'Następne pokolenie'})[g]||'Dalsze pokolenie';
export function ancestorPeople(data,focusId='P001',count=3,includeSiblings=false){
  const ids=new Set(),queue=[[focusId,0]];
  for(let i=0;i<queue.length;i++){const [id,depth]=queue[i];if(ids.has(id))continue;ids.add(id);if(depth<count-1)for(const r of data.relations)if(r.type==='parent'&&r.toId===id)queue.push([r.fromId,depth+1]);}
  if(includeSiblings){const parents=data.relations.filter(r=>r.type==='parent'&&r.toId===focusId).map(r=>r.fromId);for(const r of data.relations){if(r.type==='parent'&&parents.includes(r.fromId))ids.add(r.toId);if(r.type==='sibling'&&(r.fromId===focusId||r.toId===focusId))ids.add(r.fromId===focusId?r.toId:r.fromId);}}
  return data.people.filter(p=>ids.has(p.id)&&p.branch!=='candidate');
}
export function layoutAncestors(data,people,focusId='P001'){
  const visible=new Set(people.map(p=>p.id)),byId=new Map(data.people.map(p=>[p.id,p])),positions={},generations=generationMap(data,focusId),depths=new Map();
  const parents=id=>data.relations.filter(r=>r.type==='parent'&&r.toId===id&&visible.has(r.fromId)).map(r=>r.fromId).sort((a,b)=>{const side=parentId=>{const role=declaredParentRole(data,data.relations.find(r=>r.type==='parent'&&r.toId===id&&r.fromId===parentId));return role==='mother'?1:role==='father'?-1:byId.get(parentId)?.branch==='mother'?1:0;};return side(a)-side(b)||a.localeCompare(b);});
  const widths=new Map();function width(id,path=new Set()){if(path.has(id))return 1;if(widths.has(id))return widths.get(id);const next=new Set(path).add(id),ps=parents(id),w=ps.length?ps.reduce((sum,p)=>sum+width(p,next),0):1;widths.set(id,w);return w;}
  function place(id,start,depth,path=new Set()){if(path.has(id))return;const w=width(id),g=generations.get(id)??3-depth;depths.set(id,depth);if(positions[id])return;positions[id]={x:Math.round((start+w/2)*COLUMN_STEP-CARD_WIDTH/2),y:g*ROW_STEP,generation:generations.get(id)??null,row:g,lane:side(byId.get(id)),section:generations.has(id)?'known':'unknown'};let cursor=start;for(const p of parents(id)){place(p,cursor,depth+1,new Set(path).add(id));cursor+=width(p);}}
  place(focusId,-width(focusId)/2,0);
  const focus=positions[focusId]||{x:0,y:3*ROW_STEP,generation:3,row:3,lane:'core',section:'known'};
  let siblingIndex=0;for(const p of people)if(!positions[p.id]){const offset=(Math.floor(siblingIndex/2)+1)*COLUMN_STEP*(siblingIndex%2===0?1:-1);siblingIndex++;const generation=generations.get(p.id)??focus.row;
    const next=freePosition(positions,p.id,focus.x+offset,generation*ROW_STEP);
    positions[p.id]={...focus,...next,row:generation,generation,lane:side(p)};}
  return positions;
}
export function readableView(people,w,h,focusId='P001'){
  if(!people.length)return {x:40,y:40,scale:1};
  const minX=Math.min(...people.map(p=>p.x)),maxX=Math.max(...people.map(p=>p.x+CARD_WIDTH)),minY=Math.min(...people.map(p=>p.y)),maxY=Math.max(...people.map(p=>p.y+CARD_HEIGHT));
  const fits=(w-100)/(maxX-minX)>=.9&&(h-110)/(maxY-minY)>=.9;
  const scale=fits?1:Math.max(.82,Math.min(1,(h-100)/(ROW_STEP+CARD_HEIGHT)));
  if(fits)return {scale,x:(w-(maxX-minX)*scale)/2-minX*scale,y:(h-(maxY-minY)*scale)/2-minY*scale+10};
  const focus=people.find(p=>p.id===focusId)||people.find(p=>p.id==='P001')||people[0];
  return {scale,x:w/2-(focus.x+CARD_WIDTH/2)*scale,y:(maxY>focus.y+CARD_HEIGHT?h/2:Math.max(CARD_HEIGHT/2+35,h-110))-(focus.y+CARD_HEIGHT/2)*scale};
}
function side(p){return p.id==='P002'?'father':p.id==='P003'?'mother':p.branch==='mother'?'mother':p.branch==='candidate'?'candidate':p.branch==='core'||p.branch==='other'?'core':'father';}
export function layoutFamily(data,people=data.people,focusId='P001',{refine=true}={}){
  const generations=generationMap(data,focusId),positions={},rows=new Map(),parents=new Map();
  for(const r of data.relations.filter(r=>r.type==='parent')){if(!parents.has(r.toId))parents.set(r.toId,[]);parents.get(r.toId).push(r.fromId);}
  const unknownBase=Math.max(4,...generations.values())+1,depth=new Map(data.people.filter(p=>!generations.has(p.id)&&p.branch!=='candidate').map(p=>[p.id,0]));
  for(let pass=0;pass<depth.size;pass++){let changed=false;for(const r of data.relations)if(r.type==='parent'&&depth.has(r.fromId)&&depth.has(r.toId)&&depth.get(r.toId)<=depth.get(r.fromId)){depth.set(r.toId,depth.get(r.fromId)+1);changed=true;}if(!changed)break;}
  const candidateRow=unknownBase+Math.max(0,...depth.values())+1;
  for(const p of people){const g=generations.get(p.id),row=g??(p.branch==='candidate'?candidateRow:unknownBase+(depth.get(p.id)||0));if(!rows.has(row))rows.set(row,[]);rows.get(row).push(p);}
  const rowUnits=new Map();
  for(const [row,list] of [...rows].sort((a,b)=>a[0]-b[0])){
    const groups=familyClusters(data,list);
    const score=group=>{const origin=group.originIds.map(id=>positions[id]?.x+CARD_WIDTH/2).filter(Number.isFinite),xs=origin.length?origin:group.people.flatMap(p=>(parents.get(p.id)||[]).map(id=>positions[id]?.x+CARD_WIDTH/2).filter(Number.isFinite));if(xs.length)return xs.reduce((a,b)=>a+b,0)/xs.length;return group.people.some(p=>side(p)==='core')?0:group.people.some(p=>side(p)==='mother')?1000:-1000;};
    groups.sort((a,b)=>score(a)-score(b)||a.key.localeCompare(b.key));
    // Couples are inseparable units. A wider gap separates siblings' own
    // households; another gap separates unrelated family cohorts.
    const units=groups.flatMap(group=>group.blocks.map((members,i)=>({group,members,width:CARD_WIDTH+(members.length-1)*COLUMN_STEP,gap:i?78:120})));
    rowUnits.set(row,units);const total=units.reduce((sum,u,i)=>sum+u.width+(i?u.gap:0),0);let cursor=-total/2;
    for(const unit of units){if(unit!==units[0])cursor+=unit.gap;unit.left=cursor;unit.members.forEach((p,j)=>positions[p.id]={x:Math.round(cursor+j*COLUMN_STEP),y:row*ROW_STEP,generation:generations.get(p.id)??null,row,lane:side(p),section:generations.has(p.id)?'known':p.branch==='candidate'?'candidate':'unknown',familyKey:unit.group.key});cursor+=unit.width;}
  }
  // Bounded bidirectional barycentre sweeps minimise parent/child wire length.
  // Weighted isotonic regression enforces gaps without breaking sibling order
  // or separating partners. Keep the best complete placement, never facts.
  const neighbors=new Map(people.map(p=>[p.id,[]]));
  for(const r of data.relations)if(r.type==='parent'&&neighbors.has(r.fromId)&&neighbors.has(r.toId)){neighbors.get(r.fromId).push(r.toId);neighbors.get(r.toId).push(r.fromId);}
  // Count inversions between adjacent generations. Sort shared starts by
  // destination so that a parent's own fan is not counted as crossing.
  const links=data.relations.filter(r=>r.type==='parent'&&positions[r.fromId]&&positions[r.toId]);
  function crossings(){
    const bands=new Map();
    for(const {fromId,toId} of links){
      const a=positions[fromId],b=positions[toId];
      if(b.row!==a.row+1)continue;
      if(!bands.has(a.row))bands.set(a.row,[]);
      bands.get(a.row).push([a.x,b.x]);
    }
    let count=0;
    for(const pairs of bands.values()){
      pairs.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
      const rank=new Map([...new Set(pairs.map(p=>p[1]))].sort((a,b)=>a-b).map((x,i)=>[x,i+1]));
      const seen=new Int32Array(rank.size+1);
      pairs.forEach(([,x],i)=>{
        count+=i;
        for(let j=rank.get(x);j;j-=j&-j)count-=seen[j];
        for(let j=rank.get(x);j<seen.length;j+=j&-j)seen[j]++;
      });
    }
    return count;
  }
  const secondary=data.relations.filter(r=>!['parent','spouse'].includes(r.type)&&positions[r.fromId]&&positions[r.toId]);
  const distance=r=>Math.abs(positions[r.fromId].x-positions[r.toId].x);
  const cost=()=>crossings()*COLUMN_STEP*2+links.reduce((sum,r)=>{const dx=distance(r);return sum+dx+dx*dx/(3*COLUMN_STEP);},0)+2*secondary.reduce((sum,r)=>sum+distance(r),0)+8*Math.max(0,...links.map(distance),...secondary.map(distance));
  let best=Object.fromEntries(Object.entries(positions).map(([id,p])=>[id,{...p}])),bestCost=cost();
  const ordered=[...rowUnits.keys()].sort((a,b)=>a-b);
  // Try the original order and two orders by child count. A couple can bridge large
  // families; move households as units, never splitting partners.
  const baseline=best;
  const initial=new Map([...rowUnits].map(([row,units])=>[row,units.slice()]));
  for(const direction of [0,1,-1]){
   for(const [id,p] of Object.entries(baseline))positions[id]={...p};
   for(const [row,units] of initial)rowUnits.set(row,units.slice());
   for(let pass=0;pass<10;pass++){
    for(const row of pass%2?ordered.slice().reverse():ordered){const units=rowUnits.get(row),pools=[],prefix=[];let cursor=0;
      // Sweep entire cohorts towards the row just visited. Partners and
      // sibling blocks stay together, even when two branches trade places.
      if(pass>=1||direction){
        const groups=new Map();
        for(const unit of units){
          if(!groups.has(unit.group))groups.set(unit.group,[]);
          groups.get(unit.group).push(unit);
        }
        const orderedGroups=[...groups.values()].map(block=>{
          if(direction&&block.length>1){
            if(pass%2===0&&pass>0){
              const ancestry=u=>u.members.flatMap(p=>neighbors.get(p.id)).map(id=>positions[id]).filter(p=>p.row<row);
              const keys=new Map(block.map(u=>{
                const ps=ancestry(u);
                return [u,ps.length?ps.reduce((s,p)=>s+p.x,0)/ps.length:positions[u.members[0].id].x];
              }));
              block.sort((a,b)=>keys.get(a)-keys.get(b));
            }else if(pass===0){
              const weights=new Map(block.map(u=>[u,u.members.reduce((n,p)=>n+neighbors.get(p.id).filter(id=>positions[id].row>row).length,0)]));
              block.sort((a,b)=>direction*(weights.get(a)-weights.get(b)));
            }else if(pass%2){
              const center=u=>{
                const xs=u.members.flatMap(p=>neighbors.get(p.id)).map(id=>positions[id]).filter(p=>p.row>row);
                return xs.length?xs.reduce((s,p)=>s+p.x,0)/xs.length:positions[u.members[0].id].x;
              };
              const anchors=new Map(block.map(u=>[u,center(u)]));
              block.sort((a,b)=>anchors.get(a)-anchors.get(b));
            }
          }
          const members=block.flatMap(u=>u.members);
          const xs=members.flatMap(p=>neighbors.get(p.id))
            .map(id=>positions[id]).filter(p=>p.row===row+(pass%2?1:-1))
            .map(p=>p.x).sort((a,b)=>a-b);
          const mid=xs.length/2;
          const target=xs.length?(xs[Math.floor(mid)]+xs[Math.ceil(mid)-1])/2:
            (positions[members[0].id].x+positions[members.at(-1).id].x)/2;
          return {block,target};
        });
        orderedGroups.sort((a,b)=>a.target-b.target);
        units.splice(0,units.length,...orderedGroups.flatMap(g=>g.block));
      }
      units.forEach((u,i)=>{if(i)cursor+=units[i-1].group===u.group?78:120;prefix[i]=cursor;const targets=u.members.flatMap((p,j)=>neighbors.get(p.id).map(id=>positions[id].x-j*COLUMN_STEP));const target=targets.length?targets.reduce((a,b)=>a+b,0)/targets.length:u.left;const weight=Math.max(.15,targets.length);pools.push({start:i,end:i,value:target-cursor,weight});while(pools.length>1&&pools.at(-2).value>pools.at(-1).value){const b=pools.pop(),a=pools.pop(),w=a.weight+b.weight;pools.push({start:a.start,end:b.end,value:(a.value*a.weight+b.value*b.weight)/w,weight:w});}cursor+=u.width;});
      for(const pool of pools)for(let i=pool.start;i<=pool.end;i++){const u=units[i];u.left=prefix[i]+pool.value;u.members.forEach((p,j)=>positions[p.id].x=Math.round(u.left+j*COLUMN_STEP));}
    }
    // Align a single parent with the midpoint of their children's span
    // when the row has room. Respect the adjacent households' clearance.
    for(const row of ordered.slice().reverse()){
      const units=rowUnits.get(row);
      units.forEach((unit,i)=>{
        if(unit.members.length!==1)return;
        const id=unit.members[0].id;
        const children=neighbors.get(id).map(key=>positions[key]).filter(p=>p.row===row+1);
        if(children.length<2)return;
        const xs=children.map(p=>p.x);
        const mid=Math.round((Math.min(...xs)+Math.max(...xs))/2);
        const prev=units[i-1],next=units[i+1];
        const left=prev?positions[prev.members.at(-1).id].x+CARD_WIDTH+(prev.group===unit.group?78:120):-Infinity;
        const right=next?positions[next.members[0].id].x-CARD_WIDTH-(next.group===unit.group?78:120):Infinity;
        unit.left=positions[id].x=Math.max(left,Math.min(right,mid));
      });
    }
    const next=cost();if(next<bestCost){bestCost=next;best=Object.fromEntries(Object.entries(positions).map(([id,p])=>[id,{...p}]));}
  }
  }
  // Refine whole cohorts locally without separating partners or siblings.
  // Every accepted move reduces a score that also penalises the longest link.
  for(const [id,p] of Object.entries(best))positions[id]={...p};
  const quality=()=>cost();
  let current=quality();
  const peaks=()=>({parent:Math.max(0,...links.map(distance)),all:Math.max(0,...links.map(distance),...secondary.map(distance))});let currentPeaks=peaks();
  const cohorts=new Map();
  for(const [row,units] of initial){
    const grouped=new Map();for(const u of units){if(!grouped.has(u.group.key))grouped.set(u.group.key,[]);grouped.get(u.group.key).push(...u.members.map(p=>p.id));}
    cohorts.set(row,[...grouped.values()].sort((a,b)=>positions[a[0]].x-positions[b[0]].x));
  }
  const limits=ids=>({left:Math.min(...ids.map(id=>positions[id].x)),right:Math.max(...ids.map(id=>positions[id].x+CARD_WIDTH))});
  const shift=(ids,delta)=>{for(const id of ids)positions[id].x+=delta;};
  if(refine&&people.length<=200&&links.length+secondary.length<=1000)for(let pass=0;pass<3;pass++){
    let changed=false;
    for(const row of pass%2?ordered.slice().reverse():ordered){const groups=cohorts.get(row);
      // Swap neighbouring whole groups only when the complete score improves.
      for(let i=0;i<groups.length-1;i++){
        const a=groups[i],b=groups[i+1],A=limits(a),B=limits(b),da=B.right-A.right,db=A.left-B.left;
        shift(a,da);shift(b,db);const next=quality(),nextPeaks=peaks();
        if(next+1<current&&nextPeaks.parent<=currentPeaks.parent&&nextPeaks.all<=currentPeaks.all){current=next;currentPeaks=nextPeaks;groups[i]=b;groups[i+1]=a;changed=true;}else{shift(a,-da);shift(b,-db);}
      }
      // Move a cohort towards connected generations, within existing gaps.
      for(let i=0;i<groups.length;i++){
        const ids=groups[i],box=limits(ids),prev=groups[i-1]&&limits(groups[i-1]),next=groups[i+1]&&limits(groups[i+1]);
        const lower=prev?prev.right+120-box.left:-Infinity,upper=next?next.left-120-box.right:Infinity;
        const offsets=ids.flatMap(id=>neighbors.get(id).map(other=>positions[other].x-positions[id].x)).sort((a,b)=>a-b);if(!offsets.length||lower>upper)continue;
        const candidates=[offsets[Math.floor(offsets.length/2)],offsets.reduce((sum,n)=>sum+n,0)/offsets.length,-COLUMN_STEP,COLUMN_STEP];let bestDelta=0,bestScore=current,bestPeaks=currentPeaks;
        for(const target of candidates){const delta=Math.round(Math.max(lower,Math.min(upper,target)));if(!delta)continue;shift(ids,delta);const score=quality(),candidatePeaks=peaks();shift(ids,-delta);if(score+1<bestScore&&candidatePeaks.parent<=currentPeaks.parent&&candidatePeaks.all<=currentPeaks.all){bestScore=score;bestDelta=delta;bestPeaks=candidatePeaks;}}
        if(bestDelta){shift(ids,bestDelta);current=bestScore;currentPeaks=bestPeaks;changed=true;}
      }
    }
    if(!changed)break;
  }
  best=Object.fromEntries(Object.entries(positions).map(([id,p])=>[id,{...p}]));
  const anchor=best[focusId]?.x??0;for(const p of Object.values(best))p.x-=anchor;
  return best;
}
export function overlaps(a,b,gap=20){return a.x<b.x+(b.width??CARD_WIDTH)+gap&&a.x+(a.width??CARD_WIDTH)+gap>b.x&&a.y<b.y+(b.height??CARD_HEIGHT)+gap&&a.y+(a.height??CARD_HEIGHT)+gap>b.y;}
export function freePosition(positions,id,x,y){const others=Object.entries(positions).filter(([key])=>key!==id).map(([,p])=>p);const requested={x:Math.round(x),y};if(!others.some(p=>overlaps(requested,p)))return requested;
  for(let n=1;n<=others.length+1;n++)for(const direction of [1,-1]){const candidate={x:Math.round(x)+direction*n*COLUMN_STEP,y};if(!others.some(p=>overlaps(candidate,p)))return candidate;}
  return {x:Math.max(0,...others.map(p=>p.x))+COLUMN_STEP,y};
}
export function layoutSignature(data,people){const ids=new Set(people.map(p=>p.id));return JSON.stringify([LAYOUT_VERSION,'cohort-2',people.map(p=>[p.id,p.branch]),data.relations.filter(r=>ids.has(r.fromId)||ids.has(r.toId)).map(r=>[r.fromId,r.toId,r.type,r.type==='parent'?declaredParentRole(data,r):null])]);}

