import {escapeHtml as esc} from './model.mjs';

const pad=n=>String(n).padStart(2,'0');
function validDay(day,month,year=null){
 const leap=year===null||year%400===0||year%4===0&&year%100!==0;
 return month>=1&&month<=12&&day>=1&&day<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
}
export function describeDate(value=''){
 const raw=String(value).trim();let m;
 if(!raw)return {mode:'unknown',value:''};
 if((m=raw.match(/^(\d{4})-(\d{2})-(\d{2})$/))&&+m[1]>0&&validDay(+m[3],+m[2],+m[1]))return {mode:'exact',value:raw};
 if((m=raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/))&&+m[3]>0&&validDay(+m[1],+m[2],+m[3]))return {mode:'exact',value:m[3]+'-'+pad(m[2])+'-'+pad(m[1])};
 if(/^\d{4}$/.test(raw)&&+raw>0)return {mode:'year',value:raw};
 if((m=raw.match(/^(\d{1,2})\.(\d{1,2})(?:\s*\(rok nieustalony\))?$/))&&validDay(+m[1],+m[2]))return {mode:'partial',value:pad(m[1])+'.'+pad(m[2])};
 return {mode:'text',value:raw};
}
export function formatDate(mode,value=''){
 value=String(value).trim();let m;
 if(mode==='unknown')return '';
 if(mode==='exact'){
  m=value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m||+m[1]<1||!validDay(+m[3],+m[2],+m[1]))throw Error('Podaj prawidłową pełną datę.');
  return m[3]+'.'+m[2]+'.'+m[1];
 }
 if(mode==='year'){
  if(!/^\d{1,4}$/.test(value)||+value<1||+value>9999)throw Error('Podaj sam rok, np. 1969.');
  return String(+value).padStart(4,'0');
 }
 if(mode==='partial'){
  m=value.match(/^(\d{1,2})[.,/](\d{1,2})$/);
  if(!m||!validDay(+m[1],+m[2]))throw Error('Podaj dzień i miesiąc w formacie DD.MM.');
  return pad(m[1])+'.'+pad(m[2])+' (rok nieustalony)';
 }
 if(!value)throw Error('Wpisz przybliżenie lub opis daty.');
 return value;
}
export function dateEditor(name,label,value=''){
 const date=describeDate(value),choices={unknown:'Nieustalona',exact:'Pełna data',year:'Tylko rok',partial:'Dzień i miesiąc',text:'Przybliżona / opis'};
 return `<div class="date-editor form-field" role="group" aria-labelledby="date-label-${esc(name)}" data-date-editor data-date-name="${esc(name)}"><label class="date-label" id="date-label-${esc(name)}" for="date-mode-${esc(name)}">${esc(label)}</label><input type="hidden" id="f-${esc(name)}" name="${esc(name)}" value="${esc(value)}"><label class="visually-hidden" for="date-mode-${esc(name)}">Dokładność daty: ${esc(label)}</label><div class="date-controls"><select id="date-mode-${esc(name)}" data-date-mode>${Object.entries(choices).map(([key,title])=>`<option value="${key}" ${key===date.mode?'selected':''}>${title}</option>`).join('')}</select><input data-date-input="exact" type="date" aria-label="Pełna data: ${esc(label)}"><input data-date-input="year" type="number" min="1" max="9999" step="1" inputmode="numeric" placeholder="np. 1969" aria-label="Rok: ${esc(label)}"><input data-date-input="partial" type="text" inputmode="decimal" placeholder="DD.MM, np. 08.10" aria-label="Dzień i miesiąc: ${esc(label)}"><input data-date-input="text" type="text" placeholder="np. ok. 1944 albo między 2010 a 2020" aria-label="Przybliżona data: ${esc(label)}"><span class="date-empty" data-date-empty>Możesz dodać datę później</span></div><output data-date-preview aria-live="polite"></output></div>`;
}
export function bindDateEditors(root){
 for(const field of root.querySelectorAll('[data-date-editor]')){
  if(field.validateDate){field.validateDate();continue;}
  const stored=field.querySelector('input[type=hidden]'),mode=field.querySelector('[data-date-mode]'),inputs=[...field.querySelectorAll('[data-date-input]')],preview=field.querySelector('[data-date-preview]'),initial=describeDate(stored.value);
  const initialInput=inputs.find(input=>input.dataset.dateInput===initial.mode);if(initialInput)initialInput.value=initial.value;
  let dirty=false;
  const sync=(edit=false)=>{
   if(field.dataset.dateInactive==='true')return '';
   const empty=field.querySelector('[data-date-empty]');if(empty)empty.hidden=mode.value!=='unknown';
   dirty||=edit;let active=null;
   for(const input of inputs){const enabled=input.dataset.dateInput===mode.value;input.hidden=!enabled;input.disabled=!enabled;input.required=enabled;input.setCustomValidity('');if(enabled)active=input;}
   try{const value=formatDate(mode.value,active?.value);if(dirty)stored.value=value;preview.textContent=stored.value?'Zapisywana data: '+stored.value:'Data pozostaje nieustalona';return '';}
   catch(error){if(active)active.setCustomValidity(error.message);preview.textContent=error.message;return field.querySelector('.date-label').textContent+': '+error.message;}
  };
  mode.addEventListener('change',()=>{const active=inputs.find(input=>input.dataset.dateInput===mode.value),known=describeDate(stored.value);if(active&&!active.value){if(mode.value==='text')active.value=stored.value;else if(known.mode==='exact'&&mode.value==='year')active.value=known.value.slice(0,4);else if(known.mode==='exact'&&mode.value==='partial')active.value=known.value.slice(8,10)+'.'+known.value.slice(5,7);}sync(true);});for(const input of inputs)input.addEventListener('input',()=>sync(true));field.validateDate=()=>sync();sync();
 }
}
export function dateEditorsError(root){for(const field of root.querySelectorAll('[data-date-editor]')){if(field.dataset.dateInactive==='true')continue;const error=field.validateDate?.();if(error)return error;}return '';}
