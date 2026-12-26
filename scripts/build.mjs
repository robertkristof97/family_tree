import fs from 'node:fs/promises';import path from 'node:path';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {gzipSync} from 'node:zlib';import {build,transform} from 'esbuild';
const root=path.dirname(path.dirname(new URL(import.meta.url).pathname));process.chdir(root);
const pkg=JSON.parse(await fs.readFile('package.json','utf8'));if(!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(pkg.version))throw Error('Use a semantic package version');
let commit=process.env.SOURCE_COMMIT;try{commit ||=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}commit||='local';if(commit!=='local'&&!/^[a-f0-9]{40}$/.test(commit))throw Error('Invalid source commit');
await fs.rm('build',{recursive:true,force:true});await fs.mkdir('build/pages',{recursive:true});
const versionSource=`// Generated from package.json and the checked-out commit.\nexport const BUILD_ID=${JSON.stringify(pkg.version)};\nexport const RELEASE=${JSON.stringify('github-v'+pkg.version)};\nexport const COMMIT_SHA=${JSON.stringify(commit)};\n`;
await fs.writeFile('app/release.mjs',versionSource);
const styles=JSON.parse(await fs.readFile('ui-styles.json','utf8'));const css=(await Promise.all(styles.sources.map(name=>{if(path.basename(name)!==name||!name.endsWith('.css'))throw Error('Invalid stylesheet');return fs.readFile(path.join('app',name),'utf8');}))).join('\n');
const compiledCss=await transform(css,{loader:'css',minifySyntax:true,minifyWhitespace:true,target:['chrome111','firefox113','safari16.4']});
const assets={};const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.txt':'text/plain'};
for(const name of (await fs.readdir('app')).sort()){const ext=path.extname(name);if(!mime[ext])continue;let body=await fs.readFile('app/'+name,'utf8');if(name==='ui.css')body=compiledCss.code;if(name==='index.html')body=body.replaceAll('__BUILD_VERSION__',pkg.version);assets['/'+name]={mime:mime[ext]+'; charset=utf-8',body};}
assets['/ui.css']={mime:'text/css; charset=utf-8',body:compiledCss.code};
await fs.writeFile('server/dashboard-text-assets.mjs','// Generated: authenticated assets only.\nexport const TEXT_ASSETS='+JSON.stringify(assets)+';\nexport const IMAGE_MANIFEST=[];\n');
await fs.writeFile('server/password-proof-source.mjs','export const PASSWORD_PROOF_SOURCE='+JSON.stringify(await fs.readFile('app/password-proof.mjs','utf8'))+';\n');
await build({entryPoints:['server/pages-entry.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,outfile:'build/pages/_worker.js',logLevel:'warning'});
const worker=await fs.readFile('build/pages/_worker.js');if(gzipSync(worker).length>=3*1024*1024)throw Error('Worker exceeds the 3 MiB compressed target');
await fs.writeFile('build/pages/_routes.json',JSON.stringify({version:1,include:['/*'],exclude:[]})+'\n');
await fs.writeFile('build/pages/index.html','<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kronika rodziny</title><p>Prywatna kronika wymaga zalogowania. Sprawdź konfigurację serwera.</p></html>\n');
const legacy=(await fs.readdir('db/legacy')).filter(n=>n.endsWith('.sql')).sort();await fs.writeFile('build/schema.sql',(await Promise.all(legacy.map(n=>fs.readFile('db/legacy/'+n,'utf8')))).join('\n'));
const migrations=(await fs.readdir('db/migrations')).filter(n=>n.endsWith('.sql')).sort();for(const name of migrations){await fs.mkdir('build/migrations',{recursive:true});await fs.copyFile('db/migrations/'+name,'build/migrations/'+name);}
await fs.writeFile('build/release.json',JSON.stringify({version:pkg.version,sourceCommit:commit,schemaBaseline:6,migrations,workerGzipBytes:gzipSync(worker).length},null,2)+'\n');
const files=['pages/_worker.js','pages/_routes.json','pages/index.html','schema.sql','release.json',...migrations.map(n=>'migrations/'+n)];const sums={};for(const file of files)sums[file]=createHash('sha256').update(await fs.readFile('build/'+file)).digest('hex');await fs.writeFile('build/checksums.json',JSON.stringify(sums,null,2)+'\n');
console.log(`Built v${pkg.version} (${commit}), ${gzipSync(worker).length} gzip bytes. No family data or private images are in the build.`);
