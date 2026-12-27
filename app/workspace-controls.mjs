const states=new WeakMap();
function state(doc){
 if(states.has(doc))return states.get(doc);
 const drawer=doc.querySelector('#workspaceControlsDialog'),trigger=doc.querySelector('#headerMore'),backdrop=doc.querySelector('#workspaceDrawerBackdrop'),app=doc.querySelector('.app-shell');
 const triggers=[trigger,doc.querySelector('#menuToggle'),doc.querySelector('#mobileMore')].filter(Boolean);const s={phone:null,drawer,trigger,triggers,invoker:trigger,backdrop,app,previousInert:false};states.set(doc,s);
 for(const button of triggers){button.setAttribute('aria-controls',drawer.id);button.setAttribute('aria-expanded','false');button.setAttribute('aria-label','Otwórz nawigację');}
 const closed=()=>{for(const button of triggers){button.setAttribute('aria-expanded','false');button.setAttribute('aria-label','Otwórz nawigację');}backdrop.hidden=true;if(drawer.dataset.fallbackModal==='true'){app.inert=s.previousInert;if(!s.previousInert)app.removeAttribute('inert');delete drawer.dataset.fallbackModal;}doc.body.classList.remove('drawer-open');};
 drawer.addEventListener('close',closed);drawer.addEventListener('cancel',e=>{e.preventDefault();closeWorkspaceControls(doc);});
 drawer.addEventListener('click',e=>{if(e.target!==drawer)return;const r=drawer.getBoundingClientRect();if(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)closeWorkspaceControls(doc);});
 backdrop.addEventListener('click',()=>closeWorkspaceControls(doc));
 drawer.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeWorkspaceControls(doc);return;}if(e.key!=='Tab'||drawer.dataset.fallbackModal!=='true')return;const items=[...drawer.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),[tabindex="0"]')].filter(el=>!el.closest('[hidden]')&&!el.classList.contains('person-select-native'));const first=items[0],last=items.at(-1);if(e.shiftKey&&doc.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&doc.activeElement===last){e.preventDefault();first?.focus();}});
 s.closed=closed;return s;
}
export function mountWorkspaceControls(doc,phone){
 const s=state(doc);
 // Focus/keyboard changes do not remount active controls or close the menu.
 doc.body.dataset.controlsLayout=phone?'drawer':'rail';if(s.phone===phone)return;s.phone=phone;
 if(s.drawer.open&&!phone)closeWorkspaceControls(doc,{restoreFocus:false});
 const railTarget=doc.querySelector(phone?'#mobileTreeSlot':'#treeRailDesktop'),navTarget=doc.querySelector(phone?'#mobileNavigationSlot':'#mainNavigationSlot');
 railTarget.append(doc.querySelector('#treeRail'));navTarget.append(doc.querySelector('#navigation'));
 // Perspective is an occasional action; keep it in More on touch screens.
 doc.querySelector(phone?'#mobileControlSlot':'#desktopPerspective').append(doc.querySelector('#focusControl'));
}
export function closeWorkspaceControls(doc,{restoreFocus=true}={}){
 const s=state(doc),wasOpen=s.drawer.open||s.drawer.hasAttribute('open');
 if(wasOpen){try{s.drawer.close();}catch{s.drawer.removeAttribute('open');}if(s.drawer.hasAttribute('open'))s.drawer.removeAttribute('open');}s.closed();
 if(wasOpen&&restoreFocus&&s.phone)s.invoker.focus({preventScroll:true});
}
export function toggleWorkspaceControls(doc,{trigger=null}={}){
 const s=state(doc);if(s.drawer.open||s.drawer.hasAttribute('open')){closeWorkspaceControls(doc);return;}
 if(trigger&&s.triggers.includes(trigger))s.invoker=trigger;else s.invoker=s.trigger;
 // A stale options/profile dialog must not leave the menu behind an inert layer.
 for(const other of doc.querySelectorAll('dialog[open]'))if(other!==s.drawer)try{other.close();}catch{other.removeAttribute('open');}
 try{s.drawer.showModal();}catch{if(s.drawer.open)try{s.drawer.close();}catch{}s.drawer.setAttribute('open','');s.drawer.dataset.fallbackModal='true';s.previousInert=Boolean(s.app.inert||s.app.hasAttribute('inert'));s.app.inert=true;s.app.setAttribute('inert','');s.backdrop.hidden=false;}
 for(const button of s.triggers){button.setAttribute('aria-expanded','true');button.setAttribute('aria-label','Zamknij nawigację');}doc.body.classList.add('drawer-open');
 doc.querySelector('#closeWorkspaceControls').focus({preventScroll:true});
}
