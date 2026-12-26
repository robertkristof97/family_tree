import {pbkdf2Sync,randomBytes} from 'node:crypto';
export function testCredential(password,salt=randomBytes(16).toString('base64')){
 return {version:1,iterations:600000,salt,proof:pbkdf2Sync(password,Buffer.from(salt,'base64'),600000,32,'sha256').toString('hex')};
}
// Simulates the browser half separately from the capped server Web Crypto.
export async function credentialBody(path,body,send){
 if(!body)return body;body={...body};
 if(body.currentPassword!==undefined){const challenge=await send('/api/auth/challenge',{username:body.username||'guest'});if(!challenge.ok)return challenge;body.currentCredential=testCredential(body.currentPassword,(await challenge.json()).salt);delete body.currentPassword;}
 if(body.password!==undefined){
  if(body.password){
   let salt;if(path==='/api/auth/login'){const challenge=await send('/api/auth/challenge',{username:body.username});if(!challenge.ok)return challenge;salt=(await challenge.json()).salt;}
   if(path!=='/api/auth/login'&&(body.password.length<15||body.password.length>128))return Response.json({error:'Hasło musi mieć od 15 do 128 znaków.'},{status:400});
   body.credential=testCredential(body.password,salt);
  }
  delete body.password;
 }
 return body;
}
