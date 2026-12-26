// Per-account, per-tab drafts. Never serialize passwords, file inputs or tokens.
const TTL=12*60*60*1000;
const clone=v=>JSON.parse(JSON.stringify(v));
function fields(form){
 const counts=new Map(),entries=[];
 for(const el of form.querySelectorAll('input,select,textarea')){
  if(['file','password','submit','button','search'].includes(el.type))continue;
  const date=el.closest('[data-date-editor]');let key;
  if(el.hasAttribute('data-date-mode'))key='date-mode:'+date.dataset.dateName;
  else if(el.hasAttribute('data-date-input')){if(el.hidden)continue;key='date-input:'+date.dataset.dateName+':'+el.dataset.dateInput;}
  else if(el.name){key='field:'+el.name;if(['checkbox','radio'].includes(el.type))key+=':'+el.value;const n=counts.get(key)||0;counts.set(key,n+1);key+=':'+n;}
  else continue;
  entries.push({key,el});
 }return entries;
}
function snapshot(form){return {fields:Object.fromEntries(fields(form).map(({key,el})=>[key,{value:el.value,...(['checkbox','radio'].includes(el.type)?{checked:el.checked}:{})}])),extra:form.draftExtra?.read?.()||null};}
function fingerprint(s){return JSON.stringify(s);}
export class FormDrafts{
 constructor(doc,{storage,notice=()=>{},canWrite=()=>true}={}){Object.assign(this,{doc,storage,notice,canWrite});this.actor='local';this.memory=new Map();this.active=null;}
 setActor(actor){actor=String(actor||'local');if(actor===this.actor)return;this.leave({silent:true});this.actor=actor;}
 key(context){return 'kronika-form-draft-v1:'+encodeURIComponent(this.actor)+':'+encodeURIComponent(context);}
 read(key){let value=this.memory.get(key);try{value=JSON.parse(this.storage?.getItem(key)||'null')||value;}catch{}if(!value||Date.now()-value.at>TTL){this.remove(key);return null;}return value;}
 remove(key){this.memory.delete(key);try{this.storage?.removeItem(key);}catch{}}
 dirty(){const a=this.active;if(!a||a.done||!this.canWrite())return false;try{return fingerprint(snapshot(a.form))!==a.base;}catch{return true;}}
 capture(){const a=this.active;if(!a||a.done||!this.canWrite())return false;if(!this.dirty()){if(!a.hasStored||a.restored)this.remove(a.key);return false;}const value={at:Date.now(),base:a.base,snapshot:snapshot(a.form)};this.memory.set(a.key,value);let persisted=false;try{this.storage?.setItem(a.key,JSON.stringify(value));persisted=Boolean(this.storage);}catch{}a.persisted=persisted;a.saved=true;if(a.status)a.status.textContent=persisted?'Szkic zachowany w tej karcie. Zapisz formularz, aby zmienić drzewo.':'Szkic zachowany do zamknięcia tej karty. Zapisz formularz, aby go utrwalić.';return true;}
 saved(){const a=this.active;if(!a)return;this.remove(a.key);a.done=true;}
 leave({silent=false}={}){const a=this.active;if(!a)return;const saved=this.capture();this.active=null;if(saved&&!silent)this.notice(a.persisted?'Szkic zachowany. Otwórz ten formularz ponownie, aby go przywrócić.':'Szkic zachowany w pamięci tej karty. Otwórz formularz ponownie, aby go przywrócić.');}
 mount(form){
  if(!form?.dataset.draftContext||!this.canWrite())return;
  this.leave({silent:true});const key=this.key(form.dataset.draftContext),base=fingerprint(snapshot(form)),a={form,key,base,done:false,restoring:false};this.active=a;
  const status=this.doc.createElement('p');status.className='form-draft-status';status.setAttribute('role','status');a.status=status;form.append(status);
  const onEdit=()=>{if(this.active!==a||a.restoring)return;this.capture();};
  for(const event of ['input','change','draftchange'])form.addEventListener(event,onEdit);
  const stored=this.read(key);a.hasStored=Boolean(stored);if(!stored)return;
  const banner=this.doc.createElement('section');banner.className='form-draft-banner';banner.setAttribute('aria-label','Zachowany szkic');
  const title=this.doc.createElement('strong');title.textContent='Masz niezapisany szkic';const text=this.doc.createElement('p');text.textContent=stored.base===base?'Możesz kontynuować poprzednią edycję. Drzewo nie zostało jeszcze zmienione.':'Dane formularza zmieniły się od utworzenia szkicu. Przywróć go tylko po porównaniu z aktualnymi informacjami.';
  const restore=this.doc.createElement('button');restore.type='button';restore.className='button secondary';restore.dataset.restoreDraft='';restore.textContent='Przywróć szkic';const discard=this.doc.createElement('button');discard.type='button';discard.className='button secondary';discard.dataset.discardDraft='';discard.textContent='Usuń szkic';banner.append(title,text,restore,discard);form.prepend(banner);
  discard.onclick=()=>{this.remove(key);a.hasStored=false;banner.remove();status.textContent='Szkic usunięty. Pozostają aktualne dane z drzewa.';};
  restore.onclick=async()=>{
   if(this.active!==a)return;a.restoring=true;restore.disabled=true;
   try{
    await form.draftExtra?.write?.(clone(stored.snapshot.extra));
    // Set date modes before enumerating the active date inputs.
    for(const {key,el} of fields(form))if(key.startsWith('date-mode:')&&stored.snapshot.fields[key]){el.value=stored.snapshot.fields[key].value;el.dispatchEvent(new this.doc.defaultView.Event('change',{bubbles:true}));}
    const applied=[];for(const {key,el} of fields(form)){const v=stored.snapshot.fields[key];if(!v)continue;if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===v.value))continue;el.value=v.value;if(Object.hasOwn(v,'checked'))el.checked=v.checked;applied.push(el);}
    for(const el of applied)el.dispatchEvent(new this.doc.defaultView.Event(el.tagName==='SELECT'||['checkbox','radio'].includes(el.type)?'change':'input',{bubbles:true}));
    for(const details of form.querySelectorAll('details'))if(details.querySelector('input,select,textarea'))details.open=true;
    banner.remove();a.restored=true;a.restoring=false;this.capture();status.textContent='Przywrócono szkic. Sprawdź dane i zapisz formularz.';
   }catch{status.textContent='Nie udało się w pełni przywrócić szkicu. Zachowano go do kolejnej próby.';restore.disabled=false;}finally{a.restoring=false;}
  };
 }
}
