import {StoreError} from './store.mjs';
const encoder=new TextEncoder(),PREFIX='kp1$600000$';
const hex=value=>Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,'0')).join('');
function equal(left,right){if(left.length!==right.length)return false;let difference=0;for(let i=0;i<left.length;i++)difference|=left.charCodeAt(i)^right.charCodeAt(i);return difference===0;}
export function validateCredential(value){
 if(!value||value.version!==1||value.iterations!==600000||typeof value.salt!=='string'||!/^[A-Za-z0-9+/]{22}==$/.test(value.salt)||typeof value.proof!=='string'||!/^[a-f0-9]{64}$/.test(value.proof))throw new StoreError(400,'Odśwież stronę i wpisz hasło ponownie. Wymagana jest aktualna wersja logowania.');
 const salt=Uint8Array.from(atob(value.salt),c=>c.charCodeAt(0));if(salt.length!==16||btoa(String.fromCharCode(...salt))!==value.salt)throw new StoreError(400,'Nieprawidłowe parametry hasła.');
 return value;
}
async function keyedProof(env,salt,proof){
 const key=await crypto.subtle.importKey('raw',encoder.encode(env.AUTH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',key,encoder.encode('kronika-password-v1\0'+salt+'\0'+proof)));
}
export async function storeCredential(value,env){const c=validateCredential(value);return {salt:c.salt,hash:PREFIX+await keyedProof(env,c.salt,c.proof)};}
export async function verifyCredential(account,value,env){
 const c=validateCredential(value);
 if(account&&!(account.password_hash||'').startsWith(PREFIX))throw new StoreError(409,'Hasło tego konta pochodzi ze starszej wersji. Administrator musi je zresetować; własne konto odzyskaj na /setup.');
 const actual=await keyedProof(env,c.salt,c.proof),expected=account?.password_hash?.slice(PREFIX.length)||'0'.repeat(64);
 return Boolean(account&&equal(c.salt,account.password_salt)&&equal(actual,expected));
}
export function verifierIsCurrent(account){return Boolean(account?.password_hash?.startsWith(PREFIX));}
