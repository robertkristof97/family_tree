import {fullTreeRoutes} from './orthogonal-routes.mjs';

// Only geometry and relationship identity cross the worker boundary. Portraits,
// notes, sources, credentials and the mutable shared tree stay on the main side.
export function routingInput(data,people,options={}){
 const record=p=>({id:p.id,name:p.name,branch:p.branch,isPlaceholder:p.isPlaceholder,x:p.x,y:p.y,row:p.row,width:p.width,height:p.height});
 return {data:{people:data.people.map(record),relations:data.relations.map(r=>({id:r.id,fromId:r.fromId,toId:r.toId,type:r.type,status:r.status,unionStatus:r.unionStatus,unionDate:r.unionDate,placeholder:r.placeholder,lineLayout:r.lineLayout}))},people:people.map(record),options};
}

export class RouteService{
 constructor({compute=fullTreeRoutes,createWorker=()=>typeof Worker==='undefined'?null:new Worker(new URL('./routing-worker.mjs',import.meta.url),{type:'module',credentials:'same-origin',name:'kronika-routing'}),defer=fn=>globalThis.setTimeout(fn,32),clear=id=>globalThis.clearTimeout(id),limit=6}={}){this.compute=compute;this.createWorker=createWorker;this.defer=defer;this.clear=clear;this.limit=limit;this.cache=new Map();this.worker=null;this.pending=null;this.serial=0;this.fallback=false;}
 request(key,data,people,options,onResult,onError){
  if(this.cache.has(key)){const value=this.cache.get(key);this.cache.delete(key);this.cache.set(key,value);this.cancel();return value;}
  if(this.pending?.key===key){Object.assign(this.pending,{onResult,onError});return null;}
  this.cancel();const input=routingInput(data,people,options);
  if(!this.worker&&!this.fallback){try{this.worker=this.createWorker();}catch{this.fallback=true;}}
  // Non-browser consumers retain a synchronous, deterministic pure path.
  if(!this.worker&&!this.fallback){const value=this.compute(input.data,input.people,input.options);this.remember(key,value);return value;}
  const job={key,id:++this.serial,input,onResult,onError,timer:null};this.pending=job;
  if(this.worker){const worker=this.worker;worker.onmessage=e=>{if(this.pending!==job||e.data.id!==job.id)return;if(e.data.ok)this.complete(job,e.data.routes);else this.fail(job,new Error(e.data.error||'Nie udało się przygotować połączeń.'));};worker.onerror=()=>{if(this.pending!==job)return;worker.terminate();this.worker=null;this.fallback=true;this.queueFallback(job);};try{worker.postMessage({id:job.id,...input});}catch{worker.terminate();this.worker=null;this.fallback=true;this.queueFallback(job);}}
  else this.queueFallback(job);
  return null;
 }
 queueFallback(job){job.timer=this.defer(()=>{if(this.pending!==job)return;try{this.complete(job,this.compute(job.input.data,job.input.people,job.input.options));}catch(error){this.fail(job,error);}});}
 complete(job,value){if(this.pending!==job)return;this.pending=null;this.remember(job.key,value);job.onResult(value);}
 fail(job,error){if(this.pending!==job)return;this.pending=null;job.onError(error);}
 remember(key,value){this.cache.set(key,value);while(this.cache.size>this.limit)this.cache.delete(this.cache.keys().next().value);}
 cancel(){if(!this.pending)return;this.clear(this.pending.timer);this.pending=null;this.serial++;this.worker?.terminate();this.worker=null;}
 dispose(){this.cancel();this.worker?.terminate();this.worker=null;this.cache.clear();}
}
