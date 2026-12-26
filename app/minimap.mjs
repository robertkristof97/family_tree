import {escapeHtml} from './model.mjs';
export function minimapScene(people,routes,width=208,height=126){
 const points=[...people.flatMap(p=>[{x:p.x-32,y:p.y-64},{x:p.x+276,y:p.y+182}]),...(routes?.paths||[]).flatMap(c=>c.points||[])];
 if(!points.length)return null;const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y)),scale=Math.min((width-16)/Math.max(1,maxX-minX),(height-16)/Math.max(1,maxY-minY));
 return {width,height,minX,minY,maxX,maxY,scale,x:(width-(maxX-minX)*scale)/2-minX*scale,y:(height-(maxY-minY)*scale)/2-minY*scale};
}
export function mapWindow(scene,view,width,height){if(!scene)return null;return {x:scene.x-view.x/view.scale*scene.scale,y:scene.y-view.y/view.scale*scene.scale,width:width/view.scale*scene.scale,height:height/view.scale*scene.scale};}
export function worldAt(scene,x,y){return {x:(x-scene.x)/scene.scale,y:(y-scene.y)/scene.scale};}
export function centeredMapView(scene,x,y,view,width,height){const p=worldAt(scene,x,y);return {...view,x:width/2-p.x*view.scale,y:height/2-p.y*view.scale};}
export class MiniMap{
 constructor(root,{getState,onView,onCommit=()=>{}}){this.root=root;this.svg=root.querySelector('[data-minimap-canvas]');this.getState=getState;this.onView=onView;this.scene=null;this.drag=null;const svg=this.svg;
  const local=e=>{const r=svg.getBoundingClientRect();return {x:(e.clientX-r.left)*208/Math.max(1,r.width),y:(e.clientY-r.top)*126/Math.max(1,r.height)};};
  svg.addEventListener('pointerdown',e=>{if(e.button!==0||!this.scene)return;e.preventDefault();const p=local(e),s=getState();this.drag={id:e.pointerId,start:p,view:{...s.view},window:Boolean(e.target.closest('[data-map-window]'))};if(!this.drag.window)onView(centeredMapView(this.scene,p.x,p.y,s.view,s.width,s.height));try{svg.setPointerCapture(e.pointerId);}catch{}});
  svg.addEventListener('pointermove',e=>{if(!this.drag||this.drag.id!==e.pointerId||!this.scene)return;const p=local(e),s=getState();if(this.drag.window)onView({...this.drag.view,x:this.drag.view.x-(p.x-this.drag.start.x)/this.scene.scale*this.drag.view.scale,y:this.drag.view.y-(p.y-this.drag.start.y)/this.scene.scale*this.drag.view.scale});else onView(centeredMapView(this.scene,p.x,p.y,s.view,s.width,s.height));});
  const stop=e=>{if(this.drag?.id===e.pointerId){this.drag=null;onCommit();}};svg.addEventListener('pointerup',stop);svg.addEventListener('pointercancel',stop);svg.addEventListener('lostpointercapture',stop);
  svg.addEventListener('keydown',e=>{const delta={ArrowLeft:[80,0],ArrowRight:[-80,0],ArrowUp:[0,80],ArrowDown:[0,-80]}[e.key];if(!delta)return;e.preventDefault();const s=getState();onView({...s.view,x:s.view.x+delta[0],y:s.view.y+delta[1]});onCommit();});
 }
 render(people,routes,{selected,focusId}){this.people=people;this.scene=minimapScene(people,routes);this.root.querySelector('[data-map-count]').textContent=people.filter(p=>!p.isPlaceholder).length+' osób w widoku';if(!this.scene){this.svg.innerHTML='';return;}const s=this.scene;
  this.svg.innerHTML=`<g transform="translate(${s.x} ${s.y}) scale(${s.scale})">${(routes?.paths||[]).map(c=>`<path d="${escapeHtml(c.d)}" fill="none" stroke="#bdb4bb" stroke-width="${1/s.scale}"/>`).join('')}${people.map(p=>`<rect data-map-person="${escapeHtml(p.id)}" data-placeholder="${Boolean(p.isPlaceholder)}" x="${p.x}" y="${p.y}" width="${p.width??244}" height="${p.height??150}" rx="18" fill="${p.isPlaceholder?'#e5dce1':p.id===selected?'#74384f':p.id===focusId?'#426e65':'#c5b7bf'}"><title>${escapeHtml(p.name)}</title></rect>`).join('')}</g><rect data-map-window x="0" y="0" width="1" height="1" fill="#74384f16" stroke="#74384f" stroke-width="1.5" rx="3"/>`;this.update();
 }
 highlight(selected,focusId){for(const el of this.svg.querySelectorAll('[data-map-person]'))el.setAttribute('fill',el.dataset.placeholder==='true'?'#e5dce1':el.dataset.mapPerson===selected?'#74384f':el.dataset.mapPerson===focusId?'#426e65':'#c5b7bf');}
 update(){const s=this.getState(),box=mapWindow(this.scene,s.view,s.width,s.height),rect=this.svg.querySelector('[data-map-window]');if(!rect||!box)return;for(const key of ['x','y','width','height'])rect.setAttribute(key,String(box[key]));}
}
