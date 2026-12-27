// Small view preferences are separate from family records and photographs.
export class CameraStore {
 constructor(storage,{schedule=setTimeout,cancel=clearTimeout,delay=180}={}){this.storage=storage;this.schedule=schedule;this.cancel=cancel;this.delay=delay;this.pending=new Map();this.timer=null;}
 save(key,view){if(!key||!validView(view))return;this.pending.set(key,{x:view.x,y:view.y,scale:view.scale});if(this.timer!==null)this.cancel(this.timer);this.timer=this.schedule(()=>{this.timer=null;this.flush();},this.delay);}
 read(key){if(this.pending.has(key))return {...this.pending.get(key)};try{const v=JSON.parse(this.storage.getItem(key)||'null');return validView(v)?v:null;}catch{return null;}}
 flush(){if(this.timer!==null){this.cancel(this.timer);this.timer=null;}for(const [key,v] of this.pending){try{this.storage.setItem(key,JSON.stringify(v));}catch{}this.pending.delete(key);}}
}
function validView(v){return Boolean(v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&Math.abs(v.x)<1000000&&Math.abs(v.y)<1000000&&Number.isFinite(v.scale)&&v.scale>=.08&&v.scale<=2.2);}
