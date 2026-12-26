// Explicit section buttons avoid native <details> indentation/marker differences.
export function mountNavigationSections(doc){
 const groups=[...doc.querySelectorAll('#navigation .nav-section')];
 const set=(group,expanded)=>{const button=group.querySelector('.nav-section-toggle'),items=group.querySelector('.nav-section-items');button.setAttribute('aria-expanded',String(expanded));items.hidden=!expanded;group.classList.toggle('expanded',expanded);};
 for(const group of groups){const button=group.querySelector('.nav-section-toggle');set(group,false);button.addEventListener('click',()=>set(group,button.getAttribute('aria-expanded')!=='true'));}
 return {sync(tab){for(const group of groups){const current=Boolean(group.querySelector('[data-tab="'+tab+'"]'));group.classList.toggle('contains-current',current);if(current&&!group.hidden&&group.dataset.activeTab!==tab)set(group,true);group.dataset.activeTab=current?tab:'';}}};
}
