import {genderOf,GENDERS} from './gender.mjs';
import {foldSearch} from './genealogy-quality.mjs';

let sequence=0;
// The original select remains the form value and change-event boundary.
// A typed query is never treated as a confirmed person.
export function bindPersonPickers(root,people){
 const byId=new Map(people.map(p=>[p.id,p]));
 for(const select of root.querySelectorAll('select')){
  if(![...select.options].some(o=>byId.has(o.value)))continue;
  if(select._personPicker){select._personPicker.refresh(people);continue;}
  const doc=select.ownerDocument,win=doc.defaultView,required=select.required;
  const box=doc.createElement('div');box.className='person-picker';
  const input=doc.createElement('input');input.type='text';input.autocomplete='off';input.className='person-picker-input';input.placeholder='Szukaj imienia lub nazwiska…';input.required=required;
  const label=select.getAttribute('aria-label')||select.closest('label')?.firstChild?.textContent?.trim()||select.parentElement.querySelector('label')?.textContent?.trim()||'Wybierz osobę';
  input.setAttribute('aria-label',label+' — wyszukaj');input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');
  const toggle=doc.createElement('button');toggle.type='button';toggle.className='person-picker-toggle';toggle.textContent='⌄';toggle.setAttribute('aria-label','Pokaż listę osób');
  const list=doc.createElement('div');list.className='person-picker-list';list.id='person-options-'+(++sequence);list.setAttribute('role','listbox');list.setAttribute('aria-label',label);list.hidden=true;input.setAttribute('aria-controls',list.id);
  const hint=doc.createElement('span');hint.className='person-picker-hint';hint.setAttribute('aria-live','polite');
  select.before(box);box.append(select,input,toggle,list,hint);select.classList.add('person-select-native');select.tabIndex=-1;select.required=false;
  if(![...select.options].some(o=>o.value===''))select.prepend(new win.Option('Wybierz osobę…',''));
  let entries=people,editing=false,active=-1,results=[],full=false,lastConfirmed=select.value;
  const selectedPerson=()=>entries.find(p=>p.id===select.value);
  const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;};
  const detail=p=>[p.maiden?'z domu '+p.maiden:'',p.birth?'ur. '+p.birth:'data nieustalona',genderOf(p)!=='unknown'?GENDERS[genderOf(p)]:'',p.id].filter(Boolean).join(' · ');
  const sync=()=>{const p=selectedPerson();input.disabled=select.disabled;toggle.disabled=select.disabled;box.classList.toggle('locked',select.disabled);if(!editing)input.value=p?.name||'';input.setCustomValidity(!select.disabled&&input.value&&!select.value?'Wybierz konkretną osobę z wyników.':'');hint.textContent=p?detail(p):input.value?'Wybierz osobę z wyników poniżej.':'';if(select.disabled)close();};
  const choose=p=>{editing=false;select.value=p.id;lastConfirmed=p.id;sync();close();select.dispatchEvent(new win.Event('change',{bubbles:true}));input.focus({preventScroll:true});close();};
  const render=()=>{
   if(select.disabled)return;const permitted=new Set([...select.options].map(o=>o.value)),q=full?'':foldSearch(input.value.trim()),tokens=q.split(/\s+/).filter(Boolean);
   results=entries.filter(p=>permitted.has(p.id)&&tokens.every(t=>foldSearch([p.name,p.maiden,p.id].join(' ')).includes(t))).sort((a,b)=>a.name.localeCompare(b.name,'pl'));
   list.replaceChildren();for(const [i,p] of results.entries()){const option=doc.createElement('div');option.id=list.id+'-'+i;option.className='person-picker-option';option.setAttribute('role','option');option.setAttribute('aria-selected',String(p.id===select.value));option.dataset.personValue=p.id;const name=doc.createElement('strong');name.textContent=p.name;const small=doc.createElement('small');small.textContent=detail(p);option.append(name,small);option.addEventListener('pointerdown',e=>e.preventDefault());option.addEventListener('click',()=>choose(p));list.append(option);}
   if(!results.length){const empty=doc.createElement('p');empty.textContent='Brak dopasowań. Sprawdź pisownię lub nazwisko panieńskie.';list.append(empty);}active=-1;list.hidden=false;input.setAttribute('aria-expanded','true');
  };
  input.addEventListener('input',()=>{editing=true;full=false;select.value='';sync();select.dispatchEvent(new win.Event('change',{bubbles:true}));render();});
  input.addEventListener('focus',()=>{full=!editing;render();});
  toggle.addEventListener('click',()=>{if(list.hidden){full=true;render();input.focus({preventScroll:true});}else close();});
  input.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();editing=false;select.value=lastConfirmed;sync();close();select.dispatchEvent(new win.Event('change',{bubbles:true}));return;}if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();if(list.hidden){full=true;render();}active=Math.max(0,Math.min(results.length-1,active+(e.key==='ArrowDown'?1:-1)));for(const [i,o] of [...list.querySelectorAll('[role=option]')].entries())o.classList.toggle('highlighted',i===active);const option=list.children[active];if(option){input.setAttribute('aria-activedescendant',option.id);option.scrollIntoView?.({block:'nearest'});}return;}if(e.key==='Enter'&&!list.hidden){e.preventDefault();if(active>=0&&results[active])choose(results[active]);else if(results.length===1)choose(results[0]);}});
  box.addEventListener('focusout',e=>{if(!box.contains(e.relatedTarget))close();});select.addEventListener('change',()=>{if(!editing)lastConfirmed=select.value;sync();});
  // Updates to options/permissions are common when changing family perspective.
  new win.MutationObserver(()=>{sync();if(!list.hidden)render();}).observe(select,{attributes:true,childList:true,subtree:true});
  select._personPicker={refresh(next){entries=next;editing=false;lastConfirmed=select.value;sync();close();},sync};sync();
 }
}
