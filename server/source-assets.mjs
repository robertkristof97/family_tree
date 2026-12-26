// The public repository contains no family document catalogue or images.
// Optional per-installation metadata is provided as a Cloudflare secret.
export const SOURCE_ASSETS=Object.freeze({});
export const SOURCE_DOCUMENTS=Object.freeze([]);
export function referenceManifest(env={}){
 const raw=env.REFERENCE_MANIFEST;if(!raw)return {documents:[],images:[]};
 if(typeof raw!=='string'||raw.length>48000)throw Error('Invalid reference configuration');
 let value;try{value=JSON.parse(raw);}catch{throw Error('Invalid reference configuration');}
 if(!value||!Array.isArray(value.documents)||!Array.isArray(value.images)||value.documents.length>100||value.images.length>100)throw Error('Invalid reference configuration');
 const names=new Set(),paths=new Set();
 const documents=value.documents.map(d=>{if(!d||typeof d.file!=='string'||!/^[-A-Za-z0-9_]+\.(jpg|jpeg|png|webp)$/.test(d.file)||names.has(d.file)||typeof d.source!=='string'||!/^[A-Z][A-Za-z0-9_-]{0,63}$/.test(d.source))throw Error('Invalid reference configuration');names.add(d.file);const out={file:d.file,source:d.source};for(const key of ['title','caption','tag']){if(typeof d[key]!=='string'||d[key].length>3000)throw Error('Invalid reference configuration');out[key]=d[key];}return out;});
 const images=value.images.map(i=>{if(!i||typeof i.path!=='string'||!/^\/[-A-Za-z0-9_]+\.(jpg|jpeg|png|webp)$/.test(i.path)||paths.has(i.path)||!['image/jpeg','image/png','image/webp'].includes(i.mime)||!Number.isInteger(i.bytes)||i.bytes<=0||i.bytes>700000||!/^[a-f0-9]{64}$/.test(i.sha256))throw Error('Invalid reference configuration');paths.add(i.path);return {path:i.path,mime:i.mime,bytes:i.bytes,sha256:i.sha256};});
 return {documents,images};
}
export const sourceDocuments=env=>referenceManifest(env).documents;
export const sourceAssets=env=>Object.fromEntries(sourceDocuments(env).map(d=>['/'+d.file,d.source]));
