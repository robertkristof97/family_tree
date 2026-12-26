// Bound fetch plus a finite wait: unavailable APIs must leave actionable controls.
export async function fetchWithTimeout(fetcher,url,options={},timeout=25000){
 if(typeof AbortController==='undefined')return fetcher(url,options);
 const controller=new AbortController(),parent=options.signal,abort=()=>controller.abort();
 if(parent?.aborted)controller.abort();else parent?.addEventListener('abort',abort,{once:true});
 let timedOut=false;const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeout);
 try{return await fetcher(url,{...options,signal:controller.signal});}
 catch(error){if(timedOut){const failure=Error('Serwer nie odpowiedział w ciągu 25 sekund. Sprawdź połączenie i spróbuj ponownie. [Kod: NETWORK_TIMEOUT]');failure.code='NETWORK_TIMEOUT';throw failure;}throw error;}
 finally{clearTimeout(timer);parent?.removeEventListener('abort',abort);}
}
