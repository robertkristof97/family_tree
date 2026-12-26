// Presentation helpers keep the original form controls as the save boundary.
export function mountFormExperience(root){
 for(const error of root.querySelectorAll('.form-error')){error.setAttribute('role','alert');error.tabIndex=-1;}
 for(const form of root.querySelectorAll('#personForm,#parentForm,#relativeForm,#relationForm')){
  form.classList.add('guided-form');
  const name=form.querySelector('[name=name]');if(name){name.required=true;name.autocomplete='off';}
  form.addEventListener('invalid',event=>{
   const control=event.target;for(let p=control.parentElement;p&&p!==form;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
   control.setAttribute('aria-invalid','true');
  },true);
  form.addEventListener('input',event=>event.target.removeAttribute('aria-invalid'));
 }
}

export function bindEntryMode(form,{select,newFields,existingFields,submitLabels}){
 const doc=form.ownerDocument,win=doc.defaultView,disabled=new WeakMap(),group=doc.createElement('fieldset');
 group.className='entry-mode';group.innerHTML='<legend>Kogo dodajesz?</legend>';
 for(const [value,label] of [['new','Nową osobę'],['existing','Osobę z drzewa']]){
  const button=doc.createElement('button');button.type='button';button.dataset.entryMode=value;button.textContent=label;
  button.addEventListener('click',()=>{select.value=value;select.dispatchEvent(new win.Event('change',{bubbles:true}));});group.append(button);
 }
 const container=select.closest('[data-entry-mode-field]')||select.parentElement;container.before(group);container.hidden=true;
 const setActive=(node,active)=>{
  node.hidden=!active;
  for(const control of node.querySelectorAll('input,select,textarea,button')){
   if(!active){if(!disabled.has(control))disabled.set(control,control.disabled);control.disabled=true;}
   else if(disabled.has(control)){control.disabled=disabled.get(control);disabled.delete(control);}
  }
  for(const field of node.querySelectorAll('[data-date-editor]')){field.dataset.dateInactive=String(!active);if(active)field.validateDate?.();}
 };
 const sync=()=>{
  const fresh=select.value==='new';setActive(newFields,fresh);setActive(existingFields,!fresh);
  for(const button of group.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.entryMode===select.value));
  const submit=doc.querySelector('[type=submit][form="'+form.id+'"]');if(submit&&submitLabels)submit.textContent=submitLabels[fresh?'new':'existing'];
 };
 select.addEventListener('change',sync);sync();return {sync};
}

export function mountConnectionPlan(form,{kind,anchor,people}){
 const doc=form.ownerDocument,byId=new Map(people.map(p=>[p.id,p])),box=doc.createElement('section');box.className='connection-plan';box.setAttribute('aria-label','Podgląd zapisywanych powiązań');box.setAttribute('aria-live','polite');form.append(box);
 const value=name=>form.querySelector('[name="'+name+'"]')?.value||'';
 const named=id=>byId.get(id)?.name||'Wybierz osobę';
 const refresh=()=>{
  const existing=value('mode')==='existing',person=existing?named(value('existingId')):value('name').trim()||'Nowa osoba';
  const rows=[];let extra='';
  if(kind==='parent')rows.push(person+' → '+anchor.name+' · rodzic i dziecko');
  if(kind==='child')rows.push(anchor.name+' → '+person+' · rodzic i dziecko');
  if(kind==='sibling'){
   rows.push(anchor.name+' ↔ '+person+' · rodzeństwo');
   const ids=[...form.querySelectorAll('[name=sharedParentId]:checked')].map(c=>c.value);
   for(const id of ids)rows.push(named(id)+' → '+person+' · wspólny rodzic');
   if(!ids.length)extra='Wspólni rodzice nie zostaną dopisani.';
  }
  if(kind==='partner'){
   rows.push(anchor.name+' ↔ '+person+' · para');
   const select=form.querySelector('[name=unionStatus]');extra='Status związku: '+(select?.selectedOptions[0]?.textContent||'Nieustalony')+'. Powiązania z dziećmi nie zmienią się.';
  }
  const proposal=form.querySelector('.second-parent-proposal');
  if(proposal&&!proposal.hidden&&proposal.querySelector('[name=includeSecondParent]').checked){rows.push(named(value('secondParentChoice'))+' → '+(kind==='parent'?anchor.name:person)+' · drugi rodzic');}
  if(['parent','child'].includes(kind)&&rows.length===1)extra='Zapis dotyczy jednego rodzica. Drugi rodzic ani związek nie zostaną dopisani.';
  box.replaceChildren();const title=doc.createElement('h3');title.textContent=existing?'Połączysz istniejące osoby':'Dodasz osobę i powiązania';box.append(title);
  const list=doc.createElement('ul');for(const row of rows){const li=doc.createElement('li');li.textContent=row;list.append(li);}box.append(list);
  if(existing&&value('existingId')){const p=byId.get(value('existingId')),hint=doc.createElement('p');hint.textContent='Istniejący wpis: '+p.id+(p.birth?' · ur. '+p.birth:' · data nieustalona')+'. Dane tej osoby pozostają bez zmian.';box.append(hint);}
  if(extra){const hint=doc.createElement('p');hint.textContent=extra;box.append(hint);}
 };
 form.addEventListener('input',refresh);form.addEventListener('change',refresh);refresh();return {refresh};
}
