export function viewportCards(people,view,width,height,{margin=320,keep=[]}={}){
 if(people.length<=120)return people;
 const ids=new Set(keep),scale=Math.max(.08,view.scale),left=(-view.x-margin)/scale,top=(-view.y-margin)/scale,right=(width-view.x+margin)/scale,bottom=(height-view.y+margin)/scale;
 return people.filter(p=>ids.has(p.id)||p.x+(p.width??244)>=left&&p.x<=right&&p.y+(p.height??150)>=top&&p.y<=bottom);
}
// All people remain in the model, minimap and routed graph. Only off-screen
// card DOM is deferred in large diagrams; there is no truncated family data.
export class CardLayer{
 constructor(nodes,placeholders,{personMarkup,placeholderMarkup,getViewport,onChange=()=>{}}){Object.assign(this,{nodes,placeholders,personMarkup,placeholderMarkup,getViewport,onChange});this.people=[];this.ghosts=[];this.stamp='';this.cards=new Map();this.prompts=new Map();}
 set(people,ghosts){this.people=people;this.ghosts=ghosts;this.stamp='';this.cards.clear();this.prompts.clear();this.nodes.innerHTML='';this.placeholders.innerHTML='';this.update(true);}
 patch(root,entries,people,markup){const wanted=new Set(people.map(p=>p.id));for(const [id,els] of entries)if(!wanted.has(id)){for(const el of els)el.remove();entries.delete(id);}for(const p of people)if(!entries.has(p.id)){const template=root.ownerDocument.createElement('template');template.innerHTML=markup(p);entries.set(p.id,[...template.content.childNodes]);root.append(template.content);}}
 update(force=false){const {view,width,height,selected,focusId}=this.getViewport(),active=this.nodes.ownerDocument.activeElement,activePerson=active?.closest('[data-person]')?.dataset.person,activeGhost=active?.closest('[data-placeholder]')?.dataset.placeholder,visible=viewportCards(this.people,view,width,height,{keep:[selected,focusId,activePerson]}),ghosts=this.people.length<=120?this.ghosts:viewportCards(this.ghosts,view,width,height,{keep:[activeGhost,...this.ghosts.filter(p=>p.childId===selected||p.childId===focusId).map(p=>p.id)]});const stamp=visible.map(p=>p.id).join('|')+'::'+ghosts.map(p=>p.id).join('|');if(!force&&stamp===this.stamp)return;this.stamp=stamp;this.patch(this.nodes,this.cards,visible,this.personMarkup);this.patch(this.placeholders,this.prompts,ghosts,this.placeholderMarkup);this.onChange();}
}
