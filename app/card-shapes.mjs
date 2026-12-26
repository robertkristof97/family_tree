import {shapePath,cardFrameSvg} from './card-geometry.mjs';
// A personal presentation preference. This never changes genealogy or access.
export const CARD_SHAPES=Object.freeze({rounded:'Zaokrąglona',capsule:'Kapsuła',shield:'Tarcza',bevel:'Ścięte narożniki'});
const valid=value=>Object.hasOwn(CARD_SHAPES,value)?value:'rounded';
export function mountCardShapes(document,storage){
 const select=document.querySelector('#cardShape'),preview=document.querySelector('#cardShapePreview');
 let actor=null,current='rounded';
 const key=()=> 'kronika-card-shape-v1:'+actor;
 const paint=value=>{current=valid(value);document.documentElement.dataset.cardShape=current;if(select)select.value=current;for(const path of document.querySelectorAll('[data-card-outline]'))path.setAttribute('d',shapePath(current));if(preview){if(!preview.querySelector('svg'))preview.insertAdjacentHTML('afterbegin',cardFrameSvg(current));preview.dataset.shape=current;preview.setAttribute('aria-label','Podgląd karty: '+CARD_SHAPES[current]);}};
 function setActor(next='local'){next=String(next||'local').slice(0,200);if(actor===next)return;actor=next;let saved='rounded';try{saved=storage.getItem(key());}catch{}paint(saved);}
 function setShape(value){paint(value);try{storage.setItem(key(),current);}catch{}return current;}
 if(select)select.addEventListener('change',()=>setShape(select.value));
 setActor();return {setActor,setShape,get shape(){return current;},get actor(){return actor;}};
}
