import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BielikService,modelEndpoint,validateModelResponse,validateTextModelResponse,BielikError,TARGET_BIELIK_MODEL} from '../backend/bielik-client.mjs';
import {localDecision,knowledgeRepository} from '../backend/assistant.mjs';
import {CredentialService} from '../backend/domain.mjs';
import {createApi} from '../backend/api.mjs';
const prompt=await readFile(new URL('../backend/bielik-prompt.txt',import.meta.url),'utf8');
const docs=new CredentialService().list('marta','2026-12-01','2026-12-01'),decision=localDecision('Jak odnowić świadectwo G1?',docs);
const env={BIELIK_BASE_URL:'https://api.ark-labs.cloud/api/v1',BIELIK_MODEL:TARGET_BIELIK_MODEL,BIELIK_API_KEY:'test-private-ark-key',SESSION_SECRET:'test-private-session-secret',TURNSTILE_SECRET_KEY:'test-private-turnstile-key'};
const validText='Sprawdź zakres świadectwa. Zgłoś się do komisji kwalifikacyjnej wskazanej w materiałach.';
const reply=(content=validText,extra={})=>Response.json({model:TARGET_BIELIK_MODEL,choices:[{message:{content},finish_reason:'stop',...extra}]});
function setup(fetcher=async()=>reply(),extra={}){
 const logs=[],calls=[];const service=new BielikService({...env,...extra},prompt,async(url,options)=>{calls.push({url,options});return fetcher(url,options);},{info:e=>logs.push(e),warn:e=>logs.push(e)});return {service,logs,calls};
}
test('ARK dostaje format potwierdzony w PowerShell, bez dodatkowych parametrów',async()=>{
 const {service,calls}=setup();const result=await service.answer(decision);assert.equal(result.origin,'bielik');assert.equal(result.answer,validText);
 const {url,options}=calls[0],body=JSON.parse(options.body);assert.equal(url,'https://api.ark-labs.cloud/api/v1/chat/completions');assert.equal(options.method,'POST');assert.equal(options.headers.Authorization,'Bearer '+env.BIELIK_API_KEY);
 assert.equal(options.redirect,'manual');
 assert.deepEqual(Object.keys(body),['model','messages','max_tokens']);assert.equal(body.model,TARGET_BIELIK_MODEL);assert.deepEqual(body.messages.map(m=>m.role),['system','user']);assert.ok(body.messages.every(m=>typeof m.content==='string'));assert.equal(body.max_tokens,600);
 assert.doesNotMatch(body.messages[0].content,/Odpowiedz WYŁĄCZNIE obiektem JSON/);assert.match(body.messages[0].content,/zwykłym tekstem/);
 for(const forbidden of ['Marta','Kowalska','marta-g1','DEMO-G1',env.BIELIK_API_KEY,'2026-12-01'])assert.ok(!options.body.includes(forbidden));
});
test('fetch dostawcy zachowuje globalnego odbiorcę, jak wymaga Cloudflare Workerd',async()=>{
 function workerdFetch(){assert.equal(this,globalThis,'global fetch musi zachować odbiorcę globalnego, zamiast BielikService');return reply();}
 const service=new BielikService(env,prompt,workerdFetch);
 const result=await service.answer(decision);assert.equal(result.origin,'bielik');assert.equal(result.modelVerified,true);
});
test('przekierowanie dostawcy nie jest śledzone i nie przenosi klucza pod inny adres',async()=>{
 const {service,calls}=setup(async()=>new Response(null,{status:302,headers:{Location:'https://other.example'}}));
 await assert.rejects(()=>service.answer(decision),{code:'provider_redirect'});assert.equal(calls.length,1);
});
for(const suffix of ['','/','/api','/v1','/api/v1','/api/v1/','/api/v1/chat/completions','/api/v1/chat/completions/'])test('normalizacja endpointu ARK: '+(suffix||'root'),()=>{
 assert.equal(modelEndpoint('https://api.ark-labs.cloud'+suffix),'https://api.ark-labs.cloud/api/v1/chat/completions');
});
test('konfiguracja nie generuje /v1/v1 ani podwójnego /chat/completions',()=>{
 assert.throws(()=>modelEndpoint('https://api.ark-labs.cloud/api/v1/v1'),{code:'configuration_url'});
 assert.equal(modelEndpoint('https://other.example/v1/chat/completions'),'https://other.example/v1/chat/completions');
});
test('publiczny stan konfiguracji nie ujawnia wartości sekretów',()=>{
 const {service}=setup(undefined,{BIELIK_API_KEY:'  '+env.BIELIK_API_KEY+'  ',BIELIK_MODEL:' '+TARGET_BIELIK_MODEL+' '});
 const configuration=service.configuration();assert.equal(configuration.targetModel,true);assert.equal(configuration.responseMode,'text');assert.equal(configuration.endpointReady,true);assert.equal(service.configured(),true);
 for(const value of [env.BIELIK_API_KEY,env.SESSION_SECRET,env.TURNSTILE_SECRET_KEY])assert.ok(!JSON.stringify(configuration).includes(value));
});
test('starszy kontrakt JSON akceptuje brak opcjonalnych pól i pojedynczy blok Markdown',()=>{
 const sources=decision.sources;
 for(const raw of [JSON.stringify({answer:validText,sourceIds:['energy']}),'```json\n'+JSON.stringify({answer:validText,sourceIds:['energy']})+'\n```','```json '+JSON.stringify({answer:validText,sourceIds:['energy']})+'```']){
  const parsed=validateModelResponse(raw,sources);assert.equal(parsed.origin,'bielik');assert.deepEqual(parsed.steps,[]);assert.deepEqual(parsed.followUps,[]);
 }
});
test('tryb tekstowy akceptuje poprawny tekst i obiekt answer, ale odrzuca uszkodzony JSON',()=>{
 assert.equal(validateTextModelResponse(validText,decision.sources).answer,validText);
 assert.equal(validateTextModelResponse(JSON.stringify({answer:validText}),decision.sources).answer,validText);
 assert.throws(()=>validateTextModelResponse('{"answer":"urwane',decision.sources),{code:'response_invalid_json'});
 assert.throws(()=>validateModelResponse(JSON.stringify({answer:validText,sourceIds:['invented']}),decision.sources),{code:'response_invalid_sources'});
});
test('doradca może wyjaśniać, ale nie obiecywać wykonania czynności',()=>{
 assert.doesNotThrow(()=>validateTextModelResponse('Pomogę Ci zrozumieć wymagania opisane w źródłach.',decision.sources));
 assert.throws(()=>validateTextModelResponse('Złożę wniosek za Ciebie.',decision.sources),{code:'response_action_promise'});
 assert.throws(()=>validateTextModelResponse('Pomogę Ci zdobyć prawo jazdy.',decision.sources),{code:'response_action_promise'});
});
test('tekst nie dopuszcza HTML, prywatnych identyfikatorów ani podszytych adresów',()=>{
 const sources=[{url:'https://udt.gov.pl',id:'udt'}];
 assert.doesNotThrow(()=>validateTextModelResponse('Zobacz https://udt.gov.pl.',sources));
 for(const value of ['<script>x</script>','PESEL 12345678901','https://udt.gov.pl.evil.example','https://not-a-source.example'])assert.throws(()=>validateTextModelResponse(value,sources),{code:'response_unsafe_text'});
});
for(const [response,expected] of [[()=>new Response('{}',{status:401}),'provider_http'],[()=>new Response('{}',{status:404}),'provider_http'],[()=>new Response('{}',{status:429}),'provider_rate_limit'],[()=>reply('',{message:{content:null,reasoning:'private reasoning'}}),'provider_reasoning_only'],[()=>reply('',{message:{content:null}}),'provider_missing_content'],[()=>reply(validText,{finish_reason:'length'}),'provider_truncated'],[()=>reply('Złożę wniosek za Ciebie.'),'response_action_promise'],[()=>reply(env.BIELIK_API_KEY),'response_secret'],[()=>new Response('not json'),'provider_invalid_json']])test('konkretny etap i kod odrzucenia: '+expected,async()=>{
 const {service,logs}=setup(response);await assert.rejects(()=>service.answer(decision,{requestId:'test-correlation'}),error=>error instanceof BielikError&&error.code===expected);
 assert.equal(logs.at(-1).reason,expected);assert.equal(logs.at(-1).requestId,'test-correlation');assert.ok(logs.every(entry=>Number.isFinite(entry.durationMs)));
 for(const value of [env.BIELIK_API_KEY,env.SESSION_SECRET,env.TURNSTILE_SECRET_KEY,'private reasoning',validText])assert.ok(!JSON.stringify(logs).includes(value));
});
test('pełny blok think jest pomijany; samo rozumowanie nie jest odpowiedzią użytkową',async()=>{
 const {service,logs}=setup(async()=>reply('<think>Private reasoning, never shown.</think>\n'+validText));
 assert.equal((await service.answer(decision)).answer,validText);assert.ok(logs.some(e=>e.reasoningPresent===true));assert.ok(!JSON.stringify(logs).includes('Private reasoning'));
 const second=setup(async()=>reply('<think>unfinished'));await assert.rejects(()=>second.service.answer(decision),{code:'provider_reasoning_only'});
});
test('HTTP dostawcy loguje tylko dozwolony kod i parametr, bez jego komunikatu',async()=>{
 const {service,logs}=setup(async()=>Response.json({error:{code:'invalid_request_error',param:'max_tokens',message:'private body '+env.BIELIK_API_KEY}},{status:400}));
 await assert.rejects(()=>service.answer(decision),{code:'provider_http'});assert.ok(logs.some(e=>e.httpStatus===400&&e.providerCode==='invalid_request_error'&&e.parameter==='max_tokens'));assert.ok(!JSON.stringify(logs).includes('private body'));
});
test('potwierdzenie modelu akceptuje jego nazwę z namespace dostawcy, ale odrzuca inny model',async()=>{
 const match=setup(async()=>Response.json({model:'speakleash/Bielik-11B-v3.1-Instruct',choices:[{message:{content:validText},finish_reason:'stop'}]}));
 const result=await match.service.answer(decision);assert.equal(result.modelVerified,true);assert.equal(result.providerModel,TARGET_BIELIK_MODEL);
 const mismatch=setup(async()=>Response.json({model:'arklabsai/Bielik-11B-v3.0-Instruct',choices:[{message:{content:validText},finish_reason:'stop'}]}));await assert.rejects(()=>mismatch.service.answer(decision),{code:'provider_model_mismatch'});
});
test('zwykłe pytania o procedury trafiają do modelu, a daty i prywatne dane pozostają lokalne',()=>{
 for(const question of ['Jak odnowić świadectwo G1?','Jak uzyskać prawo jazdy kategorii B?','Jak zarejestrować pojazd?','Jak wymienić dowód osobisty?','Jak odnowić kompetencje pilota drona?']){
  const choice=localDecision(question,docs);assert.ok(choice.sources?.length,question);assert.ok(choice.canonical,question);assert.equal(choice.response,undefined,question);
 }
 assert.equal(localDecision('Które moje dokumenty niedługo wygasną?',docs).response.origin,'local');
 assert.equal(localDecision('Mój PESEL to 12345678901',docs).response.origin,'local');
});
test('odbiór legitymacji studenckiej trafia do Bielika i zachowuje intencję odbioru',()=>{
 const question='gdzie odebrać legitymację studencką?',choice=localDecision(question,docs);
 assert.equal(choice.response,undefined);assert.ok(choice.sources.some(s=>s.id==='student'));assert.ok(choice.sources.some(s=>s.id==='student-mobile'));
 assert.match(choice.canonical,/odebrać gotowy dokument/);assert.match(choice.canonical,/Nie zakładaj PG/);assert.ok(!choice.canonical.includes(question));
 const pg=localDecision('Gdzie odebrać legitymację studencką na Politechnice Gdańskiej?',docs);assert.match(pg.canonical,/Uczelnia wskazana w pytaniu: Politechnika Gdańska/);
 assert.ok(localDecision('Gdzie odebrać ELS?',docs).sources.some(s=>s.id==='student'));
 assert.ok(!knowledgeRepository.search('Prawa obywatelskie').some(s=>s.id==='student'));
});
test('API potwierdza origin bielik i zachowuje requestId łączący odpowiedź z logami',async()=>{
 const logs=[],origin='https://demo.example';
 const api=createApi({env:{...env,SESSION_SECRET:'test-session-secret-longer-than-32-characters'},prompt,fetcher:async()=>reply(),logger:{info:e=>logs.push(e),warn:e=>logs.push(e)},limiter:{async reserve(){return true;}}});
 const request=(path,body,token)=>new Request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{'X-Demo-Session':token}:{})},body:JSON.stringify(body)});
 const {token}=await(await api(request('/api/session',{owner:'marta'}))).json();const response=await api(request('/api/assistant',{question:'Jak odnowić G1?'},token));
 const data=await response.json();assert.equal(data.origin,'bielik');assert.equal(data.modelStatus,'accepted');assert.ok(logs.some(e=>e.requestId===data.requestId&&e.stage==='complete'&&e.result==='accepted'));
});
