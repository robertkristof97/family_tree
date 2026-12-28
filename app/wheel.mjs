import {escapeHtml as esc} from './model.mjs';
import {parentRole} from './perspective.mjs';

export function sectors(data,root,depth,mode='ancestors'){
 if(mode==='descendants')return descendantSectors(data,root,depth);
 const people=new Map(data.people.filter(p=>p.branch!=='candidate').map(p=>[p.id,p]));
 const parents=new Map(), rank={father:0,unknown:1,mother:2};
 for(const r of data.relations){
  if(r.type!=='parent'||!people.has(r.fromId)||!people.has(r.toId))continue;
  if(!parents.has(r.toId))parents.set(r.toId,[]);
  parents.get(r.toId).push(r);
 }
 const result=[];
 function visit(id,level,start,end,path,tone,edge){
  const person=people.get(id);
  result.push({person,level,start,end,tone,edge});
  if(level>=depth)return;
  const links=(parents.get(id)||[]).filter(r=>!path.includes(r.fromId))
    .sort((a,b)=>rank[parentRole(data,a)]-rank[parentRole(data,b)]||a.id.localeCompare(b.id));
  if(links.length<2){
   if(links.length&&parentRole(data,links[0])==='mother')links.unshift(null);
   while(links.length<2)links.push(null);
  }
  const span=(end-start)/links.length;
  links.forEach((r,i)=>visit(r?.fromId,level+1,start+i*span,start+(i+1)*span,
    [...path,r?.fromId],level?tone:i,r));
 }
 if(people.has(root))visit(root,0,-90,270,[root],0);
 return result;
}

// Traverse recorded parent-child links and preserve repeated paths.
export function descendantSectors(data,root,depth){
 const people=new Map(data.people.filter(p=>p.branch!=='candidate').map(p=>[p.id,p])),children=new Map(),result=[];
 for(const r of data.relations)if(r.type==='parent'&&people.has(r.fromId)&&people.has(r.toId)){if(!children.has(r.fromId))children.set(r.fromId,[]);if(!children.get(r.fromId).some(e=>e.toId===r.toId))children.get(r.fromId).push(r);}
 const links=(id,path)=>(children.get(id)||[]).filter(r=>!path.has(r.toId)).sort((a,b)=>(people.get(a.toId).birth||'9999').localeCompare(people.get(b.toId).birth||'9999')||people.get(a.toId).name.localeCompare(people.get(b.toId).name,'pl')||a.toId.localeCompare(b.toId));
 function weight(id,level,path){if(level>=depth)return 1;const next=links(id,path);return next.length?next.reduce((sum,r)=>sum+weight(r.toId,level+1,new Set([...path,r.toId])),0):1;}
 function visit(id,level,start,end,path,tone,edge){result.push({person:people.get(id),level,start,end,tone,edge});if(level>=depth)return;const next=links(id,path),weights=next.map(r=>weight(r.toId,level+1,new Set([...path,r.toId]))),total=weights.reduce((a,b)=>a+b,0);let cursor=start;next.forEach((r,i)=>{const endAngle=cursor+(end-start)*weights[i]/total;visit(r.toId,level+1,cursor,endAngle,new Set([...path,r.toId]),level?tone:i,r);cursor=endAngle;});}
 if(people.has(root))visit(root,0,-90,270,new Set([root]),0);return result;
}

