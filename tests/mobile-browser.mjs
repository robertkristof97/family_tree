// Run the actual application at a phone viewport using synthetic family data.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';

const candidates=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/opt/google/chrome/chrome','/usr/bin/chromium','/usr/bin/chromium-browser'];
let browserPath='';
for(const candidate of candidates)if(existsSync(candidate)){browserPath=candidate;break;}
if(!browserPath)throw Error('A Chromium browser is required for the mobile viewport check.');
const base=path.resolve('app'),styles=JSON.parse(await fs.readFile('ui-styles.json','utf8')),css=(await Promise.all(styles.sources.map(name=>fs.readFile(path.join(base,name),'utf8')))).join('\n');
const person=(id,name)=>({id,name,gender:id==='P001'?'male':id==='P002'?'female':'unknown',birth:id==='P001'?'01.03.1938':'',death:id==='P001'?'10.09.2015':'',status:'reported',living:id==='P001'?'deceased':'unknown',branch:'other',place:'',x:0,y:0,sources:[],links:[],photo:id==='P001'?'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=':''});
const seed={schemaVersion:1,seedVersion:'mobile-fixture',people:[person('P001','Jan Testowy'),person('P002','Anna Testowa'),person('P003','Piotr Testowy')],relations:[{id:'R001',fromId:'P002',toId:'P001',type:'parent',status:'tentative',sources:[]},{id:'R002',fromId:'P003',toId:'P001',type:'parent',status:'reported',sources:[]}],sources:[],reviews:[],trash:[],log:[],changes:[],retiredIds:{},pendingRelations:[],unplacedSurnames:[],sharedPositions:{}};
// A separate synthetic tree exercises several households and crossings.
function largeFixture(){const people=Array.from({length:24},(_,i)=>person('P'+String(i+1).padStart(3,'0'),'Test Person '+(i+1))),relations=[];let serial=0;const add=(a,b,type)=>relations.push({id:'L'+(++serial),fromId:people[a].id,toId:people[b].id,type,status:'reported',sources:[]});for(let i=8;i<16;i++){const k=Math.floor((i-8)/2)*2;add(k,i,'parent');add(k+1,i,'parent');}for(let i=0;i<4;i++)add(i*2,i*2+1,'spouse');const perm=[0,5,2,7,4,1,6,3];for(let i=0;i<4;i++){const a=8+perm[2*i],b=8+perm[2*i+1];add(a,b,'spouse');for(let k=0;k<2;k++){const child=16+2*i+k;add(a,child,'parent');add(b,child,'parent');}}add(8,14,'cousin');return {...seed,seedVersion:'large-synthetic-fixture',people,relations};}
const largeSeed=largeFixture();
const server=http.createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname,name=pathname==='/'?'index.html':pathname.slice(1);
 if(name==='seed.js'){res.writeHead(200,{'Content-Type':'application/javascript'});const fixture=req.headers.cookie?.includes('fixture=large')?largeSeed:seed;res.end('window.FAMILY_SEED='+JSON.stringify(fixture)+';');return;}
 if(name==='shared-config.js'){res.writeHead(200,{'Content-Type':'application/javascript'});res.end("window.KRONIKA_RUNTIME={mode:'local'};");return;}
 if(name==='ui.css'){res.writeHead(200,{'Content-Type':'text/css'});res.end(css);return;}
 if(!/^[A-Za-z0-9._-]+$/.test(name))throw Error('Invalid path');const data=await fs.readFile(path.join(base,name));const ext=path.extname(name),type=({'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml'})[ext]||'application/octet-stream';res.writeHead(200,{'Content-Type':type});res.end(data);
 }catch{res.writeHead(404);res.end('Not found');}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
