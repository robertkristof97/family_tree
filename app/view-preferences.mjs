import {GAP_FIELDS,DEFAULT_GAPS} from './person-completeness.mjs';
export function mountViewPreferences(document,storage,onChange){
 let actor=null,value={threshold:60,gaps:false,fields:[...DEFAULT_GAPS]};
 const key=()=> 'kronika-view-preferences-v1:'+actor;
 const normalize=v=>({threshold:Number.isFinite(Number(v?.threshold))?Math.max(0,Math.min(150,Math.round(Number(v.threshold)))):60,gaps:v?.gaps===true,fields:Array.isArray(v?.fields)?v.fields.filter(k=>Object.hasOwn(GAP_FIELDS,k)):[...DEFAULT_GAPS]});
 function paint(){const input=document.querySelector('#detailThreshold'),output=document.querySelector('#detailThresholdValue');if(input)input.value=value.threshold;if(output)output.textContent=value.threshold===0?'Zawsze pełne szczegóły':value.threshold+'%';const toggle=document.querySelector('#showPersonGaps');if(toggle)toggle.checked=value.gaps;for(const c of document.querySelectorAll('[data-gap-field]'))c.checked=value.fields.includes(c.dataset.gapField);document.documentElement.dataset.showPersonGaps=String(value.gaps);}
 function save(change='gaps'){try{storage.setItem(key(),JSON.stringify(value));}catch{}paint();onChange?.(change);}
 function setActor(next='local'){next=String(next||'local');if(actor===next)return;actor=next;try{value=normalize(JSON.parse(storage.getItem(key())||'null'));}catch{value=normalize(null);}paint();}
 document.querySelector('#detailThreshold')?.addEventListener('input',e=>{value.threshold=normalize({threshold:e.target.value}).threshold;save('threshold');});
 document.querySelector('#showPersonGaps')?.addEventListener('change',e=>{value.gaps=e.target.checked;save();});
 for(const c of document.querySelectorAll('[data-gap-field]'))c.addEventListener('change',()=>{value.fields=[...document.querySelectorAll('[data-gap-field]:checked')].map(e=>e.dataset.gapField);save();});
 setActor();return {setActor,get threshold(){return value.threshold;},get fields(){return value.fields;},get showGaps(){return value.gaps;}};
}
