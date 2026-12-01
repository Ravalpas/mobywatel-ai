import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApi} from '../backend/api.mjs';
import {verifyTurnstile,widgetDiagnostic} from '../backend/turnstile.mjs';

const origin='https://demo.example',question='Jak odnowić G1?';
const environment={SESSION_SECRET:'test-session-secret-minimum-32-characters',REQUIRE_TURNSTILE:'true',TURNSTILE_SITE_KEY:'public-widget-key',TURNSTILE_SECRET_KEY:'test-private-turnstile-secret',BIELIK_API_KEY:'test-private-provider-secret',BIELIK_BASE_URL:'https://model.example',BIELIK_MODEL:'bielik',BIELIK_DAILY_LIMIT:'200'};
const req=(path,body,token)=>new Request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{'X-Demo-Session':token}:{})},body:JSON.stringify(body)});
async function setup(extra={},verification){
 const logs=[],calls=[],counters=new Map(),used=new Set();
 const api=createApi({env:{...environment,...extra},prompt:'Test',logger:{warn:entry=>logs.push(entry)},limiter:{async reserve(key,max){const n=counters.get(key)||0;if(n>=max)return false;counters.set(key,n+1);return true;}},fetcher:async(url,options)=>{
  if(url.includes('turnstile')){
   const token=options.body.get('response');calls.push({kind:'verification',url,options});
   if(verification)return verification(url,options);
   if(used.has(token))return Response.json({success:false,'error-codes':['timeout-or-duplicate']});
   used.add(token);return Response.json({success:true,hostname:'demo.example',action:'assistant'});
  }
  calls.push({kind:'model'});return Response.json({choices:[{message:{content:JSON.stringify({answer:'Sprawdź zakres świadectwa.',steps:[],followUps:[],sourceIds:['energy'],table:null})}}]});
 }});
 const response=await api(req('/api/session',{owner:'marta'}),'192.0.2.1');
 const token=(await response.json()).token;
 return {api,logs,calls,counters,send:(path,body,ip='192.0.2.1')=>api(req(path,body,token),ip)};
}

