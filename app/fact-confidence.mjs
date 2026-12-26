import {isHistoricalClaim} from './research-records.mjs';
import {describeDate} from './date-editor.mjs';
export const CONFIDENCE_LABELS={missing:'Nieustalone',conflicting:'Rozbieżne wersje',verified:'Potwierdzone przypisem',unverified:'Bez osobnego potwierdzenia',withheld:'Dowody nieudostępnione',tentative:'Do potwierdzenia'};
export function canonicalFactValue(field,value){const raw=String(value||'').trim();if(['birth','death'].includes(field)){const d=describeDate(raw);return d.mode+':'+String(d.value||'').toLocaleLowerCase('pl');}return raw.normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('pl');}
export function factConfidence(data,p,field){
 const value=String(p[field]||'').trim(),date=['birth','death'].includes(field)?describeDate(value):null;
 const precision=date&&value?({year:'Tylko rok',partial:'Rok nieustalony',text:'Przybliżona / opisowa data'}[date.mode]||''):'';
 if(!value)return {state:'missing',label:CONFIDENCE_LABELS.missing,precision:''};
 const claims=(p.factClaims||[]).filter(c=>c.field===field&&c.value?.trim()&&!isHistoricalClaim(c));
 const currentValue=canonicalFactValue(field,value),alternatives=new Set([currentValue,...claims.map(c=>canonicalFactValue(field,c.value))]),current=claims.filter(c=>canonicalFactValue(field,c.value)===currentValue),sources=new Set(data.sources.map(s=>s.id));
 const evidence=current.some(c=>c.status==='verified'&&c.citations?.some(ref=>sources.has(ref.sourceId)));
 let state=alternatives.size>1?'conflicting':evidence?'verified':p.scopeRestricted||p.sourceScopeRestricted?'withheld':current.some(c=>['tentative','candidate'].includes(c.status))?'tentative':'unverified';
 return {state,label:CONFIDENCE_LABELS[state],precision};
}
