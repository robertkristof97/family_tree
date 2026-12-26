import {StoreError} from './store.mjs';
import {storeCredential} from './password-verifier.mjs';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args),encoder=new TextEncoder();
const digest=async token=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(token))),n=>n.toString(16).padStart(2,'0')).join('');
const random=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
export async function invitationSchema(db){try{await q(db,'SELECT id FROM account_invitations LIMIT 1').first();}catch{throw new StoreError(503,'Wykonaj migrację 0006_invitations.sql w bazie D1.');}}
export async function createInvitation(db,accountId,actor,now=Date.now()){
 await invitationSchema(db);const account=await q(db,'SELECT id,username,name,active,role,auth_version FROM login_accounts WHERE id=?',accountId).first();if(!account||account.role==='owner'||account.active)throw new StoreError(400,'Zaproszenie można utworzyć tylko dla nieaktywnego konta rodzinnego.');
 const token=random(),id=crypto.randomUUID(),expiresAt=now+7*86400000;
 await db.batch([q(db,'DELETE FROM account_invitations WHERE account_id=? OR expires_at<=?',accountId,now),q(db,'INSERT INTO account_invitations(id,account_id,token_digest,auth_version,expires_at,created_at,created_by) VALUES(?,?,?,?,?,?,?)',id,accountId,await digest(token),account.auth_version,expiresAt,new Date(now).toISOString(),actor)]);
 return {saved:true,id,token,username:account.username,name:account.name,expiresAt};
}
export async function listInvitations(db,now=Date.now()){await invitationSchema(db);return (await q(db,'SELECT i.id,a.username,a.name,i.expires_at AS expiresAt,i.used_at AS usedAt,CASE WHEN a.auth_version=i.auth_version AND a.active=0 THEN 1 ELSE 0 END AS current FROM account_invitations i JOIN login_accounts a ON a.id=i.account_id WHERE i.expires_at>? ORDER BY i.created_at DESC',now).all()).results;}
export async function revokeInvitation(db,id){await invitationSchema(db);await q(db,'DELETE FROM account_invitations WHERE id=?',String(id)).run();return {saved:true};}
async function validInvite(db,token,now){if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new StoreError(410,'Zaproszenie jest nieprawidłowe, wygasło lub zostało wykorzystane.');await invitationSchema(db);const row=await q(db,'SELECT i.*,a.username,a.name FROM account_invitations i JOIN login_accounts a ON a.id=i.account_id WHERE i.token_digest=? AND i.expires_at>? AND i.used_at IS NULL AND a.active=0 AND a.role<>\'owner\' AND a.auth_version=i.auth_version',await digest(token),now).first();if(!row)throw new StoreError(410,'Zaproszenie jest nieprawidłowe, wygasło lub zostało wykorzystane.');return row;}
export async function inspectInvitation(db,token,now=Date.now()){const row=await validInvite(db,token,now);return {username:row.username,name:row.name,expiresAt:row.expires_at};}
export async function acceptInvitation(db,token,credential,env,now=Date.now()){
 const row=await validInvite(db,token,now),password=await storeCredential(credential,env),claim=crypto.randomUUID(),at=new Date(now).toISOString();
 const result=await db.batch([q(db,'UPDATE account_invitations SET used_at=? WHERE id=? AND used_at IS NULL AND expires_at>? AND EXISTS(SELECT 1 FROM login_accounts a WHERE a.id=account_id AND a.active=0 AND a.auth_version=account_invitations.auth_version) AND (SELECT COUNT(*) FROM login_accounts WHERE active=1)<50',claim,row.id,now),q(db,'UPDATE login_accounts SET password_salt=?,password_hash=?,active=1,auth_version=auth_version+1,updated_at=? WHERE id=? AND active=0 AND auth_version=? AND EXISTS(SELECT 1 FROM account_invitations i WHERE i.id=? AND i.used_at=?)',password.salt,password.hash,at,row.account_id,row.auth_version,row.id,claim)]);
 if(!result[1].meta.changes)throw new StoreError(410,'Zaproszenie wygasło lub zostało już wykorzystane.');return {saved:true,username:row.username};
}
