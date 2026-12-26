const certificates=new Map();
const decode=value=>{if(!/^[A-Za-z0-9_-]+$/.test(value))throw Error('JWT');const text=atob(value.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(text,c=>c.charCodeAt(0));};
const json=value=>JSON.parse(new TextDecoder().decode(decode(value)));
export async function verifyAccessIdentity(request,env,fetcher=fetch,now=Date.now()){
 const issuer=String(env.ACCESS_ISSUER||'').replace(/\/$/,'');let url;try{url=new URL(issuer);}catch{return null;}
 if(url.protocol!=='https:'||!url.hostname.endsWith('.cloudflareaccess.com')||url.pathname!=='/'||url.search||url.username||!env.ACCESS_AUD)return null;
 const raw=request.headers.get('Cf-Access-Jwt-Assertion');if(!raw||raw.length>12000)return null;
 try{
  const parts=raw.split('.');if(parts.length!==3)return null;const header=json(parts[0]),claims=json(parts[1]),clock=Math.floor(now/1000);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||claims.iss!==issuer||!Number.isFinite(claims.exp)||claims.exp<=clock||claims.nbf>clock+30||!([claims.aud].flat().includes(env.ACCESS_AUD))||typeof claims.email!=='string')return null;
  const email=claims.email.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return null;
  let entry=certificates.get(issuer);
  if(!entry||entry.until<now||!entry.keys.some(k=>k.kid===header.kid)){const response=await fetcher(issuer+'/cdn-cgi/access/certs');if(!response.ok)return null;const data=await response.json();if(!Array.isArray(data.keys))return null;entry={keys:data.keys,until:now+300000};certificates.set(issuer,entry);}
  const jwk=entry.keys.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)return null;
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))return null;
  return {email,name:String(claims.name||email).slice(0,160)};
 }catch{return null;}
}
