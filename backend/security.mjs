const encoder=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
async function key(secret){return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
export async function signSession(payload,secret) {
  const body=b64(encoder.encode(JSON.stringify(payload)));
  return `${body}.${b64(new Uint8Array(await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(body))))}`;
}
export async function readSession(token,secret) {
  try{
    if(typeof token!=='string'||token.length>1500)throw 0;
    const parts=token.split('.');if(parts.length!==2)throw 0;
    const [body,sig]=parts;
    if(!/^[A-Za-z0-9_-]+$/.test(body)||!/^[A-Za-z0-9_-]{43}$/.test(sig)||!await crypto.subtle.verify('HMAC',await key(secret),unb64(sig),encoder.encode(body)))throw 0;
    const p=JSON.parse(new TextDecoder().decode(unb64(body)));
    const now=Date.now();
    if(!p||typeof p!=='object'||!Number.isSafeInteger(p.exp)||p.exp<=now||p.exp>now+86400001||typeof p.owner!=='string'||!/^[a-z]{1,32}$/.test(p.owner)||typeof p.anchor!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.anchor)||new Date(p.anchor+'T12:00:00Z').toISOString().slice(0,10)!==p.anchor)throw 0;
    return p;
  }catch{throw Object.assign(new Error('Sesja wygasła. Odśwież aplikację.'),{status:401});}
}
export async function actorHash(ip,secret,day){return b64(new Uint8Array(await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(day+':'+ip))));}
export const securityHeaders = {
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
  'Permissions-Policy':'camera=(self), microphone=(self), geolocation=()',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
};
export function json(data,status=200,extra={}){return new Response(JSON.stringify(data),{status,headers:{...securityHeaders,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...extra}});}
export async function boundedJson(request,max=8192){
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw Object.assign(new Error('Wymagany format JSON.'),{status:415});
  if(Number(request.headers.get('content-length'))>max)throw Object.assign(new Error('Żądanie jest za duże.'),{status:413});
  const reader=request.body?.getReader();let bytes=0,parts=[];
  if(reader)while(true){const{done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>max){await reader.cancel();throw Object.assign(new Error('Żądanie jest za duże.'),{status:413});}parts.push(value);}
  const all=new Uint8Array(bytes);let off=0;for(const p of parts){all.set(p,off);off+=p.length;}
  try{const parsed=JSON.parse(new TextDecoder().decode(all));if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw 0;return parsed;}catch{throw Object.assign(new Error('Nieprawidłowy obiekt JSON.'),{status:400});}
}
