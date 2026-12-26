import {fetchWithTimeout} from './network.mjs';
// Browser-only expensive derivation. The server stores a keyed verifier of this
// proof, never the proof itself; a copied D1 verifier cannot be used to log in.
export const PASSWORD_ITERATIONS=600000;
const proofHex=value=>Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,'0')).join('');
function proofSaltBytes(salt){
 if(typeof salt!=='string'||!/^[A-Za-z0-9+/]{22}==$/.test(salt))throw Error('Nieprawidłowe parametry logowania. Odśwież stronę.');
 const bytes=Uint8Array.from(atob(salt),c=>c.charCodeAt(0));if(bytes.length!==16)throw Error('Nieprawidłowe parametry logowania.');return bytes;
}
export async function deriveCredential(password,salt){
 if(typeof password!=='string'||!password.length||password.length>128)throw Error('Wpisz hasło (maksymalnie 128 znaków).');
 if(!globalThis.crypto?.subtle)throw Error('Przeglądarka wymaga bezpiecznego adresu HTTPS do logowania.');
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:proofSaltBytes(salt),iterations:PASSWORD_ITERATIONS,hash:'SHA-256'},key,256);
 return {version:1,iterations:PASSWORD_ITERATIONS,salt,proof:proofHex(bits)};
}
export async function newCredential(password){
 if(typeof password!=='string'||password.length<15||password.length>128)throw Error('Hasło musi mieć od 15 do 128 znaków.');
 const salt=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));return deriveCredential(password,salt);
}
export async function loginCredential(username,password,fetcher=globalThis.fetch.bind(globalThis)){
 const response=await fetchWithTimeout(fetcher,'/api/auth/challenge',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({username})});
 const value=await response.json();
 if(!response.ok){const error=Error(value.error||'Nie udało się przygotować logowania.');error.status=response.status;throw error;}
 if(value.version!==1||value.iterations!==PASSWORD_ITERATIONS)throw Error('Nieobsługiwana wersja logowania. Odśwież stronę.');
 return deriveCredential(password,value.salt);
}
