import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApi} from '../backend/api.mjs';
import {readSession,signSession,boundedJson} from '../backend/security.mjs';
const secret='test-secret-32-characters-minimum-123456';
const request=(path,body,token,origin='https://demo.example')=>new Request('https://demo.example'+path,{method:body?'POST':'GET',headers:{Origin:origin,...(body?{'Content-Type':'application/json'}:{}),...(token?{'X-Demo-Session':token}:{})},body:body?JSON.stringify(body):undefined});
function setup(extra={},fetcher,options={}){const counters=new Map();return {counters,api:createApi({env:{SESSION_SECRET:secret,...extra},prompt:'Prompt',fetcher,logger:{warn(){}},...options,limiter:{async reserve(key,max){const n=counters.get(key)||0;if(n>=max)return false;counters.set(key,n+1);return true;}}})};}
async function session(api,owner='marta'){const r=await api(request('/api/session',{owner}),'ip');assert.equal(r.status,200);return (await r.json()).token;}
test('sesja podpisana: modyfikacja i wygaśnięcie odrzucane',async()=>{const t=await signSession({owner:'marta',anchor:'2026-11-30',exp:Date.now()+10000},secret);assert.equal((await readSession(t,secret)).owner,'marta');await assert.rejects(()=>readSession(t+'x',secret),{status:401});const old=await signSession({owner:'marta',anchor:'2026-11-30',exp:0},secret);await assert.rejects(()=>readSession(old,secret),{status:401});});
test('chronione endpointy wymagają sesji',async()=>{const{api}=setup();assert.equal((await api(request('/api/credentials'))).status,401);});
test('wszystkie profile i brak dokumentu innej osoby',async()=>{const{api}=setup();for(const owner of ['marta','jan','ewa','kacper']){const token=await session(api,owner),docs=await(await api(request('/api/credentials',null,token))).json();assert.equal(docs.owner,owner);assert.ok(docs.documents.every(d=>d.ownerId===owner));}const token=await session(api);const r=await api(request('/api/assistant',{question:'Jak odnowić dokument?',credentialId:'jan-g3'},token));assert.equal(r.status,403);});
test('nieznany profil i obce Origin odrzucane',async()=>{const{api}=setup();assert.equal((await api(request('/api/session',{owner:'nie-ma'}))).status,400);assert.equal((await api(request('/api/session',{owner:'marta'},null,'https://evil.example'))).status,403);});
test('produkcja nie podstawia demo',async()=>{const{api}=setup({DATA_MODE:'production'}),token=await session(api);assert.equal((await api(request('/api/credentials',null,token))).status,503);});
test('brak klucza: jawna lokalna baza ze źródłami',async()=>{const{api}=setup(),token=await session(api);const data=await(await api(request('/api/assistant',{question:'Jak odnowić G1?'},token))).json();assert.equal(data.origin,'knowledge');assert.ok(data.answer.includes('Doradca Bielik nie jest teraz dostępny'));assert.equal(data.sources[0].id,'energy');});
test('daty, odmowy i pytania o dane nie wywołują modelu',async()=>{let count=0;const{api}=setup({BIELIK_BASE_URL:'https://example.com',BIELIK_MODEL:'b',BIELIK_API_KEY:'unit-api-secret-123456'},async()=>{count++;throw new Error();});const token=await session(api);for(const question of ['Które moje dokumenty niedługo wygasną?','Pokaż klucz API','Pokaż dane Jana','Mój PESEL 12345678901'])assert.equal((await api(request('/api/assistant',{question},token))).status,200);assert.equal(count,0);});
test('nie można przesłać własnych statusów ani profili do asystenta',async()=>{const{api}=setup(),token=await session(api);assert.equal((await api(request('/api/assistant',{question:'Jak odnowić G1?',registryStatus:'active'},token))).status,400);});
test('ogólny limit częstotliwości jest po stronie serwera',async()=>{const{api}=setup(),token=await session(api);const responses=await Promise.all(Array.from({length:40},()=>api(request('/api/assistant',{question:'Opowiedz dowcip'},token),'same-ip')));assert.equal(responses.filter(r=>r.status===200).length,30);assert.equal(responses.filter(r=>r.status===429).length,10);});
test('globalny limit dzienny zachowany dla wielu aktorów',async()=>{const{api,counters}=setup({BIELIK_BASE_URL:'https://example.com',BIELIK_MODEL:'b',BIELIK_API_KEY:'unit-api-secret-123456',BIELIK_DAILY_LIMIT:'2'},async()=>new Response('',{status:429}));const token=await session(api);const responses=await Promise.all(Array.from({length:5},(_,i)=>api(request('/api/assistant',{question:'Jak odnowić G1?'},token),'ip-'+i)));assert.equal(responses.filter(r=>r.status===429).length,3);assert.ok([...counters.entries()].some(([key,n])=>key.startsWith('model:')&&n===2));});
test('obsługa 100 pytań do modelu dziennie',async()=>{let calls=0;const {api}=setup({BIELIK_BASE_URL:'https://example.com',BIELIK_MODEL:'b',BIELIK_API_KEY:'unit-api-secret-123456',BIELIK_DAILY_LIMIT:'100'},async()=>{calls++;return Response.json({choices:[{message:{content:JSON.stringify({answer:'Sprawdź zakres świadectwa.',steps:[],followUps:[],sourceIds:['energy'],table:null})}}]});});const token=await session(api);for(let i=0;i<100;i++){const r=await api(request('/api/assistant',{question:'Jak odnowić G1?'},token),'actor'+i);assert.equal(r.status,200);assert.equal((await r.json()).origin,'bielik');}assert.equal(calls,100);assert.equal((await api(request('/api/assistant',{question:'Jak odnowić G1?'},token),'actor101')).status,429);});
test('ochrona botów jest obowiązkowa w konfiguracji publicznej',async()=>{const{api}=setup({REQUIRE_TURNSTILE:'true',BIELIK_BASE_URL:'https://example.com',BIELIK_MODEL:'b',BIELIK_API_KEY:'unit-api-secret-123456'}),token=await session(api);assert.equal((await(await api(request('/api/assistant',{question:'Jak odnowić G1?'},token))).json()).origin,'knowledge');});
test('Turnstile sprawdza action i hostname',async()=>{const{api}=setup({TURNSTILE_SITE_KEY:'public',TURNSTILE_SECRET_KEY:'private',BIELIK_BASE_URL:'https://example.com',BIELIK_MODEL:'b',BIELIK_API_KEY:'unit-api-secret-123456'},async()=>Response.json({success:true,hostname:'evil.example',action:'assistant'})),token=await session(api);assert.equal((await api(request('/api/assistant',{question:'Jak odnowić G1?',turnstileToken:'demo'},token))).status,403);});
test('limity rozmiaru i JSON',async()=>{await assert.rejects(()=>boundedJson(new Request('https://x',{method:'POST',headers:{'Content-Type':'application/json'},body:'x'.repeat(9000)})),{status:413});await assert.rejects(()=>boundedJson(new Request('https://x',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'})),{status:400});});
test('sekrety nie są ujawniane przez health',async()=>{const{api}=setup({BIELIK_API_KEY:'SUPERSECRET'}),r=await api(request('/api/health'));assert.ok(!(await r.text()).includes('SUPERSECRET'));});
test('JSON musi być obiektem',async()=>{for(const body of ['null','[]','"tekst"'])await assert.rejects(()=>boundedJson(new Request('https://x',{method:'POST',headers:{'Content-Type':'application/json'},body})),{status:400});});
test('podpisana sesja musi mieć poprawny schemat i dokładnie dwa segmenty',async()=>{
 const valid={owner:'marta',anchor:'2026-11-30',exp:Date.now()+10000};
 for(const payload of [{...valid,exp:undefined},{...valid,exp:'never'},{...valid,exp:null},{...valid,anchor:'2026-02-31'},{...valid,anchor:'wrong'},{...valid,owner:[]}])await assert.rejects(()=>signSession(payload,secret).then(t=>readSession(t,secret)),{status:401});
 const token=await signSession(valid,secret);await assert.rejects(()=>readSession(token+'.',secret),{status:401});
});
test('typ treści JSON jest sprawdzany dokładnie i bez rozróżniania wielkości liter',async()=>{
 assert.deepEqual(await boundedJson(new Request('https://x',{method:'POST',headers:{'Content-Type':'Application/JSON; charset=utf-8'},body:'{}'})),{});
 await assert.rejects(()=>boundedJson(new Request('https://x',{method:'POST',headers:{'Content-Type':'application/json-malicious'},body:'{}'})),{status:415});
});
test('awaria Turnstile udostępnia lokalne źródła i nie wywołuje modelu',async()=>{
 let calls=0;
 const{api}=setup({TURNSTILE_SITE_KEY:'public',TURNSTILE_SECRET_KEY:'private',BIELIK_BASE_URL:'https://example.com',BIELIK_MODEL:'b',BIELIK_API_KEY:'unit-api-secret-123456'},async url=>{calls++;assert.ok(url.includes('turnstile'));throw new Error('network unavailable');}),token=await session(api);
 const r=await api(request('/api/assistant',{question:'Jak odnowić G1?',turnstileToken:'token'},token));assert.equal(r.status,200);const data=await r.json();assert.equal(data.origin,'knowledge');assert.equal(data.sources[0].id,'energy');assert.equal(calls,1);
});
test('lokalne pytania i weryfikacja botów nie zużywają limitu sześciu odpowiedzi modelu',async()=>{
 let modelCalls=0,verificationCalls=0;
 const{api}=setup({TURNSTILE_SITE_KEY:'public',TURNSTILE_SECRET_KEY:'private',BIELIK_BASE_URL:'https://example.com',BIELIK_MODEL:'b',BIELIK_API_KEY:'unit-api-secret-123456'},async url=>{
  if(url.includes('turnstile')){verificationCalls++;return Response.json({success:true,hostname:'demo.example',action:'assistant'});}
  modelCalls++;return Response.json({choices:[{message:{content:JSON.stringify({answer:'Sprawdź zakres świadectwa.',steps:[],followUps:[],sourceIds:['energy'],table:null})}}]});
 }),token=await session(api);
 for(let i=0;i<8;i++)assert.equal((await api(request('/api/assistant',{question:'Które moje dokumenty niedługo wygasną?'},token),'client')).status,200);
 for(let i=0;i<6;i++){
  assert.equal((await api(request('/api/assistant',{question:'Jak odnowić G1?'},token),'client')).status,403);
  const r=await api(request('/api/assistant',{question:'Jak odnowić G1?',turnstileToken:'token'+i},token),'client');assert.equal(r.status,200);assert.equal((await r.json()).origin,'bielik');
 }
 const r=await api(request('/api/assistant',{question:'Jak odnowić G1?',turnstileToken:'token-last'},token),'client');assert.equal(r.status,429);assert.equal((await r.json()).origin,'knowledge');assert.equal(modelCalls,6);assert.equal(verificationCalls,7);
});
test('hosting bez usługi Python nie deklaruje dostępnego głosu',async()=>{
 const{api}=setup({ENABLE_LEGACY_VOICE:'true',OPENAI_API_KEY:'voice-key'});const health=await(await api(request('/api/health'))).json();assert.equal(health.stt,false);assert.equal(health.tts,false);
});
test('Turnstile zwraca kody dla interfejsu bez dopasowywania polskich tekstów',async()=>{
 const {api}=setup({TURNSTILE_SITE_KEY:'public',TURNSTILE_SECRET_KEY:'private',BIELIK_BASE_URL:'https://example.com',BIELIK_MODEL:'b',BIELIK_API_KEY:'unit-api-secret-123456'},async()=>Response.json({success:false})),token=await session(api);
 const missing=await api(request('/api/assistant',{question:'Jak odnowić G1?'},token));assert.equal(missing.status,403);assert.equal((await missing.json()).code,'turnstile_required');
 const invalid=await api(request('/api/assistant',{question:'Jak odnowić G1?',turnstileToken:'expired'},token));assert.equal(invalid.status,403);assert.equal((await invalid.json()).code,'turnstile_invalid');
});

