import {extendedKinship} from './extended-kinship.mjs';
import {formerUnion} from './union-status.mjs';
import {gendered,genderOf} from './gender.mjs';
import {parentRole} from './perspective.mjs';
// Display-only relationships relative to the chosen focus; no genealogical edits.
export function relationshipTo(data,focusId,id){
 if(!focusId||!id)return null;if(focusId===id)return 'Ty';
 const person=data.people.find(p=>p.id===id),word=(m,f,n)=>gendered(person,m,f,n);
 const relations=data.relations.filter(r=>['parent','sibling','spouse','uncle'].includes(r.type));
 const parents=child=>relations.filter(r=>r.type==='parent'&&r.toId===child),spouses=person=>relations.filter(r=>r.type==='spouse'&&(r.fromId===person||r.toId===person));
 const other=(r,person)=>r.fromId===person?r.toId:r.fromId;
 const uncertain=proof=>proof.some(r=>['tentative','candidate','unknown'].includes(r.status));
 const label=(text,proof)=>uncertain(proof)?text+' · powiązanie niepewne':text;
 function sibling(a,b){if(a===b)return null;const direct=relations.find(r=>r.type==='sibling'&&((r.fromId===a&&r.toId===b)||(r.fromId===b&&r.toId===a))),pa=parents(a),pb=parents(b),shared=pa.filter(r=>pb.some(s=>s.fromId===r.fromId));if(!direct&&!shared.length)return null;const proof=direct?[direct]:[...shared,...pb.filter(r=>shared.some(s=>s.fromId===r.fromId))];const half=pa.length>=2&&pb.length>=2&&shared.length===1;return {proof,half};}
 function ancestor(from,target){const queue=[{id:from,proof:[]}],seen=new Set([from]);while(queue.length){const step=queue.shift();if(step.proof.length>=8)continue;for(const edge of parents(step.id)){const proof=[...step.proof,edge];if(edge.fromId===target)return proof;if(!seen.has(edge.fromId)){seen.add(edge.fromId);queue.push({id:edge.fromId,proof});}}}return null;}
 const up=ancestor(focusId,id);if(up){const n=up.length;return label(n===1?(parentRole(data,up[0])==='father'?'Ojciec':parentRole(data,up[0])==='mother'?'Matka':'Rodzic'):n===2?word('Dziadek','Babcia','Dziadek / babcia'):n===3?word('Pradziadek','Prababcia','Pradziadek / prababcia'):n===4?word('Prapradziadek','Praprababcia','Prapradziadek / praprababcia'):'Przodek · '+n+' pokoleń',up);}
 const down=ancestor(id,focusId);if(down){const n=down.length;return label(n===1?word('Syn','Córka','Dziecko'):n===2?word('Wnuk','Wnuczka','Wnuk / wnuczka'):n===3?word('Prawnuk','Prawnuczka','Prawnuk / prawnuczka'):'Potomek · '+n+' pokoleń',down);}
 const partner=spouses(focusId).find(r=>other(r,focusId)===id);if(partner)return label(formerUnion(partner)?word('Były partner / małżonek','Była partnerka / małżonka','Były partner / partnerka'):partner.unionStatus==='separated'?word('Małżonek · separacja','Małżonka · separacja','Małżonek / małżonka · separacja'):word('Partner / małżonek','Partnerka / małżonka','Partner / partnerka'),[partner]);
 const sib=sibling(focusId,id);if(sib)return label(sib.half?word('Brat przyrodni','Siostra przyrodnia','Rodzeństwo przyrodnie'):word('Brat','Siostra','Rodzeństwo'),sib.proof);
 const directUncle=relations.find(r=>r.type==='uncle'&&r.fromId===id&&r.toId===focusId);if(directUncle)return label(word('Wujek','Ciocia','Ciocia / wujek'),[directUncle]);
 for(const parent of parents(focusId)){const proof=sibling(parent.fromId,id);if(proof)return label(word('Wujek','Ciocia','Ciocia / wujek'),[parent,...proof.proof]);for(const marriage of spouses(id)){const aunt=sibling(parent.fromId,other(marriage,id));if(aunt)return label('Małżonek / małżonka cioci lub wujka',[parent,marriage,...aunt.proof]);}}
 for(const parent of parents(id)){const proof=sibling(focusId,parent.fromId);if(proof){const g=genderOf(data.people.find(p=>p.id===parent.fromId));return label(g==='male'?word('Bratanek','Bratanica','Dziecko brata'):g==='female'?word('Siostrzeniec','Siostrzenica','Dziecko siostry'):word('Siostrzeniec / bratanek','Siostrzenica / bratanica','Dziecko rodzeństwa'),[parent,...proof.proof]);}}
 const niece=relations.find(r=>r.type==='uncle'&&r.fromId===focusId&&r.toId===id);
 if(niece)return label(word('Siostrzeniec / bratanek','Siostrzenica / bratanica','Dziecko rodzeństwa'),[niece]);
 for(const parent of parents(focusId)){const partner=spouses(parent.fromId).find(r=>other(r,parent.fromId)===id);if(partner)return label((formerUnion(partner)?'Były partner / partnerka ':'Partner / partnerka ')+(parentRole(data,parent)==='mother'?'matki':parentRole(data,parent)==='father'?'ojca':'rodzica'),[parent,partner]);}
 for(const union of spouses(id)){const child=parents(other(union,id)).find(r=>r.fromId===focusId);if(child)return label(formerUnion(union)?'Były partner / partnerka dziecka':union.unionStatus==='married'?word('Zięć','Synowa','Małżonek / małżonka dziecka'):'Partner / partnerka dziecka',[child,union]);}
 const extended=extendedKinship(data,focusId,id);if(extended)return extended.label;
 for(const marriage of spouses(focusId)){const parent=parents(other(marriage,focusId)).find(r=>r.fromId===id);if(parent)return label(formerUnion(marriage)?'Rodzic byłego partnera / partnerki':word('Teść','Teściowa','Teść / teściowa'),[marriage,parent]);const proof=sibling(other(marriage,focusId),id);if(proof)return label(word('Szwagier','Szwagierka','Szwagier / szwagierka'),[marriage,...proof.proof]);}
 for(const marriage of spouses(id)){const proof=sibling(focusId,other(marriage,id));if(proof)return label(word('Szwagier','Szwagierka','Szwagier / szwagierka'),[marriage,...proof.proof]);}
 return null;
}
