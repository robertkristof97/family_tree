import {execFileSync,spawnSync} from 'node:child_process';import {verifyArtifact} from './artifact.mjs';import {deploymentConfig,cloudflareRequest} from './cloudflare.mjs';
const config=deploymentConfig(),expected=process.env.CLOUDFLARE_PRODUCTION_BRANCH||'main';const current=await cloudflareRequest(config);if(current.production_branch!==expected)throw Error('Configured production branch does not match the existing Pages project. No deployment was made.');
const manifest=await verifyArtifact('build',{commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()});
if(process.env.DEPLOY_TARGET==='production'){if(process.env.PRODUCTION_DEPLOY_ENABLED!=='true')throw Error('Production deployment is disabled');if(process.env.RELEASE_TAG!=='v'+manifest.version)throw Error('Only the matching published release can deploy to production');}else if(process.env.DEPLOY_TARGET==='staging'){if(process.env.STAGING_DEPLOY_ENABLED!=='true')throw Error('Staging deployment is disabled');}else throw Error('Explicit DEPLOY_TARGET required');
const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','pages','deploy','build/pages','--project-name',config.project,'--branch',expected,'--commit-hash',manifest.sourceCommit,'--commit-message','Release v'+manifest.version,'--commit-dirty=true','--no-bundle'],{stdio:'inherit',env:process.env});if(result.error)throw result.error;if(result.status!==0)process.exit(result.status||1);const deployed=await cloudflareRequest(config);if(deployed.canonical_deployment?.deployment_trigger?.metadata?.commit_hash!==manifest.sourceCommit||deployed.canonical_deployment?.latest_stage?.status!=='success')throw Error('Upload finished but active deployment commit could not be verified');if(!/^[a-z0-9.-]+\.pages\.dev$/.test(deployed.subdomain||''))throw Error('Unexpected Pages verification hostname');
 // The canonical deployment can change before the public hostname catches up.
 // Retry only the read, never the upload or any database operations.
 for(let attempt=0;attempt<7;attempt++){
   if(attempt)await new Promise(resolve=>setTimeout(resolve,5000));
   try{
     const check=await fetch('https://'+deployed.subdomain+'/api/version',{cache:'no-store',signal:AbortSignal.timeout(10000)});
     if(!check.ok)throw Error('Version endpoint returned HTTP '+check.status);
     const live=await check.json();
     if(live.buildId!==manifest.version||live.commit!==manifest.sourceCommit)throw Error('Live version/commit did not match the release artifact');
     break;
   }catch(error){
     if(attempt===6)throw error;
     console.log('Waiting for the live release to become visible…');
   }
 }
console.log('Deployed v'+manifest.version+' from '+manifest.sourceCommit+'. No database migration or data import was run.');
