export function mountSidebarCollapse(doc,storage){
 const trigger=doc.querySelector('#railCollapse');let collapsed=false;
 try{collapsed=storage.getItem('kronika-rail-collapsed-v1')==='true';}catch{}
 const apply=()=>{doc.body.dataset.railCollapsed=String(collapsed);trigger.setAttribute('aria-expanded',String(!collapsed));trigger.setAttribute('aria-label',collapsed?'Rozwiń panel boczny':'Zwiń panel boczny');trigger.title=trigger.getAttribute('aria-label');trigger.querySelector('[data-collapse-glyph]').textContent=collapsed?'›':'‹';};
 trigger.onclick=()=>{collapsed=!collapsed;apply();try{storage.setItem('kronika-rail-collapsed-v1',String(collapsed));}catch{}doc.defaultView.dispatchEvent(new doc.defaultView.Event('resize'));};
 for(const b of doc.querySelectorAll('#navigation button,.sidebar-bottom .rail-account')){const label=b.querySelector('.nav-label')?.cloneNode(true);label?.querySelectorAll('.nav-hint').forEach(h=>h.remove());const text=(label?.textContent||b.textContent).trim();b.title=text;b.setAttribute('aria-label',text);}
 apply();return {get collapsed(){return collapsed;}};
}