await fs.mkdir('tmp',{recursive:true});
const temp=await fs.mkdtemp(path.resolve('tmp/mobile-profile-'));
const chrome=spawn(browserPath,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+temp,'about:blank'],{stdio:['ignore','ignore','pipe']});
let stderr='';chrome.stderr.on('data',chunk=>{stderr+=chunk.toString();});
let ws;
try{
 let port;
 for(let i=0;i<120;i++){try{port=Number((await fs.readFile(path.join(temp,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break;}catch{}if(chrome.exitCode!==null)break;await delay(250);}
 if(!port)throw Error('Could not start Chromium: '+stderr.slice(-1000));
 const version=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();
 ws=new WebSocket(version.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let sequence=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',event=>{const message=JSON.parse(event.data);if(message.id){const p=pending.get(message.id);if(!p)return;pending.delete(message.id);message.error?p.reject(Error(message.error.message)):p.resolve(message.result);}else if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description||JSON.stringify(message.params.exceptionDetails));});
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
 const target=await send('Target.createTarget',{url:'about:blank'}),session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
 const cmd=(method,params={})=>send(method,params,session);
 const evaluate=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 const wait=async(expression,label)=>{for(let i=0;i<120;i++){if(await evaluate(expression))return;await delay(250);}throw Error('Timed out waiting for '+label);};
 const clickOutside=async selector=>{const point=await evaluate(`(()=>{const d=document.querySelector('${selector}'),r=d.getBoundingClientRect();return [[2,2],[innerWidth-2,2],[2,innerHeight-2],[innerWidth-2,innerHeight-2]].map(([x,y])=>({x,y})).find(p=>p.x<r.left||p.x>=r.right||p.y<r.top||p.y>=r.bottom)})()`);assert(point,'Dialog must leave a backdrop to click');await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});};
 await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await cmd('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});await wait("document.documentElement.dataset.appReady==='true'",'application startup');
 assert.equal(await evaluate("document.body.dataset.controlsLayout"),'drawer');
 assert.equal(await evaluate("document.body.dataset.branch"),'all','The full available tree should be the initial view');
 const nesting=await evaluate(`(()=>{const e=document.createElement('div');e.className='family-island family-unit';e.innerHTML='<span class="family-panel-label">Decorative inner frame</span>';document.querySelector('#familyBands').append(e);const style=getComputedStyle(e),label=getComputedStyle(e.firstElementChild),result={background:style.backgroundColor,border:style.borderTopWidth,label:label.display};e.remove();return result;})()`);assert.equal(nesting.background,'rgba(0, 0, 0, 0)');assert.equal(nesting.border,'0px');assert.equal(nesting.label,'none');
 assert(await evaluate("getComputedStyle(document.querySelector('#mobileSaveState')).display !== 'none'"),'Save status should be visible on a phone');
 for(const shape of ['rounded','capsule','shield','bevel']){
  await evaluate(`document.querySelector('#cardShape').value='${shape}';document.querySelector('#cardShape').dispatchEvent(new Event('change',{bubbles:true}))`);
  assert.equal(await evaluate("document.documentElement.dataset.cardShape"),shape,'Each saved shape must remain selectable');
 }
 await evaluate("document.querySelector('#cardShape').value='shield';document.querySelector('#cardShape').dispatchEvent(new Event('change',{bubbles:true}))");
 await cmd('Page.reload');await wait("performance.getEntriesByType('navigation')[0]?.type==='reload' && document.documentElement.dataset.appReady==='true'",'application reload');
 assert.equal(await evaluate("document.documentElement.dataset.cardShape"),'shield','Card shape must survive a reload');
 await evaluate("document.querySelector('#showPersonGaps').checked=true;document.querySelector('#showPersonGaps').dispatchEvent(new Event('change',{bubbles:true}))");
 await evaluate("document.querySelector('[data-presentation=graph]').click()");await delay(500);await evaluate("document.querySelector('#centerRobert').click()");
 await wait("!!document.querySelector('#nodes [data-person=P001]')",'centred person');
 console.log('Portrait fixture state:',JSON.stringify(await evaluate("({seedPhoto:!!window.FAMILY_SEED.people[0].photo,node:document.querySelector('#nodes [data-person=P001]').outerHTML.slice(0,1200)})")));
 await wait("!!document.querySelector('#nodes [data-person=P001] .card-portrait img')",'saved portrait');await delay(300);
 assert.equal(await evaluate("document.querySelector('#nodes [data-person=P001] .node-name').hasAttribute('title')"),false,'Hover must not cover the diagram with a native name tooltip');assert(await evaluate("document.querySelector('#nodes [data-person=P001]').getAttribute('aria-label').includes('Jan Testowy')"),'Full name remains accessible');
 const shieldInfo=await evaluate(`(()=>{const n=document.querySelector('#nodes [data-person=P001]'),p=n.querySelector('.card-portrait'),r=n.getBoundingClientRect(),a=p.getBoundingClientRect(),img=p.querySelector('img');return {shape:n.querySelector('[data-card-outline]').getAttribute('d'),offset:(a.left+a.width/2)-(r.left+r.width/2),fit:getComputedStyle(img).objectFit,photo:img.getAttribute('src').startsWith('data:image/png;base64,')};})()`);
 const menuInside=await evaluate(`(()=>{const n=document.querySelector('#nodes [data-person=P001]'),nr=n.getBoundingClientRect(),b=n.querySelector('[data-card-menu]').getBoundingClientRect(),scale=nr.width/244;return {left:(b.left-nr.left)/scale,right:(b.right-nr.left)/scale};})()`);assert(menuInside.left>=47&&menuInside.right<=197,'Shield menu touch target must stay inside the shield sides');
 assert(shieldInfo.shape.includes('122 149'),'Shield must have a pointed lower edge');assert(Math.abs(shieldInfo.offset)<1,'Portrait must be centred on the card');assert.equal(shieldInfo.fit,'cover');assert(shieldInfo.photo,'The saved photo must remain visible');
 assert(await evaluate("(()=>{const n=document.querySelector('#nodes [data-person=P001]'),m=n.querySelector('.node-meta').getBoundingClientRect(),r=n.getBoundingClientRect();return m.bottom<=r.top+130 && m.left>=r.left+65 && m.right<=r.right-65})()"),'Shield badges should sit above the tip');
 assert(await evaluate("(()=>{const n=document.querySelector('#nodes [data-person=P001]');return !!n.querySelector('.node-meta .status-badge') && !!n.querySelector('.node-meta .person-gap-indicator')})()"),'Both status and missing-data badges remain available');
 for(const shape of ['rounded','capsule','shield','bevel']){
  await evaluate(`document.querySelector('#cardShape').value='${shape}';document.querySelector('#cardShape').dispatchEvent(new Event('change',{bubbles:true}))`);
  const dates=await evaluate(`(()=>{const n=document.querySelector('#nodes [data-person=P001]'),el=n.querySelector('.node-dates'),rows=[...el.querySelectorAll(':scope > span')],r=rows.map(e=>e.getBoundingClientRect()),outline=('${shape}'==='rounded'?n:n.querySelector('[data-card-outline]')).getBoundingClientRect(),meta=n.querySelector('.node-meta').getBoundingClientRect();return {count:rows.length,text:rows.map(e=>e.textContent),titles:rows.map(e=>e.title),widths:rows.map(e=>({scroll:e.scrollWidth,client:e.clientWidth})),first:r[0]&&{top:r[0].top,bottom:r[0].bottom,left:r[0].left,right:r[0].right},second:r[1]&&{top:r[1].top,bottom:r[1].bottom,left:r[1].left,right:r[1].right},outline:{left:outline.left,right:outline.right},metaTop:meta.top,wrap:getComputedStyle(el).flexWrap};})()`);
  assert.equal(dates.count,2,shape+' must show both dates');assert(dates.text[0].includes('01.03.1938')&&dates.text[1].includes('10.09.2015'),shape+' must keep both full dates');assert(dates.widths.every(w=>w.scroll<=w.client+1),shape+' dates must not be clipped');assert(dates.first.bottom<=dates.second.top+.5,shape+' dates must use separate rows');assert(dates.first.left>=dates.outline.left&&dates.second.right<=dates.outline.right,shape+' dates must remain inside the outline');assert(dates.second.bottom<=dates.metaTop+.5,shape+' dates must not overlap badges');assert.equal(dates.wrap,'nowrap');
 }
 await evaluate("document.querySelector('#cardShape').value='shield';document.querySelector('#cardShape').dispatchEvent(new Event('change',{bubbles:true}))");
 await wait("document.querySelectorAll('#familyBands .family-island:not(.family-unit)').length>=2",'family group panels');
 const groupStyles=await evaluate(`(()=>{const canvas=getComputedStyle(document.querySelector('#canvas')).backgroundColor;return [...document.querySelectorAll('#familyBands .family-island:not(.family-unit)')].map(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,border:s.borderTopColor,width:parseFloat(s.borderTopWidth),canvas};})})()`);
 console.log('Family group styles:',JSON.stringify(groupStyles));
 const rgb=color=>color.match(/[0-9.]+/g).slice(0,3).map(Number);assert(groupStyles.every(g=>g.width>=1.5&&Math.max(...rgb(g.background).map((v,i)=>Math.abs(v-rgb(g.canvas)[i])))>=25),'Family groups must have clear borders and visibly different fills from the canvas');assert(new Set(groupStyles.map(g=>g.background)).size>=2,'Different family groups should use distinct colours in the fixture');
 const shieldShot=await cmd('Page.captureScreenshot',{format:'png'});await fs.writeFile('tmp/mobile-shield.png',Buffer.from(shieldShot.data,'base64'));
 // Check both spaced and unbroken long names at the actual overview zoom.
 await evaluate("for(let i=0;i<5;i++)document.querySelector('#zoomOut').click()");await wait("document.querySelector('#treeView').classList.contains('semantic-overview')",'simplified zoom');
 for(const shape of ['rounded','capsule','shield','bevel']){
  await evaluate(`document.querySelector('#cardShape').value='${shape}';document.querySelector('#cardShape').dispatchEvent(new Event('change',{bubbles:true}))`);
  for(const name of ['Aleksandra Maria Długie-Nazwisko-Testowe','BardzoDlugieNieprzerwaneNazwiskoGenealogiczne']){
   const check=await evaluate(`(()=>{const n=document.querySelector('#nodes [data-person=P001]'),t=n.querySelector('.node-name');t.textContent=${JSON.stringify(name)};const c=n.querySelector('.node-copy'),r=c.getBoundingClientRect(),svg=n.querySelector('[data-card-outline]'),box=('${shape}'==='rounded'?n:svg).getBoundingClientRect(),style=getComputedStyle(t),fill=('${shape}'==='rounded'?getComputedStyle(n).backgroundColor:getComputedStyle(svg).fill),stroke=('${shape}'==='rounded'?getComputedStyle(n).borderTopColor:getComputedStyle(svg).stroke),bg=getComputedStyle(document.querySelector('#canvas')).backgroundColor;return {left:r.left-box.left,right:box.right-r.right,top:r.top-box.top,bottom:box.bottom-r.bottom,overflow:style.overflow,clamp:style.webkitLineClamp,wrap:style.overflowWrap,fullName:n.getAttribute('aria-label'),fill,stroke,bg};})()`);
   assert(check.left>=1&&check.right>=1&&check.top>=1&&check.bottom>=1,shape+' overview name must fit inside the silhouette');assert.equal(check.overflow,'hidden');assert.equal(check.clamp,'2');assert.equal(check.wrap,'anywhere');assert(check.fullName.includes('Jan Testowy'),'Full name remains available to assistive technology');const luminance=color=>{const values=color.match(/[0-9.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return values[0]*.2126+values[1]*.7152+values[2]*.0722;};const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};assert(contrast(check.fill,check.bg)>=1.25,'Card surface should stand out from the canvas');assert(contrast(check.stroke,check.bg)>=3,'Card outline should be distinguishable from the canvas');
  }
  if(shape==='shield'){const overview=await cmd('Page.captureScreenshot',{format:'png'});await fs.writeFile('tmp/overview-shield.png',Buffer.from(overview.data,'base64'));}
 }
 await evaluate("document.querySelector('#nodes [data-person=P001] .node-name').textContent='Jan Testowy';document.querySelector('#centerRobert').click()");
 await evaluate("document.querySelector('#cardShape').value='rounded';document.querySelector('#cardShape').dispatchEvent(new Event('change',{bubbles:true}))");
 await evaluate("document.querySelector('[data-presentation=graph]').click(); document.querySelector('#branchPicker').value='all'; document.querySelector('#branchPicker').dispatchEvent(new Event('change',{bubbles:true}));");
 await wait("!!document.querySelector('#nodes [data-card-menu=P001]')",'tree cards');
 await wait("!!document.querySelector('#familyMarkers [data-relation-preview=R001]')",'individual tentative marker');
 const familyLabels=await evaluate("Array.from(document.querySelectorAll('#familyMarkers .family-code'),b=>({label:b.getAttribute('aria-label'),fontSize:getComputedStyle(b).fontSize,html:b.outerHTML.slice(0,400)}))");console.log('Family labels:',JSON.stringify(familyLabels));assert(familyLabels.length&&familyLabels.every(b=>b.label&&parseFloat(b.fontSize)>=12),'Family labels must be readable and accessible');
 const labelKey=await evaluate("document.querySelector('#familyMarkers [data-family-details]').dataset.familyDetails");await evaluate("document.querySelector('#familyMarkers [data-family-details]').click()");await wait("document.querySelector('#modal').open && document.querySelector('#modal').textContent.includes('Szczegóły rodziny')",'family label details');assert(await evaluate("document.querySelector('#modal').textContent.includes('Anna Testowa') && document.querySelector('#modal').textContent.includes('Piotr Testowy')"),'Full family names should be visible');await evaluate("document.querySelector('#modal [data-close-modal]').click()");
 await evaluate("document.querySelector('#centerRobert').click()");await delay(350);
 const marker=await evaluate(`(()=>{const e=document.querySelector('#familyMarkers button[data-relation-preview=R001]'),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:document.elementFromPoint(x,y)?.closest('[data-relation-preview]')?.dataset.relationPreview};})()`);
 assert.equal(marker.hit,'R001','Tentative relationship control must be reachable by touch');
 await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:marker.x,y:marker.y,button:'left',clickCount:1});await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:marker.x,y:marker.y,button:'left',clickCount:1});
 await wait("document.querySelector('#modal').open && document.querySelector('#modal').textContent.includes('Powiązanie R001')",'tentative relationship details');
 assert(await evaluate("document.querySelector('#modal').textContent.includes('Anna Testowa') && document.querySelector('#modal').textContent.includes('Jan Testowy')"));
 await clickOutside('#modal');await wait("!document.querySelector('#modal').open",'relationship dialog to close on backdrop');
 const bounds=await evaluate(`(()=>{const e=document.querySelector('#nodes [data-card-menu=P001]'),r=e.getBoundingClientRect(),nav=document.querySelector('#mobileNavigation').getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,width:r.width,height:r.height,navTop:nav.top,documentWidth:document.documentElement.scrollWidth,viewport:innerWidth,hit:document.elementFromPoint(x,y)?.closest('[data-card-menu]')?.dataset.cardMenu,top:document.elementFromPoint(x,y)?.outerHTML?.slice(0,250),display:getComputedStyle(e).display,visibility:getComputedStyle(e).visibility,pointer:getComputedStyle(e).pointerEvents,scale:document.querySelector('#zoomDisplay').textContent,presentation:document.body.dataset.presentation};})()`);console.log('Mobile card geometry:',JSON.stringify(bounds));
 const treeShot=await cmd('Page.captureScreenshot',{format:'png'});await fs.mkdir('tmp',{recursive:true});await fs.writeFile('tmp/mobile-tree.png',Buffer.from(treeShot.data,'base64'));
 assert.equal(bounds.documentWidth,bounds.viewport,'Mobile page must not overflow horizontally');assert.equal(bounds.hit,'P001','Card action must be reachable by touch');assert(bounds.y<bounds.navTop,'Card action must not sit below mobile navigation');
 await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:bounds.x,y:bounds.y,button:'left',clickCount:1});await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:bounds.x,y:bounds.y,button:'left',clickCount:1});
 await wait("document.querySelector('#modal').open && !!document.querySelector('[data-card-command=relations]')",'card actions');
 assert(await evaluate("['profile','relations','edit','photo','relative'].every(x=>document.querySelector('[data-card-command='+x+']'))"));
 assert.equal(await evaluate("document.querySelector('.brand-copy').textContent.replace(/\\s+/g,'')"),'DrzewoRODZINY');
 const screenshot=await cmd('Page.captureScreenshot',{format:'png'});await fs.mkdir('tmp',{recursive:true});await fs.writeFile('tmp/mobile-check.png',Buffer.from(screenshot.data,'base64'));
 await cmd('Emulation.setDeviceMetricsOverride',{width:320,height:640,deviceScaleFactor:1,mobile:true});await delay(300);
 const narrow=await evaluate(`(()=>{const m=document.querySelector('#modal'),r=m.getBoundingClientRect();return {left:r.left,right:r.right,viewport:innerWidth,documentWidth:document.documentElement.scrollWidth};})()`);
 assert(narrow.left>=0&&narrow.right<=narrow.viewport,'Card actions must fit a narrow phone');assert.equal(narrow.documentWidth,narrow.viewport,'Narrow phone page must not overflow');
 await evaluate("document.querySelector('#modal [data-close-modal]').click();document.querySelector('#treeOptionsToggle').click()");await clickOutside('#treeOptionsDialog');await wait("!document.querySelector('#treeOptionsDialog').open",'tree options to close on backdrop');await evaluate("document.querySelector('#treeOptionsToggle').click();document.querySelector('#qualityTree').click()");
 await wait("!!document.querySelector('#gapField')",'missing-data filters');
 await evaluate("document.querySelector('#gapPersonSearch').value='Jan';document.querySelector('#gapPersonSearch').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#gapField').value='place';document.querySelector('#gapField').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('[data-complete-person=P001]').click();");
 await wait("!!document.querySelector('#personForm')",'person editor');
 await evaluate("document.querySelector('#f-name').value='Jan draft';document.querySelector('#f-name').dispatchEvent(new Event('input',{bubbles:true}))");
 await clickOutside('#modal');
 await wait("!!document.querySelector('#gapField')",'return to missing-data review after backdrop close');
 await evaluate("document.querySelector('[data-complete-person=P001]').click()");await wait("!!document.querySelector('[data-restore-draft]')",'preserved edit draft');
 await evaluate("document.querySelector('[data-restore-draft]').click()");await wait("document.querySelector('#f-name').value==='Jan draft'",'restored edit draft');
 await evaluate("document.querySelector('#modal [data-close-modal]').click()");
 await wait("!!document.querySelector('#gapField')",'return to missing-data review');
 assert.equal(await evaluate("document.querySelector('#gapPersonSearch').value"),'Jan');assert.equal(await evaluate("document.querySelector('#gapField').value"),'place');
 await evaluate("document.querySelector('#modal [data-close-modal]').click();document.querySelector('#nodes [data-card-menu=P001]').click();document.querySelector('[data-card-command=profile]').click();");
 await wait("!document.querySelector('#inspector').hidden",'person profile');
 const profileActions=await evaluate(`(()=>{const root=document.querySelector('#inspector'),box=root.getBoundingClientRect();return [...root.querySelectorAll('.profile-main-actions button')].map(b=>{const r=b.getBoundingClientRect();return {text:b.textContent.trim(),left:r.left,right:r.right,width:r.width,height:r.height,boxLeft:box.left,boxRight:box.right};});})()`);
 assert.equal(profileActions.length,5,'The profile should expose common person actions and family focus');assert(profileActions.every(b=>b.left>=b.boxLeft&&b.right<=b.boxRight&&b.height>=44),'Person actions must fit and remain touch friendly on a narrow phone');
 await evaluate("document.querySelector('[data-action=view-relations]').click()");await wait("document.querySelector('#modal').open && document.querySelector('#modal').textContent.includes('Powiązania')",'profile relationships');await evaluate("document.querySelector('#modal [data-relation-preview=R001]').click();document.querySelector('#modal [data-edit-relation=R001]').click();document.querySelector('#relationParentRole').value='mother';document.querySelector('#relationParentRole').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#relationForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))");await wait("document.querySelector('#relationChangePreview') && !document.querySelector('#relationChangePreview').hidden",'relationship change preview');assert(await evaluate("document.querySelector('#relationChangePreview').textContent.includes('Matka')"));assert.equal(await evaluate("document.documentElement.scrollWidth"),320,'Relationship preview must fit a narrow phone');await evaluate("document.querySelector('#modal [data-close-modal]').click()");
 await evaluate("document.querySelector('[data-focus-family=P001]').click()");await wait("document.querySelector('#treeContext').textContent.includes('Bliska rodzina') && !document.querySelector('#focusBack').hidden",'focused family');assert.equal(await evaluate("document.querySelector('#householdTitle').textContent.includes('Jan Testowy')"),true);await evaluate("document.querySelector('#focusBack').click()");assert.equal(await evaluate("document.body.dataset.branch"),'all','Return should restore the full tree');await evaluate("document.querySelector('#nodes [data-card-menu=P001]').click();document.querySelector('[data-card-command=profile]').click()");await wait("!document.querySelector('#inspector').hidden",'restored person profile');
 await evaluate("document.querySelector('#mobileMore').click();document.querySelector('#recentPeople').click()");
 await wait("document.querySelector('#modal').open && document.querySelector('#modal').textContent.includes('Ostatnio oglądane')",'recent people');
 assert(await evaluate("document.querySelector('#modal').textContent.includes('Jan Testowy')"),'Recently viewed profile should be listed');
 await evaluate("document.querySelector('[data-recent-person=P001]').click()");
 await wait("!document.querySelector('#inspector').hidden",'recent person profile');
 assert.equal(await evaluate("document.querySelector('#inspector').dataset.profilePerson"),'P001');
 assert.equal(await evaluate("document.querySelector('#focusBack').hidden"),false,'Recent person navigation should offer a return to the previous tree view');
 await evaluate("document.querySelector('#focusBack').click()");
 assert.equal(await evaluate("document.body.dataset.branch"),'all','Returning from recent people should restore the tree scope');
 assert.equal(await evaluate("document.querySelector('#toast').textContent.includes('Nie udało się przygotować linii')"),false,'Line routing must not report an error during navigation');
 await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});await cmd('Emulation.setTouchEmulationEnabled',{enabled:false});
 await wait("document.body.dataset.controlsLayout==='rail'",'desktop navigation');
 await evaluate("document.querySelector('[data-action=close-inspector]')?.click();document.querySelector('#centerRobert').click()");await delay(400);
 await evaluate("(()=>{const s=document.querySelector('#treeSearch');s.focus();s.value='Testowy';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));})()");
 assert.equal(await evaluate("document.querySelector('#treeSearch').getAttribute('aria-expanded')"),'true');assert(await evaluate("document.querySelector('#searchResults [aria-selected=true]')"),'Keyboard search should highlight a result');
 await evaluate("document.querySelector('#treeSearch').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))");await wait("!document.querySelector('#inspector').hidden",'keyboard search selection');
 assert.equal(await evaluate("document.querySelector('#treeSearch').getAttribute('aria-expanded')"),'false');
 await evaluate("(()=>{const s=document.querySelector('#treeSearch');s.focus();s.value='Testowy';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));})()");assert.equal(await evaluate("document.querySelector('#treeSearch').getAttribute('aria-expanded')"),'false','Escape closes the search suggestions');
 await evaluate("document.querySelector('[data-action=close-inspector]')?.click();document.querySelector('#centerRobert').click()");await delay(300);
 assert.equal(await evaluate("document.documentElement.scrollWidth"),1440,'Desktop page must not overflow horizontally');
 const desktop=await cmd('Page.captureScreenshot',{format:'png'});await fs.writeFile('tmp/desktop-tree.png',Buffer.from(desktop.data,'base64'));
 await evaluate("document.querySelector('#cardShape').value='shield';document.querySelector('#cardShape').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#centerRobert').click()");await delay(300);
 const desktopShield=await cmd('Page.captureScreenshot',{format:'png'});await fs.writeFile('tmp/desktop-shield.png',Buffer.from(desktopShield.data,'base64'));
 // Review a more complex synthetic tree in an isolated browser context.
 const context2=await send('Target.createBrowserContext'),target2=await send('Target.createTarget',{url:'about:blank',browserContextId:context2.browserContextId}),session2=(await send('Target.attachToTarget',{targetId:target2.targetId,flatten:true})).sessionId;
 const command2=(method,params={})=>send(method,params,session2),eval2=async expression=>{const r=await command2('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;},wait2=async(expression,label)=>{for(let i=0;i<120;i++){if(await eval2(expression))return;await delay(250);}throw Error('Timed out waiting for '+label);};
 await command2('Page.enable');await command2('Runtime.enable');await command2('Network.enable');await command2('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});await command2('Network.setCookie',{name:'fixture',value:'large',url:'http://127.0.0.1:'+server.address().port+'/'});await command2('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});await wait2("document.documentElement?.dataset.appReady==='true'",'complex tree startup');await wait2("document.querySelectorAll('#edges [data-drawn-relation]').length>=20",'complex tree routes');await eval2("document.querySelector('#overviewBtn').click()");await delay(500);const complex=await command2('Page.captureScreenshot',{format:'png'});await fs.writeFile('tmp/complex-tree.png',Buffer.from(complex.data,'base64'));await send('Target.disposeBrowserContext',{browserContextId:context2.browserContextId});
 assert.deepEqual(errors,[],'No uncaught browser errors');console.log('PASS mobile and desktop Chromium viewports, shapes, navigation and recent people.');
}catch(error){console.error('Mobile viewport check failed:',error);throw error;}finally{
 try{ws?.close();}catch{}if(chrome.exitCode===null){chrome.kill('SIGTERM');await Promise.race([once(chrome,'exit'),delay(5000)]);}await new Promise(resolve=>server.close(resolve));try{await fs.rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch(error){console.error('Could not remove temporary browser profile:',error.message);}
}

