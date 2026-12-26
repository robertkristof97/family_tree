// Run on your own computer. OAuth credentials remain in Wrangler's credential store.
// No API token, password or family data is read from chat.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';import {createInterface} from 'node:readline/promises';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.dirname(here),configFile=path.join(here,'wrangler.jsonc');
const terminal=createInterface({input:process.stdin,output:process.stdout});
function jsonc(text){let out='',quoted=false,escaped=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(quoted){out+=c;if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;continue;}if(c==='"'){quoted=true;out+=c;}else if(c==='/'&&n==='/'){while(i<text.length&&text[i]!=='\n')i++;out+='\n';}else if(c==='/'&&n==='*'){i+=2;while(i<text.length&&!(text[i]==='*'&&text[i+1]==='/'))i++;i++;}else out+=c;}return JSON.parse(out.replace(/,\s*([}\]])/g,'$1'));}
const read=()=>jsonc(fs.readFileSync(configFile,'utf8')),write=config=>fs.writeFileSync(configFile,JSON.stringify(config,null,2)+'\n');
function wrangler(args,capture=false){const result=spawnSync(process.platform==='win32'?'npx.cmd':'npx',['--yes','wrangler@4',...args,'--config',configFile],{cwd:here,stdio:capture?['inherit','pipe','inherit']:'inherit',encoding:'utf8',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});if(result.error||result.status!==0)throw Error('Wrangler nie zakończył polecenia: '+args.slice(0,3).join(' '));return result.stdout||'';}
function parseJson(text){try{return JSON.parse(text);}catch{const start=text.indexOf('['),end=text.lastIndexOf(']');if(start>=0&&end>start)return JSON.parse(text.slice(start,end+1));throw Error('Nie można odczytać listy baz. Uruchom npx wrangler@4 d1 list --json i wpisz rzeczywisty identyfikator w konfiguracji.');}}
try{
 const phase=process.argv[2]||'prepare';let config=read();
 if(phase==='prepare'){
  console.log('Kronika rodziny: Workers Free + D1 + konta rodzinne. Zachowaj plany Free; skrypt nie włącza płatnych usług.');
  config.vars={AUTH_MODE:'password'};
  const account=(await terminal.question('Identyfikator konta Cloudflare (Account ID z panelu): ')).trim();if(!/^[a-f0-9]{32}$/i.test(account))throw Error('Wpisz prawdziwy Account ID z konta.');config.account_id=account;write(config);
  // The browser OAuth flow is owned by Cloudflare. No credential is added to the package.
  wrangler(['login']);
  const databases=parseJson(wrangler(['d1','list','--json'],true));
  let binding=config.d1_databases.find(d=>d.binding==='DB');
  if(!binding){const existing=databases.find(d=>d.name==='kronika-rodziny');if(existing){config.d1_databases=[{binding:'DB',database_name:existing.name,database_id:existing.uuid||existing.id,migrations_dir:'migrations'}];if(!config.d1_databases[0].database_id)throw Error('Brak identyfikatora istniejącej bazy.');write(config);}else wrangler(['d1','create','kronika-rodziny','--jurisdiction','eu','--binding','DB','--update-config']);}
  config=read();binding=config.d1_databases.find(d=>d.binding==='DB');if(!binding?.database_id)throw Error('Tworzenie bazy nie uzupełniło konfiguracji. Sprawdź Account ID i binding DB.');binding.migrations_dir='migrations';write(config);
  wrangler(['d1','migrations','apply','DB','--remote']);
  fs.writeFileSync(path.join(root,'dist/shared-config.js'),"window.KRONIKA_RUNTIME={mode:'cloudflare'};\n");
  wrangler(['deploy']);
  wrangler(['secret','put','AUTH_SECRET']);wrangler(['secret','put','ADMIN_SETUP_KEY']);
  console.log('Otwórz /setup na swoim adresie, utwórz administratora, wczytaj JSON i dodaj konta rodziny. Sekrety: każdy minimum 32 losowe znaki.');
 }else if(phase==='activate'){
  wrangler(['secret','put','AUTH_SECRET']);wrangler(['secret','put','ADMIN_SETUP_KEY']);
  console.log('Sekrety zapisane. Otwórz /setup na swoim adresie.');
 }else throw Error('Użyj: node cloudflare/setup.mjs prepare albo activate.');
}catch(error){console.error(error.message);process.exitCode=1;}finally{terminal.close();}