const point=(r,a)=>[r*Math.cos(a*Math.PI/180),r*Math.sin(a*Math.PI/180)];
const cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
function slice({person,level,start,end,tone,edge},index,showPhotos=false){
 const r=94+level*115,inner=r-115,mid=(start+end)/2;
 const middle=(start+end)/2,large=end-start>180?1:0;
 const path=level?(end-start>=359.999?'<path fill-rule="evenodd" d="M'+point(r,start)+' A '+r+' '+r+' 0 1 1 '+point(r,middle)+' A '+r+' '+r+' 0 1 1 '+point(r,end)+' Z M'+point(inner,start)+' A '+inner+' '+inner+' 0 1 0 '+point(inner,middle)+' A '+inner+' '+inner+' 0 1 0 '+point(inner,end)+' Z"/>':'<path d="M'+point(inner,start)+' A '+inner+' '+inner+' 0 '+large+' 1 '+point(inner,end)+' L'+point(r,end)+' A '+r+' '+r+' 0 '+large+' 0 '+point(r,start)+' Z"/>'):'<circle r="94"/>';
 const [x,y]=level?point(r-57,mid):[0,0];
 const width=level?Math.min(110,(end-start)*inner*Math.PI/180):155;
 const angle=level&&width<108?mid:0;
 const uncertain=['tentative','unknown','candidate'].includes(edge?.status);
 const color=!level?'#702c43':!person?'#edece8':'hsl('+[163,345,37,206][tone%4]+' 35% '+(92-level*3)+'%)';
 const full=person?.name||'Brak danych';
 const words=full.split(/\s+/),max=level?12:17;
 const lines=width<22?[]:width<56?[cut(full,12)]:[cut(words.shift(),max),cut(words.join(' '),max),person?.birth?.match(/\d{4}/)?.[0]||''].filter(Boolean);
 const angleText=angle>90&&angle<270?angle+180:angle;
 const photo=showPhotos&&width>=56&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(person?.photo||'')?person.photo:null;
 const portrait=photo?'<defs><clipPath id="wheel-photo-'+index+'"><circle cx="0" cy="-23" r="18"/></clipPath></defs><image x="-18" y="-41" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#wheel-photo-'+index+')" href="'+esc(photo)+'"/>':'';
 return `<g fill="${color}" ${person?'data-sector="'+index+'" role="button" tabindex="0" aria-label="'+esc(full)+'"':''}>
 <title>${esc(full)}</title><g class="wedge ${uncertain?'uncertain':''}">${path}</g>
 <g transform="translate(${x} ${y}) rotate(${angleText})">${portrait}<text transform="translate(0 ${photo?24:0})" fill="${!level?'white':person?'#2d3331':'#777570'}" text-anchor="middle" font-size="${level?14:16}">
 ${lines.map((s,i)=>'<tspan x="0" y="'+(5+(i-(lines.length-1)/2)*17)+'" textLength="'+Math.min(s.length*(level?8:9),level?89:146)+'" lengthAdjust="spacingAndGlyphs">'+esc(s)+'</tspan>').join('')}</text></g></g>`;
}

