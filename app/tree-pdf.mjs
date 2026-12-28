import {familyConnectionStyles} from './connection-evidence.mjs';
import {genderOf} from './gender.mjs';
import {roundedConnector} from './connector-style.mjs';
import {shieldStubs} from './card-ports.mjs';
import {unionLabel,compactUnionLabel} from './union-status.mjs';
import {shapePath,normalizedShape,CARD_STATUS_LABELS} from './card-geometry.mjs';
import {familyPanelScene,familyRoutingAreas} from './family-panel-scene.mjs';
import {PDFDocument,rgb,fontkit} from './pdf-vendor.mjs';
import {FONT_BASE64} from './pdf-font.mjs';
import {layoutFamily} from './layout.mjs';
import {fullTreeRoutes} from './orthogonal-routes.mjs';
import {householdPositions} from './family-view.mjs';

const W=244,H=150,INK='#342b2e',MUTED='#756b6d',WINE='#702c43',GREEN='#4e7469';
const color=hex=>{const s=hex.replace('#','');return rgb(parseInt(s.slice(0,2),16)/255,parseInt(s.slice(2,4),16)/255,parseInt(s.slice(4,6),16)/255);};
const decode=base64=>Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
export function treeScene(data,ids,positions=null,labels=null){
 const wanted=new Set(ids),people=data.people.filter(p=>wanted.has(p.id));
 if(!people.length)throw Error('W tym zakresie nie ma osób.');
 positions??=layoutFamily(data,people);
 const visible=people.map(p=>({...p,...positions[p.id]})),routes=fullTreeRoutes(data,visible,{avoidAreas:familyRoutingAreas(data,visible)}),panels=familyPanelScene(data,visible),points=[...visible.flatMap(p=>[{x:p.x-24,y:p.y-85},{x:p.x+W+24,y:p.y+H+28}]),...routes.paths.flatMap(p=>p.points),...routes.families.map(f=>({x:f.hub.x+284,y:f.hub.y+42}))];
 const minX=Math.min(...points.map(p=>p.x),...visible.map(p=>p.x-224)),minY=Math.min(...points.map(p=>p.y)),maxX=Math.max(...points.map(p=>p.x)),maxY=Math.max(...points.map(p=>p.y));
 return {people:visible,routes,panels,bounds:{minX,minY,width:maxX-minX,height:maxY-minY},labels};
}
function wrap(text,font,size,width,maxLines=10){
 const words=String(text||'').split(/\s+/),lines=[];let line='';
 for(const word of words){if(font.widthOfTextAtSize((line?line+' ':'')+word,size)<=width){line+=(line?' ':'')+word;continue;}if(line)lines.push(line);line='';for(const c of word){if(font.widthOfTextAtSize(line+c,size)>width){lines.push(line);line='';}line+=c;}}
 if(line)lines.push(line);
 if(lines.length>maxLines)throw Error('Tekst jest za długi, aby zachować czytelność: '+text);
 return lines;
}
async function drawScene(doc,page,font,scene,box,{photos=true,references=null,shape='rounded'}={}){
 const b=scene.bounds,scale=Math.min(box.width/b.width,box.height/b.height),offsetX=box.x+(box.width-b.width*scale)/2,offsetY=box.y+(box.height-b.height*scale)/2,tx=x=>offsetX+(x-b.minX)*scale,ty=y=>page.getHeight()-offsetY-(y-b.minY)*scale;
 const text=(value,x,y,size=12,hex=INK,width=220,maxLines=3,leading=size+4)=>{const lines=wrap(value,font,size*scale,width*scale,maxLines);lines.forEach((line,i)=>page.drawText(line,{x:tx(x),y:ty(y+i*leading),size:size*scale,font,color:color(hex)}));return lines.length;};
 const line=(s,hex,thickness=2,dashes=undefined)=>page.drawLine({start:{x:tx(s.x1),y:ty(s.y1)},end:{x:tx(s.x2),y:ty(s.y2)},thickness:thickness*scale,color:color(hex),dashArray:dashes?.map(v=>v*scale)});
 const rectangle=(x,y,w,h,fill,border=null)=>page.drawRectangle({x:tx(x),y:ty(y+h),width:w*scale,height:h*scale,color:color(fill),...(border?{borderColor:color(border),borderWidth:.8*scale}:{})});
 const globalLeft=Math.min(...scene.people.map(p=>p.x)),rows=[...new Set(scene.people.map(p=>p.row))].sort((a,b)=>a-b);
 for(const [index,row] of rows.entries()){
  const ps=scene.people.filter(p=>p.row===row),y=Math.min(...ps.map(p=>p.y))-65,left=Math.min(...ps.map(p=>p.x)),right=Math.max(...ps.map(p=>p.x+W)),meta=ps[0],title=scene.labels?.[row]||(meta.section==='known'?'Pokolenie '+(index+1):meta.section==='candidate'?'Kandydaci':'Nieustalone');
  text(title,globalLeft-210,y,13,WINE,155,3);
 }
 for(const panel of scene.panels)rectangle(panel.x,panel.y,panel.width,panel.height,panel.fill||'#ded3e5');
 for(const f of scene.routes.families)for(const {d,dashed} of familyConnectionStyles(f))page.drawSvgPath(roundedConnector(d),{x:offsetX-b.minX*scale,y:page.getHeight()-offsetY+b.minY*scale,scale,borderWidth:2.4,borderColor:color(f.color),borderDashArray:dashed?[6,5]:undefined});
 // Name each tentative relationship by stable person IDs when routes share segments.
 const tentativeCounts=new Map(),peopleById=new Map(scene.people.map(p=>[p.id,p]));
 for(const record of scene.routes.records){const rel=record.relation;if(!['parent','spouse'].includes(rel.type)||rel.status!=='tentative')continue;const family=scene.routes.families.find(f=>f.key===record.familyKey),child=rel.type==='parent'?peopleById.get(rel.toId):null;if(!family)continue;const key=child?.id||family.key,index=tentativeCounts.get(key)||0;tentativeCounts.set(key,index+1);const x=child?child.x+8:family.hub.x-70,y=child?child.y-14-index*34:family.hub.y-10-index*34;text('? '+rel.fromId+' → '+rel.toId,x,y,7,'#704d17',220,4,8);}
 for(const record of scene.routes.records.filter(r=>!['parent','spouse'].includes(r.relation.type)&&!r.representedByFamily))for(const segment of record.segments)line(segment,'#9b9288',1,[3,4]);
 for(const bridge of scene.routes.bridges){
  line({x1:bridge.x-6,y1:bridge.y,x2:bridge.x+6,y2:bridge.y},'#ffffff',8);line({x1:bridge.x,y1:bridge.y-9,x2:bridge.x,y2:bridge.y+9},bridge.underColor,2);
  page.drawSvgPath(`M ${bridge.x-6} ${bridge.y} Q ${bridge.x} ${bridge.y-12} ${bridge.x+6} ${bridge.y}`,{x:offsetX-b.minX*scale,y:page.getHeight()-offsetY+b.minY*scale,scale,borderWidth:2,borderColor:color(bridge.color)});
 }
 for(const f of scene.routes.families){
  page.drawCircle({x:tx(f.hub.x),y:ty(f.hub.y),size:3.5*scale,color:color(f.color)});
  rectangle(f.hub.x+12,f.hub.y+10,260,26,'#ffffff');
  let label=f.parents.map(p=>p.name.split(' ')[0]).join(' i ')+(unionLabel(f.spouse)?' · '+compactUnionLabel(f.spouse):'')+(f.code?' · '+f.code:'');if(font.widthOfTextAtSize(label,10.5)>244){while(label&&font.widthOfTextAtSize(label+'…',10.5)>244)label=label.slice(0,-1);label=label.trimEnd()+'…';}text(label,f.hub.x+18,f.hub.y+28,10.5,f.color,244,1);
 }
 // Paint tight label backgrounds above connectors, keeping headers readable.
 for(const panel of scene.panels){let label=panel.label;const max=panel.width-24;if(font.widthOfTextAtSize(label,9)>max){while(label&&font.widthOfTextAtSize(label+'…',9)>max)label=label.slice(0,-1);label=label.trimEnd()+'…';}const labelWidth=Math.min(max,font.widthOfTextAtSize(label,9)+8);rectangle(panel.x+9,panel.y+6,labelWidth,16,panel.fill);text(label,panel.x+12,panel.y+18,9,'#58465f',max,1);}
 let minNameSize=15;
 for(const p of scene.people){
  const shield=shape==='shield',surface='#fffdfb';
  if(shield)for(const stub of shieldStubs(scene.routes,p))line({x1:p.x+stub.x1,y1:p.y+stub.y1,x2:p.x+stub.x2,y2:p.y+stub.y2},stub.color,2,stub.dashes?stub.dashes.split(' ').map(Number):undefined);
  page.drawSvgPath(shapePath(shape),{x:tx(p.x),y:ty(p.y),scale,color:color(surface),borderColor:color('#bdacb7'),borderWidth:1.1});
  // Deliberately no decorative stripe: only recorded connectors meet the card.
  const centered=(value,y,size=11,hex=MUTED,width=192,maxLines=2,leading=size+3)=>{
   const lines=wrap(value,font,size,width,maxLines);for(const [i,label] of lines.entries())text(label,p.x+(W-font.widthOfTextAtSize(label,size))/2,p.y+y+i*leading,size,hex,width,1);return lines.length;
  };
  const gender=({male:'♂',female:'♀',other:'◈'})[genderOf(p)],meta=[p.id,gender,(p.sources||[]).length+' źr.'].filter(Boolean).join(' · ');
  centered(shield?meta+' · '+(CARD_STATUS_LABELS[p.status]||'Nieustalone'):meta,shield?-16:18,shield?7:7.5,MUTED,180,1);
  let nameWidth=shield?120:192;
  if(photos&&p.photo&&/^data:image\/(jpeg|png);base64,/.test(p.photo)){
   try{const png=p.photo.startsWith('data:image/png'),image=await(png?doc.embedPng(decode(p.photo.split(',')[1])):doc.embedJpg(decode(p.photo.split(',')[1]))),longName=wrap(p.name,font,15,132).length>2,side=longName?24:30,factor=Math.min(side/image.width,side/image.height),left=shield?(W-side)/2:(longName?10:18),top=shield?10:26;page.drawImage(image,{x:tx(p.x+left)+(side-image.width*factor)*scale/2,y:ty(p.y+top+side)+(side-image.height*factor)*scale/2,width:image.width*factor*scale,height:image.height*factor*scale});nameWidth=shield?120:(longName?164:132);}catch{/* Damaged photographs never replace readable names. */}
  }
  let nameSize=15,nameLines=wrap(p.name,font,nameSize,nameWidth);
  if(nameLines.length>2){nameSize=12.5;nameLines=wrap(p.name,font,nameSize,nameWidth);}
  if(nameLines.length>3)throw Error('Pełna nazwa nie mieści się na czytelnej karcie PDF: '+p.name+'. Dane osoby nie zostały zmienione.');
  minNameSize=Math.min(minNameSize,nameSize);const baseline=shield?(nameLines.length>2?52:58):(nameLines.length>2?35:39),leading=nameLines.length>2?13:17;
  centered(p.name,baseline,nameSize,INK,nameWidth,3,leading);
  if(p.maiden)centered('z domu '+p.maiden,shield?88:72,shield?7:9,MUTED,shield?112:192,1);
  const birthLines=centered(p.birth?'ur. '+p.birth:'Data nieustalona',shield?100:85,shield?7:11,'#55464c',shield?112:192,2,shield?7:12);
  if(p.death)centered('zm. '+p.death,(shield?100:85)+birthLines*(shield?7:12),shield?7:11,'#55464c',shield?112:192,2,shield?7:12);
  if(!shield)centered(CARD_STATUS_LABELS[p.status]||'Nieustalone',134,9.5,MUTED,140,1);
  const refs=references?.get(p.id);if(refs?.length){const label='Str. '+refs.slice(0,3).join(', ')+(refs.length>3?'…':'');centered(label,shield?-5:143,7,MUTED,100,1);}

 }
 return {scale,nameSize:minNameSize*scale};
}
export function atlasPlans(data,ids,{maxChildren=4,rowStep=330}={}){
 const scene=treeScene(data,ids),plans=[],covered=new Set(),seenPeople=new Set();
 for(const family of scene.routes.families.slice().sort((a,b)=>a.base-b.base||a.hub.x-b.hub.x)){
  const chunks=family.childIds.length?Array.from({length:Math.ceil(family.childIds.length/maxChildren)},(_,i)=>family.childIds.slice(i*maxChildren,i*maxChildren+maxChildren)):[[]];
  for(const [i,children] of chunks.entries()){
   const household={...family,childIds:children},members=[...family.parentIds,...children],positions=householdPositions(data,household,W,292,rowStep);
   plans.push({title:family.parents.map(p=>p.name).join(' + ')+(unionLabel(family.spouse,{date:true})?' · '+unionLabel(family.spouse,{date:true}):'')+(chunks.length>1?' ('+(i+1)+'/'+chunks.length+')':''),ids:members,positions,labels:{0:children.length?'Rodzice':'Para',1:'Dzieci'}});for(const id of members)seenPeople.add(id);
  }
 }
 const markCovered=()=>{covered.clear();for(const plan of plans){const set=new Set(plan.ids);for(const relation of data.relations)if(set.has(relation.fromId)&&set.has(relation.toId))covered.add(relation.id);}};markCovered();
 for(const relation of scene.routes.records.map(record=>record.relation))if(!covered.has(relation.id)){
  const a=data.people.find(p=>p.id===relation.fromId),b=data.people.find(p=>p.id===relation.toId),vertical=['parent','uncle'].includes(relation.type),positions={[a.id]:{x:vertical?0:-292,y:0,row:0,lane:'core',section:'known',generation:0},[b.id]:{x:0,y:vertical?rowStep:0,row:vertical?1:0,lane:'core',section:'known',generation:vertical?1:0}};
  plans.push({title:({sibling:'Rodzeństwo',cousin:'Kuzynostwo',secondCousin:'Kuzynostwo 2. stopnia',uncle:'Wujek / ciocia',relative:'Powiązanie do weryfikacji',parent:'Rodzic i dziecko',spouse:'Para'})[relation.type]+' · '+a.name+' / '+b.name,ids:[a.id,b.id],positions,labels:{0:'Zapisane powiązanie',1:'Zapisane powiązanie'}});seenPeople.add(a.id);seenPeople.add(b.id);markCovered();
 }
 const detached=ids.filter(id=>!seenPeople.has(id));
 for(let i=0;i<detached.length;i+=maxChildren){const chunk=detached.slice(i,i+maxChildren),positions={};chunk.forEach((id,j)=>positions[id]={x:j*292,y:0,row:0,lane:'core',section:'unknown',generation:null});plans.push({title:'Osoby bez połączenia w wybranym zakresie',ids:chunk,positions,labels:{0:'Brak ustalonego połączenia'}});}
 return plans;
}
export async function createTreePdf(data,{ids=data.people.filter(p=>p.branch!=='candidate').map(p=>p.id),format='poster',title='Drzewo Rodziny',photos=true,positions=null,shape='rounded'}={}){
 shape=normalizedShape(shape);const doc=await PDFDocument.create();doc.registerFontkit(fontkit);const font=await doc.embedFont(decode(FONT_BASE64),{subset:true});doc.setTitle(title);doc.setAuthor('Drzewo Rodziny');doc.setSubject('Drzewo genealogiczne - dane i niepewność zachowane');const metrics=[];
 const heading=(page,caption,subtitle,index,count)=>{
  page.drawText('DRZEWO RODZINY',{x:38,y:page.getHeight()-32,size:9,font,color:color(WINE)});
  const lines=wrap(caption,font,20,page.getWidth()-76,3);lines.forEach((value,i)=>page.drawText(value,{x:38,y:page.getHeight()-66-i*24,size:20,font,color:color(INK)}));
  const sub=wrap(subtitle,font,9.5,page.getWidth()-76,2);sub.forEach((value,i)=>page.drawText(value,{x:38,y:page.getHeight()-90-(lines.length-1)*24-i*14,size:9.5,font,color:color(MUTED)}));
  page.drawLine({start:{x:38,y:42},end:{x:page.getWidth()-38,y:42},thickness:.6,color:color('#ded6ce')});
  page.drawText('Przerywana: niepewne powiązania · ? ID → ID: konkretna relacja · łuk: skrzyżowanie',{x:38,y:26,size:8,font,color:color(MUTED)});
  if(count>1)page.drawText(index+' / '+count,{x:page.getWidth()-80,y:26,size:8,font,color:color(MUTED)});
  return 108+(lines.length-1)*24+(sub.length-1)*14;
 };
 if(format==='poster'||format==='tiles'){
  const scene=treeScene(data,ids,positions),scale=.82,width=Math.max(842,scene.bounds.width*scale+76),height=Math.max(595,scene.bounds.height*scale+176);
  if(width>14000||height>14000)throw Error('Drzewo jest za duże na jeden plakat. Wybierz książkę A4, atlas A3 lub mniejszy zakres.');
  const page=doc.addPage([width,height]),top=heading(page,title,ids.length+' osób · '+scene.routes.records.length+' zapisanych powiązań · plakat całego zakresu',1,1);
  metrics.push(await drawScene(doc,page,font,scene,{x:38,y:top,width:width-76,height:height-top-50},{photos,shape}));
  if(format==='tiles'){
   // Embed clipped poster regions into numbered A4 pages in reading order.
   const pageWidth=841.89,pageHeight=595.28,margin=24,footer=24,tileWidth=pageWidth-2*margin,tileHeight=pageHeight-2*margin-footer;
   const columns=Math.ceil(width/tileWidth),rows=Math.ceil(height/tileHeight),count=columns*rows;
   if(count>300)throw Error('Plakat wymaga zbyt wielu kartek A4. Wybierz mniejszy zakres lub książkę rodzinną.');
   for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const left=col*tileWidth,right=Math.min(width,left+tileWidth),upper=height-row*tileHeight,lower=Math.max(0,upper-tileHeight);
    const image=await doc.embedPage(page,{left,bottom:lower,right,top:upper}),sheet=doc.addPage([pageWidth,pageHeight]);
    sheet.drawPage(image,{x:margin,y:pageHeight-margin-(upper-lower),width:right-left,height:upper-lower});
    sheet.drawText('Plakat · rząd '+(row+1)+'/'+rows+' · kolumna '+(col+1)+'/'+columns+' · strona '+(row*columns+col+1)+'/'+count,{x:margin,y:14,size:8,font,color:color(MUTED)});
   }
   doc.removePage(0);
  }
 }else if(format==='atlas'||format==='book'){
  const book=format==='book',plans=atlasPlans(data,ids,book?{maxChildren:2,rowStep:270}:{}),contentsPages=book?Math.ceil(plans.length/10):0,indexPages=Math.ceil(ids.length/22),count=contentsPages+plans.length+indexPages,pageSize=book?[841.89,595.28]:[1190.55,841.89],references=new Map();
  plans.forEach((plan,i)=>{for(const id of plan.ids){if(!references.has(id))references.set(id,[]);references.get(id).push(contentsPages+i+1);}});
  for(let i=0;i<contentsPages;i++){
   const page=doc.addPage(pageSize),top=heading(page,i===0?title:'Spis rodzin - dalszy ciąg','Książka rodzinna A4 · '+ids.length+' osób · stałe ID i odsyłacze łączą diagramy na kolejnych stronach',i+1,count);
   page.drawText('RODZINA / ZAPISANE POWIĄZANIE',{x:38,y:page.getHeight()-top-10,size:9,font,color:color(WINE)});page.drawText('STRONA',{x:page.getWidth()-88,y:page.getHeight()-top-10,size:9,font,color:color(WINE)});
   for(const [j,plan] of plans.slice(i*10,(i+1)*10).entries()){
    const y=page.getHeight()-top-35-j*32,lines=wrap(plan.title,font,10.5,page.getWidth()-168,2);
    lines.forEach((value,k)=>page.drawText(value,{x:38,y:y-k*12,size:10.5,font,color:color(INK)}));page.drawText(String(contentsPages+i*10+j+1),{x:page.getWidth()-76,y,size:10.5,font,color:color(WINE)});
   }
  }
  for(const [i,plan] of plans.entries()){
   const page=doc.addPage(pageSize),number=contentsPages+i+1,top=heading(page,plan.title,'Te same ID oznaczają te same osoby. Nieustalone daty i powiązania pozostają oznaczone.',number,count),scene=treeScene(data,plan.ids,plan.positions,plan.labels),refs=new Map(plan.ids.map(id=>[id,(references.get(id)||[]).filter(page=>page!==number)]));
   const metric=await drawScene(doc,page,font,scene,{x:38,y:top,width:pageSize[0]-76,height:pageSize[1]-top-50},{photos,references:refs,shape});
   if(metric.nameSize<10)throw Error('Ten diagram nie mieści się czytelnie. Wybierz atlas A3, plakat lub mniejszy zakres.');metrics.push(metric);
  }
  const indexPeople=data.people.filter(p=>ids.includes(p.id)).sort((a,b)=>a.name.localeCompare(b.name,'pl'));
  for(let i=0;i<indexPages;i++){const page=doc.addPage(pageSize),top=heading(page,'Indeks osób i stron','Pełne odsyłacze do diagramów; skrót na karcie pokazuje pierwsze trzy strony.',contentsPages+plans.length+i+1,count);for(const [j,p] of indexPeople.slice(i*22,(i+1)*22).entries()){const y=page.getHeight()-top-20-j*18;page.drawText(p.id+' · '+p.name,{x:38,y,size:9.5,font,color:color(INK)});page.drawText((references.get(p.id)||[]).join(', '),{x:page.getWidth()-200,y,size:9.5,font,color:color(MUTED)});}}

 }else throw Error('Nieznany format PDF.');
 return {shape,bytes:await doc.save(),pageCount:doc.getPageCount(),metrics};
}

