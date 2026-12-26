import {StoreError} from './store.mjs';

const ACCOUNT_SCHEMA={
 login_accounts:['id','username','name','role','person_id','active','password_salt','password_hash','auth_version','created_at','updated_at'],
 login_sessions:['digest','account_id','auth_version','expires_at'],
 login_limits:['key','attempts','expires_at']
};
const TREE_SCHEMA={
 tree_state:['id','revision','generation','metadata','last_operation','updated_at','updated_by'],
 entities:['generation','collection','id','payload','byte_len'],
 import_jobs:['generation','actor','base_revision','metadata','created_at'],
 audit_log:['operation','revision','actor','at','summary'],
 backup_slots:['slot','day','revision','metadata','created_at'],
 backup_entities:['slot','collection','id','payload','byte_len'],
 preferences:['email','person_id'],
 site_reference_assets:['path','mime','base64'],
 account_access:['actor','policy','version','updated_at','updated_by']
};
export class SetupProblem extends StoreError{
 constructor(code,message,details={},status=503){super(status,message);this.code=code;this.details=details;}
}
class AuthOperationError extends Error{
 constructor(stage,cause){super('Authentication operation failed');this.stage=stage;this.cause=cause;}
}
export async function authStep(stage,operation){
 try{return await operation();}catch(error){if(error instanceof StoreError||error instanceof AuthOperationError)throw error;throw new AuthOperationError(stage,error);}
}
export async function inspectConfiguration(env,full=false){
 const schema={...ACCOUNT_SCHEMA,...(full?TREE_SCHEMA:{})};
 if(full&&env.BACKUP_MODE==='manual'){
  schema.backup_slots=[...schema.backup_slots,'sequence'];
  schema.backup_counter=['id','sequence'];
 }
 if(!env.DB||typeof env.DB.prepare!=='function'||typeof env.DB.batch!=='function')throw new SetupProblem('D1_BINDING_INVALID','Binding DB nie wskazuje bazy D1. Sprawdź ustawienia Production i wdroż pakiet ponownie.');
 const tables=Object.keys(schema),results=await authStep('schema_query',()=>env.DB.batch(tables.map(table=>env.DB.prepare(`PRAGMA table_info(${table})`))));
 const missingTables=[],missingColumns=[];
 for(let i=0;i<tables.length;i++){
  const names=new Set((results[i].results||[]).map(row=>row.name));
  if(!names.size)missingTables.push(tables[i]);
  else for(const column of schema[tables[i]])if(!names.has(column))missingColumns.push(tables[i]+'.'+column);
 }
 const missingRows=[];
 if(full){
  for(const table of ['tree_state',...(env.BACKUP_MODE==='manual'?['backup_counter']:[])]){
   if(!missingTables.includes(table)&&!missingColumns.some(name=>name.startsWith(table+'.'))&&!await authStep('schema_query',()=>env.DB.prepare(`SELECT id FROM ${table} WHERE id=1`).first()))missingRows.push(table+'.id=1');
  }
 }
 return {ready:!missingTables.length&&!missingColumns.length&&!missingRows.length,missingTables,missingColumns,missingRows,checkedTables:tables.length,backupMode:env.BACKUP_MODE==='manual'?'manual':'daily'};
}
export function requireAccountSchema(report){
 if(!report.ready)throw new SetupProblem('D1_SCHEMA_INCOMPLETE',`Niepełny schemat kont D1. Braki: ${[...report.missingTables,...report.missingColumns].join(', ')}. Wykonaj 0003_password_accounts.sql w bazie przypisanej do DB.`,report);
}
export function authFailure(error){
 if(error instanceof StoreError)return {status:error.status,value:{error:error.message,...(error.code?{code:error.code,details:error.details}:{})}};
 const stage=error.stage||'authentication',code='AUTH_'+stage.toUpperCase();
 const labels={schema_query:'sprawdzenie schematu D1',session_cleanup:'porządkowanie sesji D1',rate_limit:'zapis limitu prób D1',account_lookup:'odczyt konta D1',password_hash:'obliczenie skrótu hasła',account_write:'zapis konta D1',session_create:'utworzenie sesji D1',setup_key:'sprawdzenie klucza konfiguracji'};
 const cause=error.cause||error;
 // Do not log request bodies, keys, passwords, SQL values or family records.
 console.error('Kronika authentication failure',{code,stage,type:/^[A-Za-z]{1,40}$/.test(cause.name||'')?cause.name:'Error'});
 const message=`Nie udało się zakończyć konfiguracji lub logowania. Krok: ${labels[stage]||'obsługa logowania'}. Kod: ${code}. Szczegóły w logach Functions.`;
 return {status:503,value:{error:message,code,stage}};
}
