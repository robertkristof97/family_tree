import {fullTreeRoutes} from './orthogonal-routes.mjs';
export function routeMessage(message){const {id,data,people,options}=message;try{return {id,ok:true,routes:fullTreeRoutes(data,people,options)};}catch(error){return {id,ok:false,error:error.message};}}
if(typeof self!=='undefined')self.onmessage=e=>self.postMessage(routeMessage(e.data));