test('preflight wybiera weryfikację, bez 403, Siteverify, modelu i limitu dziennego',async()=>{
 const {send,calls,counters}=await setup({TURNSTILE_SITE_KEY:'  public-widget-key  '});
 const response=await send('/api/assistant/prepare',{question});assert.equal(response.status,200);
 const data=await response.json();assert.equal(data.verificationRequired,true);assert.equal(data.turnstileSiteKey,'public-widget-key');
 assert.deepEqual(calls,[]);assert.ok(![...counters.keys()].some(key=>key.startsWith('model:')));
});
test('preflight obsługuje daty lokalnie i izoluje dokumenty posiadacza sesji',async()=>{
 const {send,calls}=await setup();
 const data=await(await send('/api/assistant/prepare',{question:'Które moje dokumenty niedługo wygasną?'})).json();assert.equal(data.origin,'local');
 assert.equal((await send('/api/assistant/prepare',{question,credentialId:'jan-g3'})).status,403);
 assert.equal((await send('/api/assistant/prepare',{question,profile:{}})).status,400);assert.equal(calls.length,0);
});
test('brak i za długi token blokują model z bezpiecznym identyfikatorem diagnostycznym',async()=>{
 const {send,logs,calls}=await setup();
 for(const [turnstileToken,reason] of [[undefined,'token_missing'],['','token_missing'],[{},'token_missing'],['x'.repeat(2049),'token_invalid']]){
  const response=await send('/api/assistant',{question,turnstileToken});assert.equal(response.status,403);
  const data=await response.json();assert.match(data.requestId,/^[a-f0-9-]{36}$/);assert.equal(logs.at(-1).requestId,data.requestId);assert.equal(logs.at(-1).reason,reason);
 }
 assert.equal(calls.length,0);
});
test('kontrakt z Siteverify: secret, response, remoteip, POST oraz action i hostname',async()=>{
 const {send,calls,counters}=await setup();const response=await send('/api/assistant',{question,turnstileToken:'fresh-token'});
 assert.equal(response.status,200);assert.equal((await response.json()).origin,'bielik');
 const call=calls[0];assert.equal(call.url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(call.options.method,'POST');
 assert.deepEqual(Object.fromEntries(call.options.body),{secret:environment.TURNSTILE_SECRET_KEY,response:'fresh-token',remoteip:'192.0.2.1'});
 assert.ok(call.options.signal instanceof AbortSignal);assert.equal(calls.filter(c=>c.kind==='model').length,1);
 assert.equal([...counters.entries()].find(([key])=>/^model:\d{4}-/.test(key))[1],1);
});
test('jednorazowy token nie wywołuje modelu ponownie; nowy token działa',async()=>{
 const {send,calls,logs}=await setup();
 assert.equal((await send('/api/assistant',{question,turnstileToken:'once'})).status,200);
 assert.equal((await send('/api/assistant',{question,turnstileToken:'once'})).status,403);
 assert.deepEqual(logs.at(-1).errorCodes,['timeout-or-duplicate']);
 assert.equal((await send('/api/assistant',{question,turnstileToken:'new'})).status,200);assert.equal(calls.filter(c=>c.kind==='model').length,2);
});
for(const [check,reason] of [[{success:true,hostname:'other.example',action:'assistant'},'hostname_mismatch'],[{success:true,hostname:'demo.example',action:'other'},'action_mismatch'],[{success:'true',hostname:'demo.example',action:'assistant'},'siteverify_invalid_response']])test('odrzucenie Siteverify: '+reason,async()=>{
 const {send,logs,calls}=await setup({},()=>Response.json(check));await send('/api/assistant',{question,turnstileToken:'token'});
 assert.equal(logs.at(-1).reason,reason);assert.ok(!calls.some(c=>c.kind==='model'));
});
for(const [handler,reason] of [[()=>new Response('private provider body',{status:503}),'siteverify_http_error'],[()=>new Response('not json'),'siteverify_invalid_response'],[()=>Response.json([]),'siteverify_invalid_response'],[()=>{throw new Error('private network error');},'siteverify_network_error']])test('awaria usługi nie otwiera dostępu do modelu: '+reason,async()=>{
 const {send,logs,calls}=await setup({},handler);const data=await(await send('/api/assistant',{question,turnstileToken:'token'})).json();
 assert.equal(data.origin,'knowledge');assert.equal(logs.at(-1).reason,reason);assert.ok(!calls.some(c=>c.kind==='model'));assert.ok(!JSON.stringify(logs).includes('private'));
});
test('Siteverify ma limit oczekiwania i nie zwraca treści wyjątku',async()=>{
 const result=await verifyTurnstile({token:'token',secret:'private',hostname:'demo.example',timeoutMs:5,fetcher:async(_url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('private')),{once:true}))});
 assert.deepEqual(result,{ok:false,reason:'siteverify_timeout',unavailable:true});
});
test('brak publicznego klucza lub sekretu zamyka dostęp do modelu',async()=>{
 for(const [extra,reason] of [[{TURNSTILE_SITE_KEY:' '},'site_key_missing'],[{TURNSTILE_SECRET_KEY:''},'secret_missing']]){
  const {send,logs,calls}=await setup(extra);const data=await(await send('/api/assistant/prepare',{question})).json();
  assert.equal(data.origin,'knowledge');assert.equal(logs.at(-1).reason,reason);assert.equal(calls.length,0);
 }
});
test('logi odrzucenia zawierają tylko bezpieczne kody, bez pytań, tokenów i sekretów',async()=>{
 const {send,logs}=await setup({},()=>Response.json({success:false,'error-codes':['invalid-input-secret','private-personal-data','timeout-or-duplicate']}));
 await send('/api/assistant',{question,turnstileToken:'private-user-token'});
 assert.deepEqual(logs[0].errorCodes,['invalid-input-secret','timeout-or-duplicate']);
 await send('/api/assistant/verification',{code:'400020'});assert.equal(logs.at(-1).reason,'widget_invalid_sitekey');
 await send('/api/assistant/verification',{code:'private-personal-data'});assert.equal(logs.at(-1).widgetCode,'unknown');
 for(const value of [question,'private-user-token','private-personal-data',environment.SESSION_SECRET,environment.TURNSTILE_SECRET_KEY,environment.BIELIK_API_KEY])assert.ok(!JSON.stringify(logs).includes(value));
 assert.deepEqual(widgetDiagnostic('600010'),{reason:'widget_challenge_failed',widgetCode:'600xxx'});
});
test('diagnostyka widgetu wymaga sesji, Origin, ma limit i odrzuca dodatkowe dane',async()=>{
 const {api,send,logs}=await setup();
 assert.equal((await api(req('/api/assistant/verification',{code:'400020'}))).status,401);
 const cross=req('/api/assistant/verification',{code:'400020'});cross.headers.set('Origin','https://other.example');assert.equal((await api(cross)).status,403);assert.equal(logs.at(-1).reason,'origin_mismatch');
 assert.equal((await send('/api/assistant/verification',{code:'400020',question})).status,400);
 for(let i=0;i<9;i++)assert.equal((await send('/api/assistant/verification',{code:'400020'})).status,200);
 assert.equal((await send('/api/assistant/verification',{code:'400020'})).status,429);
});
for(const limit of ['200','9999'])test('200 pytań dziennie: preflight nie zużywa puli, 201. pytanie blokowane (konfiguracja '+limit+')',async()=>{
 const {send,calls}=await setup({BIELIK_DAILY_LIMIT:limit});
 for(let i=0;i<200;i++){
  const ip='192.0.2.'+(i+1);assert.equal((await send('/api/assistant/prepare',{question},ip)).status,200);
  assert.equal((await send('/api/assistant',{question,turnstileToken:'token-'+i},ip)).status,200);
 }
 assert.equal((await send('/api/assistant',{question,turnstileToken:'token-201'},'192.0.2.250')).status,429);
 assert.equal(calls.filter(c=>c.kind==='model').length,200);
 const data=await(await send('/api/assistant/prepare',{question:'Które moje dokumenty niedługo wygasną?'},'192.0.2.251')).json();assert.equal(data.origin,'local');
});
