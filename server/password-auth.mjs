import {inviteHtml,inviteJs} from './invite-page.mjs';
import {invitationSchema,createInvitation,inspectInvitation,acceptInvitation} from './invitations.mjs';
import {fetchWithTimeout} from '../app/network.mjs';
import {BUILD_ID,RELEASE,COMMIT_SHA} from '../app/release.mjs';
import {readAccess,validatePolicy,DEFAULT_POLICY,accessData,scopedData} from './access-control.mjs';
import {StoreError} from './store.mjs';
import {storeCredential,verifyCredential,verifierIsCurrent} from './password-verifier.mjs';
import {PASSWORD_PROOF_SOURCE} from './password-proof-source.mjs';
import {SetupProblem,authStep,inspectConfiguration,requireAccountSchema,authFailure} from './setup-diagnostics.mjs';
import {loginHtml,setupHtml,authCss,authJs,setupDiagnosticJs} from './login-pages.mjs';
import {parseJsonObject} from './security-headers.mjs';
const encoder=new TextEncoder(),COOKIE='__Host-kronika',SESSION_MS=8*3600000;
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const base64=bytes=>btoa(String.fromCharCode(...bytes));
const decode=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
const hex=bytes=>[...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('');
const random=length=>base64(crypto.getRandomValues(new Uint8Array(length))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const fail=()=>{throw new StoreError(401,'Nieprawidłowy login lub hasło.');};
export const passwordMode=env=>env.AUTH_MODE==='password';
export function passwordConfigured(env){return Boolean(env.DB&&typeof env.AUTH_SECRET==='string'&&env.AUTH_SECRET.length>=32);}
function username(value){const name=String(value||'').normalize('NFC').trim().toLowerCase();if(!/^[\p{L}\p{N}_.@-]{3,80}$/u.test(name))throw new StoreError(400,'Login: 3–80 liter, cyfr albo znaków . _ @ -.');return name;}
function secretEqual(a,b){const left=encoder.encode(a),right=encoder.encode(b);if(left.length!==right.length)return false;let difference=0;for(let i=0;i<left.length;i++)difference|=left[i]^right[i];return difference===0;}
async function digest(value){return hex(await crypto.subtle.digest('SHA-256',encoder.encode(value)));}
async function sessionDigest(token,env){const key=await crypto.subtle.importKey('raw',encoder.encode(env.AUTH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',key,encoder.encode(token)));}
async function smallBody(request){if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new StoreError(415,'Wymagany JSON.');const reader=request.body?.getReader();if(!reader)throw new StoreError(400,'Brak danych.');const chunks=[];let total=0;for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>16384){await reader.cancel();throw new StoreError(413,'Żądanie jest zbyt duże.');}chunks.push(value);}const bytes=new Uint8Array(total);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}try{return parseJsonObject(new TextDecoder().decode(bytes));}catch{throw new StoreError(400,'Nieprawidłowy JSON.');}}
function origin(request){if(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('Sec-Fetch-Site')==='cross-site')throw new StoreError(403,'Niedozwolone źródło żądania.');}
async function throttle(request,env,name,now){const window=Math.floor(now/600000),address=request.headers.get('CF-Connecting-IP')||'unknown';const keys=await Promise.all([digest('ip:'+address+':'+window),digest('user:'+name+':'+window)]);const results=await env.DB.batch(keys.map(key=>q(env.DB,'INSERT INTO login_limits(key,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1 RETURNING attempts',key,(window+1)*600000)));if(results[0].results[0].attempts>25||results[1].results[0].attempts>10)throw new StoreError(429,'Za dużo prób. Spróbuj ponownie za 10 minut.');}
async function createSession(account,env,now){const token=random(32),key=await sessionDigest(token,env);await q(env.DB,'INSERT INTO login_sessions(digest,account_id,auth_version,expires_at) VALUES(?,?,?,?)',key,account.id,account.auth_version,now+SESSION_MS).run();return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_MS/1000}`;}
function sessionToken(request){const raw=request.headers.get('Cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);return raw&&/^[A-Za-z0-9_-]{43}$/.test(raw)?raw:null;}
export async function passwordIdentity(request,env,now=Date.now()){if(!passwordConfigured(env))return null;const token=sessionToken(request);if(!token)return null;const key=await sessionDigest(token,env),account=await q(env.DB,'SELECT a.id,a.username,a.name,a.role,a.person_id,a.auth_version FROM login_sessions s JOIN login_accounts a ON a.id=s.account_id WHERE s.digest=? AND s.expires_at>? AND a.active=1 AND a.auth_version=s.auth_version',key,now).first();return account?{email:'account:'+account.id,name:account.name,username:account.username,role:account.role,personId:account.person_id,accountId:account.id,authVersion:account.auth_version}:null;}
function publicPage(body,type='text/html; charset=utf-8',status=200){return new Response(body,{status,headers:{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}});}
export function loginResponse(){return publicPage(loginHtml);}
function requireSetupSecret(env){if(typeof env.ADMIN_SETUP_KEY!=='string'||env.ADMIN_SETUP_KEY.length<32)throw new StoreError(503,'Ustaw prywatny ADMIN_SETUP_KEY w Cloudflare.');}
async function verifySetupKey(env,body){
 requireSetupSecret(env);
 if(typeof body.setupKey!=='string'||body.setupKey.length>200||!secretEqual(await digest(body.setupKey),await digest(env.ADMIN_SETUP_KEY)))throw new StoreError(401,'Nieprawidłowy klucz konfiguracji.');
}
async function setupAdministrator(request,env,body,now,recovery){
 requireSetupSecret(env);
 const report=await inspectConfiguration(env);
 // Keep throttling wrong setup keys when the account schema is usable. If it is
 // incomplete, disclose its names only after the private key has been verified.
 if(report.ready){await authStep('session_cleanup',()=>cleanAuth(env.DB,now));await authStep('rate_limit',()=>throttle(request,env,'setup',now));}
 await authStep('setup_key',()=>verifySetupKey(env,body));requireAccountSchema(report);
 const login=username(body.username),name=String(body.name||'').trim();
 if(!name||name.length>80)throw new StoreError(400,'Podaj nazwę konta (do 80 znaków).');
 const existing=await authStep('account_lookup',()=>q(env.DB,"SELECT * FROM login_accounts WHERE id='admin'").first());
 if(recovery&&!existing)throw new StoreError(409,'Najpierw utwórz administratora.');
 if(!recovery&&existing)throw new SetupProblem('ADMIN_EXISTS','Konto administratora już istnieje. Zaloguj się lub użyj przycisku odzyskania na /setup.',{},409);
 const password=await authStep('password_hash',()=>storeCredential(body.credential,env)),at=new Date(now).toISOString();
 if(recovery){
  const result=await authStep('account_write',()=>env.DB.batch([q(env.DB,"UPDATE login_accounts SET username=?,name=?,password_salt=?,password_hash=?,active=1,auth_version=auth_version+1,updated_at=? WHERE id='admin' AND role='owner'",login,name,password.salt,password.hash,at),q(env.DB,"DELETE FROM login_sessions WHERE account_id='admin'")]));
  if(!result[0].meta.changes)throw new StoreError(409,'Nie można odzyskać administratora.');
 }else{
  const result=await authStep('account_write',()=>q(env.DB,"INSERT OR IGNORE INTO login_accounts(id,username,name,role,person_id,password_salt,password_hash,created_at,updated_at) VALUES('admin',?,?,'owner','P001',?,?,?,?)",login,name,password.salt,password.hash,at,at).run());
  if(!result.meta.changes)throw new SetupProblem('ADMIN_EXISTS','Konto administratora już istnieje. Zaloguj się lub użyj przycisku odzyskania na /setup.',{},409);
 }
 const account=await authStep('account_lookup',()=>q(env.DB,"SELECT * FROM login_accounts WHERE id='admin'").first());
 return json({saved:true},200,{'Set-Cookie':await authStep('session_create',()=>createSession(account,env,now))});
}
export async function authRoute(request,env,now=Date.now()){if(!passwordMode(env))return null;const path=new URL(request.url).pathname;
 if(request.method==='GET'&&path==='/invite')return publicPage(inviteHtml);
 if(request.method==='GET'&&path==='/invite.js')return publicPage(inviteJs,'application/javascript; charset=utf-8');
 if(request.method==='GET'&&path==='/api/version')return json({buildId:BUILD_ID,release:RELEASE,commit:COMMIT_SHA});
 if(request.method==='GET'&&(path==='/login'||path==='/setup'))return publicPage(path==='/setup'?setupHtml:loginHtml);
 if(request.method==='GET'&&path==='/network.mjs')return publicPage('export const fetchWithTimeout='+fetchWithTimeout.toString()+';','application/javascript; charset=utf-8');
 if(request.method==='GET'&&path==='/password-proof.mjs')return publicPage(PASSWORD_PROOF_SOURCE,'application/javascript; charset=utf-8');
 if(request.method==='GET'&&path==='/auth.css')return publicPage(authCss,'text/css; charset=utf-8');if(request.method==='GET'&&path==='/auth.js')return publicPage(authJs+setupDiagnosticJs,'application/javascript; charset=utf-8');
 if(!path.startsWith('/api/auth/'))return null;if(!passwordConfigured(env))return json({error:'Ustaw DB i prywatny AUTH_SECRET (co najmniej 32 znaki) w Cloudflare.'},503);
 try{if(request.method!=='POST')throw new StoreError(405,'Wymagany POST.');origin(request);const body=await smallBody(request);
 if(path==='/api/auth/setup'||path==='/api/auth/recover')return await setupAdministrator(request,env,body,now,path.endsWith('/recover'));
 if(path==='/api/auth/diagnostics'){
  await authStep('setup_key',()=>verifySetupKey(env,body));
  const report=await inspectConfiguration(env,true);
  const authReady=!report.missingTables.some(t=>t.startsWith('login_'))&&!report.missingColumns.some(t=>t.startsWith('login_'));
  let adminExists=null;
  if(authReady){await authStep('session_cleanup',()=>cleanAuth(env.DB,now));await authStep('rate_limit',()=>throttle(request,env,'setup-check',now));}
  if(!report.missingTables.includes('login_accounts')&&!report.missingColumns.some(t=>t.startsWith('login_accounts.')))adminExists=Boolean(await authStep('account_lookup',()=>q(env.DB,"SELECT id FROM login_accounts WHERE id='admin'").first()));
  const legacyAccounts=authReady?(await authStep('account_lookup',()=>q(env.DB,"SELECT COUNT(*) n FROM login_accounts WHERE password_hash NOT LIKE 'kp1$600000$%'").first())).n:null;
  return json({...report,code:report.ready?'CONFIG_READY':'D1_SCHEMA_INCOMPLETE',adminExists,legacyAccounts,passwordScheme:'browser-pbkdf2-600000+hmac-v1',buildId:BUILD_ID,release:RELEASE});
 }
 await authStep('session_cleanup',()=>cleanAuth(env.DB,now));
 if(path==='/api/auth/invite-info'||path==='/api/auth/invite-accept'){await throttle(request,env,'invite',now);return json(path.endsWith('invite-info')?await inspectInvitation(env.DB,body.token,now):await acceptInvitation(env.DB,body.token,body.credential,env,now));}
 if(path==='/api/auth/challenge'){
  const login=username(body.username);await authStep('rate_limit',()=>throttle(request,env,'challenge:'+login,now));
  const account=await authStep('account_lookup',()=>q(env.DB,'SELECT password_salt FROM login_accounts WHERE username=?',login).first());
  const fakeKey=await crypto.subtle.importKey('raw',encoder.encode(env.AUTH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const fake=base64(new Uint8Array(await crypto.subtle.sign('HMAC',fakeKey,encoder.encode('kronika-challenge-v1\0'+login))).slice(0,16));
  return json({version:1,iterations:600000,salt:account?.password_salt||fake});
 }
 if(path==='/api/auth/login'){const login=username(body.username);await authStep('rate_limit',()=>throttle(request,env,login,now));const account=await authStep('account_lookup',()=>q(env.DB,'SELECT * FROM login_accounts WHERE username=?',login).first());if(!await authStep('password_hash',()=>verifyCredential(account,body.credential,env))||!account.active)fail();return json({saved:true},200,{'Set-Cookie':await authStep('session_create',()=>createSession(account,env,now))});}
 const user=await passwordIdentity(request,env,now);if(!user){const error=new StoreError(401,'Sesja wygasła. Zaloguj się ponownie.');error.code='SESSION_EXPIRED';throw error;}
 if(path==='/api/auth/logout'){const token=sessionToken(request);if(token)await q(env.DB,'DELETE FROM login_sessions WHERE digest=?',await sessionDigest(token,env)).run();return json({saved:true},200,{'Set-Cookie':`${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`});}
 if(path==='/api/auth/password'){await authStep('rate_limit',()=>throttle(request,env,'password:'+user.accountId,now));const account=await q(env.DB,'SELECT * FROM login_accounts WHERE id=?',user.accountId).first();if(!await verifyCredential(account,body.currentCredential,env))fail();const password=await storeCredential(body.credential,env);await env.DB.batch([q(env.DB,'UPDATE login_accounts SET password_salt=?,password_hash=?,auth_version=auth_version+1,updated_at=? WHERE id=?',password.salt,password.hash,new Date(now).toISOString(),user.accountId),q(env.DB,'DELETE FROM login_sessions WHERE account_id=?',user.accountId)]);const updated=await q(env.DB,'SELECT * FROM login_accounts WHERE id=?',user.accountId).first();return json({saved:true},200,{'Set-Cookie':await createSession(updated,env,now)});}
 throw new StoreError(404,'Nie znaleziono operacji.');
 }catch(error){const failure=authFailure(error);return json(failure.value,failure.status);}}
export async function accountList(db){
 const accounts=(await q(db,'SELECT id,username,name,role,person_id AS personId,active,password_hash FROM login_accounts ORDER BY role,username').all()).results;
 let policies;try{policies=(await q(db,"SELECT actor,policy FROM account_access WHERE actor LIKE 'account:%'").all()).results;}catch{throw new StoreError(503,'Uruchom migrację 0005_family_access.sql w bazie D1.');}
 const byActor=new Map(policies.map(row=>[row.actor,row.policy]));
 return accounts.map(row=>{const {password_hash,...account}=row;account.passwordCurrent=verifierIsCurrent(row);if(account.role==='owner')return {...account,accessPolicy:{...DEFAULT_POLICY,mode:'all'}};try{return {...account,accessPolicy:validatePolicy(byActor.has('account:'+account.id)?JSON.parse(byActor.get('account:'+account.id)):DEFAULT_POLICY,null,account.personId)};}catch{return {...account,accessPolicy:{...DEFAULT_POLICY},accessWarning:'Zakres wymaga naprawy. Zapisz poprawne ustawienia konta.'};}});
}
export async function saveAccount(db,body,actor,now=Date.now(),env={}){const inviting=body.invite===true&&!body.id;if(inviting){await invitationSchema(db);body={...body,active:false,credential:{version:1,iterations:600000,salt:base64(crypto.getRandomValues(new Uint8Array(16))),proof:hex(crypto.getRandomValues(new Uint8Array(32)))}};}const id=body.id||crypto.randomUUID(),existing=body.id?await q(db,'SELECT * FROM login_accounts WHERE id=?',body.id).first():null;if(body.id&&!existing)throw new StoreError(404,'Konto nie istnieje.');const login=username(body.username),name=String(body.name||'').trim();if(!name||name.length>80)throw new StoreError(400,'Podaj nazwę konta.');const role=id==='admin'?'owner':body.role;if(!['editor','viewer'].includes(role)&&id!=='admin')throw new StoreError(400,'Wybierz rolę: edycja lub odczyt.');if(id==='admin'&&body.active===false)throw new StoreError(400,'Administrator musi pozostać aktywny.');const personId=body.personId||null;if(personId&&!await q(db,"SELECT id FROM entities WHERE generation=(SELECT generation FROM tree_state WHERE id=1) AND collection='people' AND id=?",personId).first())throw new StoreError(400,'Nie znaleziono osoby w drzewie.');if(role==='editor'&&!personId)throw new StoreError(400,'Przypisz konto rodzinne do osoby w drzewie.');const count=await q(db,'SELECT COUNT(*) n FROM login_accounts WHERE active=1 AND id<>?',id).first();if(body.active!==false&&count.n>=50)throw new StoreError(409,'Limit tej wersji: 50 aktywnych kont.');if(await q(db,'SELECT id FROM login_accounts WHERE username=? AND id<>?',login,id).first())throw new StoreError(409,'Ten login jest zajęty.');const password=body.credential?await storeCredential(body.credential,env):null;if(!existing&&!password)throw new StoreError(400,'Ustaw hasło nowego konta.');const at=new Date(now).toISOString();
 const actorKey='account:'+id,currentAccess=existing&&!body.accessPolicy?await readAccess(db,actorKey,personId,id==='admin'):null;
 const snapshot=await accessData(db),policy=id==='admin'?{...DEFAULT_POLICY,mode:'all'}:validatePolicy(body.accessPolicy??currentAccess?.policy??DEFAULT_POLICY,snapshot.data,personId);
 if(policy.mode==='focused'&&!personId&&!policy.includeIds.length)throw new StoreError(400,'Przypisz osobę lub wybierz osoby udostępnione dla konta.');
 try{await q(db,'SELECT actor FROM account_access LIMIT 1').first();}catch{throw new StoreError(503,'Brakuje konfiguracji zakresów kont. W D1 wykonaj migrację 0005_family_access.sql, a następnie spróbuj ponownie.');}
 const policyWrite=q(db,'INSERT INTO account_access(actor,policy,version,updated_at,updated_by) VALUES(?,?,1,?,?) ON CONFLICT(actor) DO UPDATE SET policy=excluded.policy,version=account_access.version+1,updated_at=excluded.updated_at,updated_by=excluded.updated_by',actorKey,JSON.stringify(policy),at,actor);
 await db.batch([policyWrite,q(db,'INSERT INTO login_accounts(id,username,name,role,person_id,active,password_salt,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET username=excluded.username,name=excluded.name,role=excluded.role,person_id=excluded.person_id,active=excluded.active,password_salt=excluded.password_salt,password_hash=excluded.password_hash,auth_version=login_accounts.auth_version+1,updated_at=excluded.updated_at',id,login,name,role,personId,body.active===false?0:1,password?.salt||existing.password_salt,password?.hash||existing.password_hash,existing?.created_at||at,at),q(db,'DELETE FROM login_sessions WHERE account_id=?',id)]);return inviting?{saved:true,id,invitation:await createInvitation(db,id,actor,now)}:{saved:true,id};}
export async function cleanAuth(db,now=Date.now()){return db.batch([q(db,'DELETE FROM login_sessions WHERE expires_at<=?',now),q(db,'DELETE FROM login_limits WHERE expires_at<=?',now)]);}

// Owner-only diagnostics: no sessions, password hashes, salts, or secrets returned.
export async function checkAccount(request,env,body,now=Date.now()) {
 const account=await q(env.DB,'SELECT * FROM login_accounts WHERE id=?',String(body.id||'')).first();
 if(!account)throw new StoreError(404,'Konto nie istnieje.');
 const checks=[],add=(code,ok,message)=>checks.push({code,ok:Boolean(ok),message});
 add('ACCOUNT_ACTIVE',account.active===1,account.active===1?'Konto jest aktywne.':'Konto jest wyłączone. W edycji konta zaznacz „Konto aktywne” i zapisz.');
 const current=verifierIsCurrent(account);
 add('PASSWORD_CURRENT',current,current?'Hasło ma aktualny format.':'Ustaw nowe hasło w edycji konta. Hasło ze starszej wersji blokuje logowanie.');
 if(body.credential){
  await throttle(request,env,'check:'+account.id,now);
  const match=current&&await verifyCredential(account,body.credential,env);
  add('PASSWORD_MATCH',match,match?'Podane hasło zgadza się z zapisanym hasłem.':'Podane hasło nie zgadza się. Ustaw je ponownie w edycji konta. Zmiana AUTH_SECRET również wymaga ponownego ustawienia haseł.');
 }
 const {data}=await accessData(env.DB),person=data.people.find(p=>p.id===account.person_id);
 add('ACCOUNT_PERSON',!account.person_id||Boolean(person),!account.person_id?'Konto nie ma osoby w centrum.':person?'Osoba w centrum: '+person.name+'.':'Przypisana osoba nie istnieje. Wybierz ją ponownie w edycji konta.');
 try {
  const access=await readAccess(env.DB,'account:'+account.id,account.person_id,account.role==='owner'),visible=scopedData(data,access);
  add('ACCESS_POLICY',true,access.restricted?'Zakres rodzinny jest poprawnie skonfigurowany.':'Konto ma dostęp do całego drzewa.');
  add('VISIBLE_FAMILY',visible.people.length>0,visible.people.length?'W zakresie: '+visible.people.length+' osób.':'Zakres jest pusty. Przypisz osobę lub wybierz udostępnione osoby; jeśli drzewo jest puste, najpierw je zaimportuj.');
 } catch(error) {add('ACCESS_POLICY',false,error.message);}
 return {buildId:BUILD_ID,username:account.username,ready:checks.every(c=>c.ok),passwordTested:Boolean(body.credential),checks};
}
