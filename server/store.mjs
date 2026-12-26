import {personChanges,auditPayload} from '../app/person-history.mjs';
import {COLLECTIONS,MAX_TREE_BYTES,byteLength,fromRows,validateReferences,validateRecord,validateMetadata,snapshotMetadata,applyPatch,utcBackupInfo} from '../app/shared-core.mjs';
const q=(db,sql,...params)=>db.prepare(sql).bind(...params);
export class StoreError extends Error{constructor(status,message){super(message);this.status=status;}}
const conflict=()=>{throw new StoreError(409,'Drzewo zostało zmienione przez inną osobę. Wczytaj aktualną wersję.');};
export async function treeHead(db){return q(db,'SELECT * FROM tree_state WHERE id=1').first();}
export async function treeRead(db,light=false){
 const result=await db.batch([q(db,'SELECT * FROM tree_state WHERE id=1'),q(db,`SELECT collection,id,${light?"json_remove(payload,'$.photo','$.person.photo')":"payload"} AS payload,byte_len FROM entities WHERE generation=(SELECT generation FROM tree_state WHERE id=1) ORDER BY collection,id`)]);
 const head=result[0].results[0];return {head,rows:result[1].results};
}
export function stateJson(head,rows){const fields=COLLECTIONS.map(c=>JSON.stringify(c)+':['+rows.filter(r=>r.collection===c).map(r=>r.payload).join(',')+']');const meta=JSON.parse(head.metadata);return `{"revision":${head.revision},"updatedAt":${JSON.stringify(head.updated_at)},"data":{${JSON.stringify(meta).slice(1,-1)}${Object.keys(meta).length?',':''}"schemaVersion":1,"changes":[],${fields.join(',')}}}`;}
function metadataText(value){const text=JSON.stringify(snapshotMetadata(value));if(byteLength(text)>128*1024)throw new StoreError(413,'Metadane drzewa są zbyt duże.');return text;}
function operationId(value){if(typeof value!=='string'||!/^[A-Za-z0-9-]{16,80}$/.test(value))throw new StoreError(400,'Nieprawidłowy identyfikator zmiany.');return value;}
function checkSize(bytes){if(bytes>MAX_TREE_BYTES)throw new StoreError(413,'Drzewo przekracza limit 24 MB tej wersji bezpłatnej. Pobierz kopię i zmniejsz zdjęcia.');}
function auditStatement(db,id,actor,time,summary,guard=id){return q(db,'INSERT OR IGNORE INTO audit_log(operation,revision,actor,at,summary) SELECT ?,revision,?,?,? FROM tree_state WHERE id=1 AND last_operation=?',id,actor,time,String(summary||'Zmiana drzewa'),guard);}
function trimAudit(db){return q(db,'DELETE FROM audit_log WHERE operation NOT IN (SELECT operation FROM audit_log ORDER BY revision DESC LIMIT 1000)');}
export async function savePatch(db,actor,body,time=new Date().toISOString(),authorization=null){
 const id=operationId(body.operationId),previous=await q(db,'SELECT revision,actor FROM audit_log WHERE operation=?',id).first();if(previous){if(previous.actor!==actor)conflict();return {revision:previous.revision,replayed:true};}
 if(!Number.isInteger(body.baseRevision)||!Array.isArray(body.operations)||body.operations.length>30)throw new StoreError(400,'Nieprawidłowy pakiet zmian.');
 const {head,rows}=await treeRead(db,true);if(head.revision!==body.baseRevision)conflict();if(!head.revision)throw new StoreError(409,'Najpierw utwórz wspólne drzewo.');
 if(body.metadata!==undefined&&body.metadata!==null)validateMetadata(body.metadata);
 const seen=new Set(),changes=body.operations.map(op=>{if(!op||typeof op!=='object'||Array.isArray(op))throw new StoreError(400,'Nieprawidłowa operacja.');if(!COLLECTIONS.includes(op.collection)||typeof op.id!=='string')throw new StoreError(400,'Nieprawidłowa kolekcja.');const key=op.collection+'|'+op.id;if(seen.has(key))throw new StoreError(400,'Powtórzona zmiana.');seen.add(key);if(op.remove)return {...op,bytes:0};const record=validateRecord(op.collection,op.value);if(record.id!==op.id)throw new StoreError(400,'Identyfikator zapisu nie pasuje.');return {...op,...record};});
 const base=fromRows(head.metadata,rows),next=applyPatch(base,{operations:changes,metadata:body.metadata||null});validateReferences(next);
 let bytes=rows.reduce((n,r)=>n+r.byte_len,0);for(const op of changes){bytes-=rows.find(r=>r.collection===op.collection&&r.id===op.id)?.byte_len||0;bytes+=op.bytes;}checkSize(bytes);
 const meta=body.metadata?metadataText(next):head.metadata;
 const writeToken=crypto.randomUUID(),guards=[],guardArgs=[];
 if(authorization?.policyVersion!==null&&authorization?.policyVersion!==undefined){guards.push('COALESCE((SELECT version FROM account_access WHERE actor=?),0)=?');guardArgs.push(authorization.actor,authorization.policyVersion);}
 if(authorization?.accountId){guards.push('EXISTS(SELECT 1 FROM login_accounts WHERE id=? AND active=1 AND role=? AND auth_version=?)');guardArgs.push(authorization.accountId,authorization.role,authorization.authVersion);}
 else if(authorization?.role==='editor'){guards.push("EXISTS(SELECT 1 FROM members WHERE email=? AND active=1 AND role='editor')");guardArgs.push(actor);}
 const statements=[q(db,'UPDATE tree_state SET revision=revision+1,metadata=?,last_operation=?,updated_at=?,updated_by=? WHERE id=1 AND revision=?'+(guards.length?' AND '+guards.join(' AND '):''),meta,writeToken,time,actor,body.baseRevision,...guardArgs)];
 for(const op of changes)statements.push(op.remove?q(db,'DELETE FROM entities WHERE generation=? AND collection=? AND id=? AND EXISTS(SELECT 1 FROM tree_state WHERE id=1 AND last_operation=?)',head.generation,op.collection,op.id,writeToken):q(db,'INSERT INTO entities(generation,collection,id,payload,byte_len) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM tree_state WHERE id=1 AND last_operation=?) ON CONFLICT(generation,collection,id) DO UPDATE SET payload=excluded.payload,byte_len=excluded.byte_len',head.generation,op.collection,op.id,op.payload,op.bytes,writeToken));
 statements.push(auditStatement(db,id,actor,time,auditPayload(body.summary,personChanges(base,next,changes.filter(op=>op.collection==='people'&&!op.remove).map(op=>op.id))),writeToken),trimAudit(db));
 const result=await db.batch(statements);if(!result[0].meta.changes)conflict();return {revision:body.baseRevision+1,updatedAt:time};
}
export async function startImport(db,actor,body,time=new Date().toISOString()){
 const head=await treeHead(db);if(head.revision!==body.baseRevision)conflict();const generation=crypto.randomUUID(),metadata=metadataText(validateMetadata(body.metadata||{}));
 // Pages has no Cron: discard only expired, uncommitted import staging records.
 // Current live records and backup slots are excluded from this maintenance.
 await db.batch([...expiredImportStatements(db,time),q(db,'INSERT INTO import_jobs(generation,actor,base_revision,metadata,created_at) VALUES(?,?,?,?,?)',generation,actor,body.baseRevision,metadata,time)]);return {generation};
}
function expiredImportStatements(db,time){const cutoff=new Date(new Date(time).getTime()-3600000).toISOString();return [q(db,'DELETE FROM entities WHERE generation IN (SELECT generation FROM import_jobs WHERE created_at<?) AND generation NOT IN (SELECT generation FROM tree_state)',cutoff),q(db,'DELETE FROM import_jobs WHERE created_at<? AND generation NOT IN (SELECT generation FROM tree_state)',cutoff)];}
async function importJob(db,generation,actor,now){const job=await q(db,'SELECT * FROM import_jobs WHERE generation=? AND actor=?',generation,actor).first();if(!job||new Date(now)-new Date(job.created_at)>3600000)throw new StoreError(404,'Import wygasł lub nie istnieje.');return job;}
export async function importRecords(db,generation,actor,body,now=new Date().toISOString()){
 await importJob(db,generation,actor,now);if(!Array.isArray(body.records)||body.records.length>30||!body.records.length)throw new StoreError(400,'Nieprawidłowy pakiet importu.');
 const statements=body.records.map(item=>{if(!item||typeof item!=='object'||Array.isArray(item))throw new StoreError(400,'Nieprawidłowy zapis importu.');const r=validateRecord(item.collection,item.value);return q(db,'INSERT INTO entities(generation,collection,id,payload,byte_len) VALUES(?,?,?,?,?) ON CONFLICT(generation,collection,id) DO UPDATE SET payload=excluded.payload,byte_len=excluded.byte_len',generation,item.collection,r.id,r.payload,r.bytes);});
 const existing=(await q(db,'SELECT collection,id,byte_len FROM entities WHERE generation=?',generation).all()).results;const sizes=new Map(existing.map(r=>[r.collection+'|'+r.id,r.byte_len]));for(const item of body.records){const r=validateRecord(item.collection,item.value);sizes.set(item.collection+'|'+r.id,r.bytes);}checkSize([...sizes.values()].reduce((n,b)=>n+b,0));await db.batch(statements);return {accepted:body.records.length};
}
export async function finishImport(db,generation,actor,body,now=new Date().toISOString()){
 const id=operationId(body.operationId),replay=await q(db,'SELECT revision,actor FROM audit_log WHERE operation=?',id).first();if(replay){if(replay.actor!==actor)conflict();return {revision:replay.revision,replayed:true};}
 const job=await importJob(db,generation,actor,now),rows=(await q(db,"SELECT collection,id,json_remove(payload,'$.photo','$.person.photo') payload,byte_len FROM entities WHERE generation=?",generation).all()).results;
 checkSize(rows.reduce((n,r)=>n+r.byte_len,0));validateReferences(fromRows(job.metadata,rows));
 const statements=[q(db,'UPDATE tree_state SET revision=revision+1,generation=?,metadata=?,last_operation=?,updated_at=?,updated_by=? WHERE id=1 AND revision=?',generation,job.metadata,id,now,actor,job.base_revision),auditStatement(db,id,actor,now,'Import wspólnego drzewa'),q(db,'DELETE FROM import_jobs WHERE generation=? AND EXISTS(SELECT 1 FROM tree_state WHERE last_operation=?)',generation,id),q(db,'DELETE FROM entities WHERE generation NOT IN (SELECT generation FROM tree_state UNION SELECT generation FROM import_jobs)'),trimAudit(db)];
 const result=await db.batch(statements);if(!result[0].meta.changes)conflict();return {revision:job.base_revision+1,updatedAt:now};
}
export async function rotateBackup(db,time=Date.now()){
 const {day,slot,cutoff}=utcBackupInfo(time),created=new Date(time).toISOString(),head=await treeHead(db);if(!head.revision)return {skipped:'not_initialised'};
 // All copy/delete/metadata operations share one D1 transaction. A failed copy
 // rolls back, retaining the previous slot. Repeated or older runs do not replace it.
 const guard="COALESCE((SELECT day FROM backup_slots WHERE slot=?),'')<?";
 await db.batch([
  q(db,`DELETE FROM backup_entities WHERE slot=? AND ${guard}`,slot,slot,day),
  q(db,`INSERT INTO backup_entities(slot,collection,id,payload,byte_len) SELECT ?,collection,id,payload,byte_len FROM entities WHERE generation=(SELECT generation FROM tree_state WHERE id=1) AND ${guard}`,slot,slot,day),
  q(db,'INSERT INTO backup_slots(slot,day,revision,metadata,created_at) SELECT ?,?,revision,metadata,? FROM tree_state WHERE id=1 ON CONFLICT(slot) DO UPDATE SET day=excluded.day,revision=excluded.revision,metadata=excluded.metadata,created_at=excluded.created_at WHERE backup_slots.day<excluded.day',slot,day,created),
  q(db,'DELETE FROM backup_entities WHERE slot IN (SELECT slot FROM backup_slots WHERE day<?)',cutoff),q(db,'DELETE FROM backup_slots WHERE day<?',cutoff),
  q(db,'DELETE FROM entities WHERE generation IN (SELECT generation FROM import_jobs WHERE created_at<?) AND generation NOT IN (SELECT generation FROM tree_state)',new Date(time-3600000).toISOString()),
  q(db,'DELETE FROM import_jobs WHERE created_at<?',new Date(time-3600000).toISOString())
 ]);
 return {day,slot};
}
export async function manualBackup(db,time=Date.now()){
 const head=await treeHead(db);if(!head.revision)return {skipped:'not_initialised'};
 const created=new Date(time).toISOString(),day=created.slice(0,10),slot='((SELECT sequence FROM backup_counter WHERE id=1)-1)%7';
 // Counter, slot replacement and snapshot are one transaction. Selection stays
 // valid across concurrent clicks, including two snapshots in one millisecond.
 const results=await db.batch([
  q(db,'UPDATE backup_counter SET sequence=sequence+1 WHERE id=1'),
  q(db,`DELETE FROM backup_entities WHERE slot=${slot}`),
  q(db,`INSERT INTO backup_entities(slot,collection,id,payload,byte_len) SELECT ${slot},collection,id,payload,byte_len FROM entities WHERE generation=(SELECT generation FROM tree_state WHERE id=1)`),
  q(db,`INSERT INTO backup_slots(slot,day,revision,metadata,created_at,sequence) SELECT ${slot},?,revision,metadata,?,(SELECT sequence FROM backup_counter WHERE id=1) FROM tree_state WHERE id=1 ON CONFLICT(slot) DO UPDATE SET day=excluded.day,revision=excluded.revision,metadata=excluded.metadata,created_at=excluded.created_at,sequence=excluded.sequence`,day,created),
  q(db,'DELETE FROM entities WHERE generation IN (SELECT generation FROM import_jobs WHERE created_at<?) AND generation NOT IN (SELECT generation FROM tree_state)',new Date(time-3600000).toISOString()),
  q(db,'DELETE FROM import_jobs WHERE created_at<?',new Date(time-3600000).toISOString()),
  q(db,'SELECT slot,day,revision,created_at,sequence FROM backup_slots WHERE sequence=(SELECT sequence FROM backup_counter WHERE id=1)')
 ]);
 return {...results.at(-1).results[0],mode:'manual'};
}
export async function backupList(db,time=Date.now(),mode='daily'){return (await (mode==='manual'?q(db,'SELECT slot,day,revision,created_at,sequence FROM backup_slots ORDER BY sequence DESC,created_at DESC'):q(db,'SELECT slot,day,revision,created_at FROM backup_slots WHERE day>=? ORDER BY day DESC',utcBackupInfo(time).cutoff)).all()).results;}
export async function readBackup(db,slot,time=Date.now(),mode='daily'){
 const results=await db.batch([mode==='manual'?q(db,'SELECT * FROM backup_slots WHERE slot=?',slot):q(db,'SELECT * FROM backup_slots WHERE slot=? AND day>=?',slot,utcBackupInfo(time).cutoff),q(db,'SELECT collection,id,payload,byte_len FROM backup_entities WHERE slot=? ORDER BY collection,id',slot)]);const backup=results[0].results[0];if(!backup)throw new StoreError(404,'Kopia nie istnieje lub wygasła.');return {head:{...backup,updated_at:backup.created_at},rows:results[1].results};
}
export async function restoreBackup(db,slot,actor,body,time=Date.now(),mode='daily'){
 const id=operationId(body.operationId),replayed=await q(db,'SELECT revision,actor FROM audit_log WHERE operation=?',id).first();if(replayed){if(replayed.actor!==actor)conflict();return {revision:replayed.revision,replayed:true};}
 const now=new Date(time).toISOString(),backup=await (mode==='manual'?q(db,'SELECT * FROM backup_slots WHERE slot=?',slot):q(db,'SELECT * FROM backup_slots WHERE slot=? AND day>=?',slot,utcBackupInfo(time).cutoff)).first();if(!backup)throw new StoreError(404,'Kopia nie istnieje lub wygasła.');
 if((body.backupCreatedAt&&body.backupCreatedAt!==backup.created_at)||(body.backupSequence!==undefined&&body.backupSequence!==backup.sequence))throw new StoreError(409,'Wybrana kopia została zastąpiona. Odśwież listę kopii.');
 const generation=crypto.randomUUID();
 const result=await db.batch([q(db,`UPDATE tree_state SET revision=revision+1,generation=?,metadata=?,last_operation=?,updated_at=?,updated_by=? WHERE id=1 AND revision=? AND EXISTS(SELECT 1 FROM backup_slots WHERE slot=? AND day=? AND revision=? AND created_at=?${mode==='manual'?' AND sequence=?':''})`,generation,backup.metadata,id,now,actor,body.baseRevision,slot,backup.day,backup.revision,backup.created_at,...(mode==='manual'?[backup.sequence]:[])),q(db,'INSERT INTO entities(generation,collection,id,payload,byte_len) SELECT ?,collection,id,payload,byte_len FROM backup_entities WHERE slot=? AND EXISTS(SELECT 1 FROM tree_state WHERE last_operation=?)',generation,slot,id),auditStatement(db,id,actor,now,'Przywrócono kopię '+backup.day),q(db,'DELETE FROM entities WHERE generation NOT IN (SELECT generation FROM tree_state UNION SELECT generation FROM import_jobs)'),trimAudit(db)]);
 if(!result[0].meta.changes)conflict();return {revision:body.baseRevision+1};
}
