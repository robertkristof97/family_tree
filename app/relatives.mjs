import {GENDERS} from './gender.mjs';
import {addRelation,nextId,STATUS} from './model.mjs';
import {parentRole} from './perspective.mjs';

export function partnerCandidates(data,parentId,childId=''){
 const parents=new Set(data.relations.filter(r=>r.type==='parent'&&r.toId===childId).map(r=>r.fromId));
 const ids=new Set(data.relations.filter(r=>r.type==='spouse'&&(r.fromId===parentId||r.toId===parentId)).map(r=>r.fromId===parentId?r.toId:r.fromId));
 return data.people.filter(p=>ids.has(p.id)&&p.id!==childId&&!parents.has(p.id)&&p.branch!=='candidate').sort((a,b)=>a.name.localeCompare(b.name,'pl'));
}
export function attachSecondParent(data,firstParentId,childId,values){
 if(!values?.secondParentId)return;
 if(!partnerCandidates(data,firstParentId,childId).some(p=>p.id===values.secondParentId))throw Error('Drugi rodzic musi być wybrany spośród zapisanych partnerów.');
 const role=values.secondParentRole||'unknown',parentage=values.parentage||'unspecified';
 if(role!=='unknown'&&data.relations.some(r=>r.type==='parent'&&r.toId===childId&&parentRole(data,r)===role&&(r.parentage||'unspecified')===parentage))throw Error('Ta rola rodzica jest już przypisana. Wybierz rolę nieustaloną lub sprawdź powiązania.');
 addRelation(data,{fromId:values.secondParentId,toId:childId,type:'parent',parentRole:role,parentage,status:values.status||'reported',sources:values.sources||[],note:String(values.note||'').trim()});
}
// Call on a draft first: the person and all chosen relationships are one undo/save.
export function addRelative(data,anchorId,kind,values){
 const anchor=data.people.find(p=>p.id===anchorId);if(!anchor||anchor.branch==='candidate')throw Error('Wybierz osobę rodzinną.');
 if(!['child','sibling','partner','cousin'].includes(kind))throw Error('Nieznany rodzaj powiązania.');
 const existing=values.existingId?data.people.find(p=>p.id===values.existingId):null;
 if(values.existingId&&!existing)throw Error('Wybrana osoba nie istnieje.');if(existing?.id===anchorId)throw Error('Wybierz inną osobę.');
 if(existing?.branch==='candidate')throw Error('Najpierw potwierdź tożsamość kandydata.');
 if(!existing&&String(values.name||'').trim().length>160)throw Error('Imię i nazwisko / nazwa osoby: maksymalnie 160 znaków.');if(!existing&&!String(values.name||'').trim())throw Error('Podaj imię i nazwisko lub nazwę osoby.');
 if(values.gender!==undefined&&(typeof values.gender!=='string'||!Object.hasOwn(GENDERS,values.gender)))throw Error('Wybierz płeć osoby.');const personId=existing?.id||nextId(data,'P'),status=Object.hasOwn(STATUS,values.status)?values.status:'reported';
 if(!existing)data.people.push({id:personId,name:String(values.name).trim(),gender:values.gender||'unknown',maiden:String(values.maiden||'').trim(),birth:String(values.birth||'').trim(),death:'',place:String(values.place||'').trim(),notes:String(values.note||'').trim(),role:'',branch:anchor.branch,status,living:'unknown',photo:'',sources:values.sources||[],links:[],x:anchor.x||0,y:(anchor.y||0)+(kind==='child'?460:0)});
 const common={type:'parent',status,sources:values.sources||[],note:String(values.note||'').trim(),parentage:values.parentage||'unspecified'};
 if(kind==='cousin'){
  addRelation(data,{fromId:anchorId,toId:personId,type:kind,status,sources:common.sources,note:common.note});
 }else if(kind==='partner'){addRelation(data,{fromId:anchorId,toId:personId,type:'spouse',...(values.unionStatus?{unionStatus:values.unionStatus,unionDate:values.unionDate||''}:{}),status,sources:values.sources||[],note:String(values.note||'').trim()});}
 else if(kind==='child'){
  addRelation(data,{...common,fromId:anchorId,toId:personId,parentRole:values.role||'unknown'});
  attachSecondParent(data,anchorId,personId,{...values,status});
 }else{
  const ids=[...new Set(values.sharedParentIds||[])],known=data.relations.filter(r=>r.type==='parent'&&r.toId===anchorId);
  if(ids.some(id=>!known.some(r=>r.fromId===id)))throw Error('Wybierz rodziców zapisanych przy tej osobie.');
  for(const id of ids){const original=known.find(r=>r.fromId===id);if(data.relations.some(r=>r.type==='parent'&&r.fromId===id&&r.toId===personId))continue;const role=original.parentRole||'unknown';if(role!=='unknown'&&data.relations.some(r=>r.type==='parent'&&r.toId===personId&&parentRole(data,r)===role&&(r.parentage||'unspecified')===common.parentage))throw Error('Ta osoba ma już rodzica z tą rolą. Sprawdź wspólnych rodziców.');addRelation(data,{...common,fromId:id,toId:personId,parentRole:role});}
  addRelation(data,{fromId:anchorId,toId:personId,type:'sibling',status,sources:values.sources||[],note:String(values.note||'').trim()});
 }
 return {personId};
}