export function openWheel(host,data,initial,{canExport=false}={}){
 const options=data.people.filter(p=>p.branch!=='candidate').sort((a,b)=>a.name.localeCompare(b.name,'pl'));
 host.innerHTML=`<div class="wheel-tools"><label>W centrum <select aria-label="Osoba w centrum koła">${options.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' · '+esc(p.id)+'</option>').join('')}</select></label>
 <label>Kierunek <select aria-label="Kierunek koła"><option value="ancestors">Przodkowie</option><option value="descendants">Potomkowie</option></select></label><label>Pokolenia <select aria-label="Liczba pokoleń">${[2,3,4,5,6].map(n=>'<option>'+n+'</option>').join('')}</select></label>
 <button type="button" aria-label="Pomniejsz">−</button><button type="button" aria-label="Dopasuj">100%</button><button type="button" aria-label="Powiększ">+</button><label class="wheel-photo-toggle"><input type="checkbox" aria-label="Pokaż zdjęcia w kole"> Zdjęcia</label><button type="button" data-wheel-pdf>PDF koła</button></div>
 <div class="wheel-map"></div><div class="wheel-info" aria-live="polite"></div><p class="wheel-export-status" role="status" aria-live="polite"></p>`;
 const [center,mode,count]=host.querySelectorAll('select'),[minus,reset,plus]=host.querySelectorAll('.wheel-tools button');
 const photoToggle=host.querySelector('.wheel-photo-toggle input'),pdfButton=host.querySelector('[data-wheel-pdf]'),status=host.querySelector('.wheel-export-status');
 const map=host.querySelector('.wheel-map'),info=host.querySelector('.wheel-info');
 pdfButton.hidden=!canExport;center.value=initial;count.value='4';
 let zoom=1;
 function scale(next){
  const x=(map.scrollLeft+map.clientWidth/2)/zoom,y=(map.scrollTop+map.clientHeight/2)/zoom;
  zoom=Math.max(1,Math.min(5,next));
  map.firstElementChild.setAttribute('width',zoom*100+'%');
  map.firstElementChild.setAttribute('height',zoom*100+'%');
  map.scrollLeft=x*zoom-map.clientWidth/2;map.scrollTop=y*zoom-map.clientHeight/2;
  reset.textContent=Math.round(zoom*100)+'%';minus.disabled=zoom===1;plus.disabled=zoom===5;
 }
 function draw(){
  const cells=sectors(data,center.value,Number(count.value)-1,mode.value),size=100+115*(Number(count.value)-1);
  map.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[-size,-size,size*2,size*2].join(' ')+'" aria-label="'+(mode.value==='ancestors'?'Koło przodków':'Koło potomków')+'">'+cells.map((cell,index)=>slice(cell,index,photoToggle.checked)).join('')+'</svg>';
  scale(1);
  function select(index){
   const {person:p,edge,level}=cells[index];
   map.querySelector('.chosen')?.classList.remove('chosen');
   map.querySelector('[data-sector="'+index+'"]').classList.add('chosen');
   const notes=[p.birth&&'ur. '+p.birth,p.death&&'zm. '+p.death,edge?.parentage==='adoptive'&&'adopcja',['tentative','candidate','unknown'].includes(edge?.status)&&'do potwierdzenia'].filter(Boolean);
   info.innerHTML='<strong>'+esc(p.name)+'</strong> '+esc(notes.join(' · '))+
    (level?'<button type="button">Ustaw w centrum</button>':'<small>Wybierz osobę, aby zobaczyć jej dane. Szare pola: brak danych w tym widoku.</small>')+
    '<button type="button" data-open-person="'+esc(p.id)+'">Profil</button>';
   if(level)info.querySelector('button').onclick=()=>{center.value=p.id;draw();};
  }
  map.onclick=e=>{const node=e.target.closest('[data-sector]');if(node)select(+node.dataset.sector);};
  map.onkeydown=e=>{if(['Enter',' '].includes(e.key)&&e.target.hasAttribute('data-sector')){e.preventDefault();select(+e.target.dataset.sector);}};
  select(0);
 }
 center.onchange=mode.onchange=count.onchange=photoToggle.onchange=draw;
 minus.onclick=()=>scale(zoom/1.5);plus.onclick=()=>scale(zoom*1.5);reset.onclick=()=>scale(1);
 pdfButton.onclick=async()=>{pdfButton.disabled=true;status.textContent='Przygotowywanie PDF…';try{await exportWheelPdf(map.querySelector('svg'),host.ownerDocument,mode.value);status.textContent='PDF został pobrany.';}catch(error){status.textContent='Nie udało się przygotować PDF: '+(error.message||'spróbuj ponownie.');}finally{pdfButton.disabled=false;}};
 draw();
}

/** Rasterize the self-contained wheel locally, then embed it in a PDF page. */
export async function exportWheelPdf(svg,doc,mode){
 const win=doc.defaultView,clone=svg.cloneNode(true);
 clone.setAttribute('width','2400');clone.setAttribute('height','2400');
 clone.querySelectorAll('.chosen').forEach(el=>el.classList.remove('chosen'));
 const style=doc.createElementNS('http://www.w3.org/2000/svg','style');
 style.textContent='text{font-family:system-ui,sans-serif}.wedge{stroke:white;stroke-width:3}.uncertain{stroke:#9b6b22;stroke-dasharray:6 4}';
 clone.insertBefore(style,clone.firstChild);
 const raw=new win.XMLSerializer().serializeToString(clone),url=win.URL.createObjectURL(new win.Blob([raw],{type:'image/svg+xml;charset=utf-8'}));
 try{
  const image=await new Promise((resolve,reject)=>{const img=new win.Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Nie można odczytać obrazu koła.'));img.src=url;});
  const canvas=doc.createElement('canvas');canvas.width=2400;canvas.height=2400;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Przeglądarka nie obsługuje rysowania PDF.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0);
  const bytes=Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0));
  const {PDFDocument}=await import('./pdf-vendor.mjs');const pdf=await PDFDocument.create(),page=pdf.addPage([842,842]),picture=await pdf.embedPng(bytes);page.drawImage(picture,{x:16,y:16,width:810,height:810});
  const output=await pdf.save(),download=win.URL.createObjectURL(new win.Blob([output],{type:'application/pdf'}));try{const a=doc.createElement('a');a.href=download;a.download=mode==='descendants'?'kolo-potomkow.pdf':'kolo-przodkow.pdf';a.click();}finally{win.setTimeout(()=>win.URL.revokeObjectURL(download),60000);}
 }finally{win.URL.revokeObjectURL(url);}
}
