// Round presentation corners only. Routing vertices, record IDs and endpoints stay intact.
export function roundedConnector(d,radius=6){
 if(/[CQALSZ]/i.test(d.replace(/M/g,'')))return d;
 const tokens=d.match(/[MHV]|-?\d+(?:\.\d+)?/g);if(!tokens)return d;const points=[];let x=0,y=0;
 for(let i=0;i<tokens.length;){const command=tokens[i++];if(command==='M'){x=Number(tokens[i++]);y=Number(tokens[i++]);}else if(command==='H')x=Number(tokens[i++]);else if(command==='V')y=Number(tokens[i++]);else return d;points.push({x,y});}
 if(points.length<3)return d;let out=`M ${points[0].x} ${points[0].y}`;
 for(let i=1;i<points.length-1;i++){const a=points[i-1],b=points[i],c=points[i+1],before=Math.hypot(b.x-a.x,b.y-a.y),after=Math.hypot(c.x-b.x,c.y-b.y),r=Math.min(radius,before/2,after/2);if(!r||a.x===b.x&&b.x===c.x||a.y===b.y&&b.y===c.y){out+=` L ${b.x} ${b.y}`;continue;}const p={x:b.x+(a.x-b.x)*r/before,y:b.y+(a.y-b.y)*r/before},q={x:b.x+(c.x-b.x)*r/after,y:b.y+(c.y-b.y)*r/after};out+=` L ${p.x} ${p.y} Q ${b.x} ${b.y} ${q.x} ${q.y}`;}
 const end=points.at(-1);return out+` L ${end.x} ${end.y}`;
}
