import {HISTORY_FIELDS,historyEntries,parseAudit} from '../app/person-history.mjs';
import {preservePreviousFacts} from '../app/research-records.mjs';
import {fromRows} from '../app/shared-core.mjs';
import {StoreError,treeRead,savePatch} from './store.mjs';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
export async function readPersonHistory(db,id){
 const rows=(await q(db,'SELECT operation,revision,actor,at,summary FROM audit_log ORDER BY revision DESC LIMIT 1000').all()).results;
 let accounts=[];try{accounts=(await q(db,'SELECT id,name,username FROM login_accounts').all()).results;}catch{}const names=new Map(accounts.map(a=>['account:'+a.id,a.name||a.username]));
 return {entries:historyEntries(rows,id).map(e=>({...e,actorLabel:names.get(e.actor)||e.actor})),limit:1000};
}
export async function restorePersonField(db,actor,id,body,authorization){
 if(!Object.hasOwn(HISTORY_FIELDS,body.field)||typeof body.operation!=='string'||typeof body.operationId!=='string'||typeof body.expectedValue!=='string')throw new StoreError(400,'Nieprawidłowa zmiana do przywrócenia.');
 const replay=await q(db,'SELECT revision,actor FROM audit_log WHERE operation=?',body.operationId).first();if(replay){if(replay.actor!==actor)throw new StoreError(409,'Identyfikator zmiany jest już wykorzystany.');return {revision:replay.revision,replayed:true};}
 const row=await q(db,'SELECT summary FROM audit_log WHERE operation=?',body.operation).first(),entry=row&&parseAudit(row.summary).personChanges.find(c=>c.personId===id&&c.field===body.field);
 if(!entry?.restorable)throw new StoreError(404,'Nie znaleziono przywracalnej wartości w historii.');
 const {head,rows}=await treeRead(db),data=fromRows(head.metadata,rows),person=data.people.find(p=>p.id===id);
 if(!person)throw new StoreError(404,'Osoba nie jest obecnie w drzewie.');
 if(head.revision!==body.baseRevision||String(person[body.field]??'')!==body.expectedValue)throw new StoreError(409,'Dane zmieniły się od otwarcia podglądu. Odśwież historię i porównaj wartości.');
 const value={...person,[body.field]:entry.before||(['gender','living','status'].includes(body.field)?'unknown':'')};preservePreviousFacts(value,person);
 return savePatch(db,actor,{baseRevision:body.baseRevision,operationId:body.operationId,operations:[{collection:'people',id,value}],summary:'Przywrócono pole '+HISTORY_FIELDS[body.field]+' osoby '+id+'.'},undefined,authorization);
}
