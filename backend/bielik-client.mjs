export const BIELIK_RELEASE='2026-12-01-ark-text-4';
export const TARGET_BIELIK_MODEL='arklabsai/Bielik-11B-v3.1-Instruct';
const failureCodes=new Set(['configuration_url','configuration_missing','context_too_large','provider_http','provider_rate_limit','provider_timeout','provider_network','provider_response_too_large','provider_invalid_json','provider_missing_content','provider_reasoning_only','provider_truncated','provider_refused','provider_tool_call','provider_model_mismatch','response_secret','response_invalid_json','response_missing_answer','response_invalid_steps','response_invalid_followups','response_invalid_sources','response_invalid_table','response_action_promise','response_unsafe_text','response_empty','internal_error']);
export class BielikError extends Error{
 constructor(code,stage,status){super('Nie udało się uzyskać poprawnej odpowiedzi Bielika.');this.code=code;this.stage=stage;if(status)this.status=status;}
}
export const bielikFailureCode=error=>failureCodes.has(error?.code)?error.code:'internal_error';
for(const code of ['provider_fetch_receiver','provider_redirect_mode','provider_header_invalid','provider_redirect'])failureCodes.add(code);
function transportFailure(error){
 const message=typeof error?.message==='string'?error.message:'';
 if(/illegal invocation|incorrect.*this|incompatible receiver/i.test(message))return 'provider_fetch_receiver';
 if(/redirect/i.test(message))return 'provider_redirect_mode';
 if(/header|bytestring|iso-8859/i.test(message))return 'provider_header_invalid';
 return 'provider_network';
}
const fail=(code,stage='validation',status)=>{throw new BielikError(code,stage,status);};
const clean=value=>typeof value==='string'?value.trim():'';
const actionPromise=/(?:^|[^\p{L}])(?:złożę|wyślę|zapiszę|załatwię|przedłużę|odnowię|zarejestruję|nadam\s+uprawnienia|pomogę\s+(?:ci\s+)?(?:w\s+uzyskaniu|uzyskać|zdobyć))(?!\p{L})/iu;
function safeText(value,sources=[],max=6000){
 if(typeof value!=='string'||!value.trim()||value.length>max)fail('response_empty');
 if(actionPromise.test(value))fail('response_action_promise');
 const allowedUrls=sources.map(s=>s.url).filter(Boolean);
 const urlPattern=/https?:\/\/[^\s<>"')]+/g;
 const urls=value.match(urlPattern)||[];
 if(urls.some(url=>!allowedUrls.includes(url.replace(/[.,;:!?]+$/,''))))fail('response_unsafe_text');
 const withoutKnownUrls=value.replace(urlPattern,'');
 if(/[<>]|https?:|www\.|javascript:|\b\d{11}\b|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/.test(withoutKnownUrls))fail('response_unsafe_text');
 return value.trim();
}
function unwrap(raw){return typeof raw==='string'?raw.trim().replace(/^\uFEFF/,'').replace(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i,'$1').trim():raw;}
function finalContent(raw){
 let text=raw.trim();
 if(text.startsWith('<think>')){
  const end=text.indexOf('</think>');if(end<0)fail('provider_reasoning_only');
  text=text.slice(end+'</think>'.length).trim();if(!text)fail('provider_reasoning_only');
 }
 return text;
}
function parsedObject(raw){try{const result=JSON.parse(unwrap(raw));if(!result||Array.isArray(result)||typeof result!=='object')fail('response_invalid_json');return result;}catch{fail('response_invalid_json');}}
function list(value,limit,code){if(!Array.isArray(value)||value.length>limit)fail(code);return value.map(item=>safeText(item,[],3000));}
const warning='Odpowiedź modelu na podstawie lokalnej bazy. Sprawdź aktualność źródeł przed podjęciem czynności.';
export function validateModelResponse(raw,sources){
 const object=parsedObject(raw);
 if(typeof object.answer!=='string')fail('response_missing_answer');
 const answer=safeText(object.answer,[],3000),steps=list(object.steps??[],6,'response_invalid_steps'),followUps=list(object.followUps??[],3,'response_invalid_followups');
 if(!Array.isArray(object.sourceIds)||!object.sourceIds.length||object.sourceIds.length>sources.length||new Set(object.sourceIds).size!==object.sourceIds.length||object.sourceIds.some(id=>!sources.some(s=>s.id===id)))fail('response_invalid_sources');
 let table=null;
 if(object.table!=null){
  if(typeof object.table!=='object'||!Array.isArray(object.table.headers)||!object.table.headers.length||object.table.headers.length>5||!Array.isArray(object.table.rows)||object.table.rows.length>15)fail('response_invalid_table');
  const headers=list(object.table.headers,5,'response_invalid_table');
  const rows=object.table.rows.map(row=>{if(!Array.isArray(row)||row.length!==headers.length)fail('response_invalid_table');return list(row,5,'response_invalid_table');});table={headers,rows};
 }
 return {answer,steps,followUps,table,sources:sources.filter(s=>object.sourceIds.includes(s.id)),origin:'bielik',warning};
}
export function validateTextModelResponse(raw,sources){
 if(typeof raw!=='string')fail('response_missing_answer');
 const text=unwrap(raw);
 // Never present a broken JSON envelope as a purported natural-language answer.
 if(/^[{[]/.test(text)){
  const object=parsedObject(text);
  return validateModelResponse(JSON.stringify({...object,sourceIds:object.sourceIds??sources.map(s=>s.id)}),sources);
 }
 return {answer:safeText(text,sources),steps:[],followUps:[],table:null,sources,origin:'bielik',warning};
}
export function modelEndpoint(base,allowLocal=false){
 let url;try{url=new URL(clean(base));}catch{fail('configuration_url','configuration');}
 const host=url.hostname.toLowerCase(),local=allowLocal&&['127.0.0.1','localhost','[::1]'].includes(host);
 if(url.username||url.password||url.search||url.hash||(!local&&(url.protocol!=='https:'||host==='localhost'||host.endsWith('.local')||host.includes(':')||/^\d+\./.test(host)))||!['http:','https:'].includes(url.protocol))fail('configuration_url','configuration');
 const path=url.pathname.replace(/\/+$/,'');
 if(host==='api.ark-labs.cloud'){
  if(!['','/api','/v1','/api/v1','/api/v1/chat/completions'].includes(path))fail('configuration_url','configuration');
  url.pathname='/api/v1/chat/completions';return url.href;
 }
 url.pathname=path.endsWith('/chat/completions')?path:path+'/chat/completions';return url.href;
}
const providerErrorCodes=new Set(['invalid_api_key','authentication_error','model_not_found','insufficient_credits','insufficient_quota','context_length_exceeded','unsupported_parameter','invalid_request_error','rate_limit_exceeded']);
const finishReasons=new Set(['stop','length','tool_calls','function_call','content_filter']);
const errorParameters=new Set(['model','messages','max_tokens','temperature','response_format','reasoning_effort']);
async function boundedResponse(response){
 if(!response.body)fail('provider_invalid_json','decode');
 const reader=response.body.getReader(),chunks=[];let total=0;
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();fail('provider_response_too_large','decode');}chunks.push(value);}
 const all=new Uint8Array(total);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}
 return new TextDecoder().decode(all);
}
function modelPrompt(prompt,mode){
 if(mode==='json')return prompt;
 return prompt.split('Odpowiedz WYŁĄCZNIE obiektem JSON:')[0]+'\nOdpowiedz zwykłym tekstem po polsku, bez JSON, HTML, tagów rozumowania i wywołań narzędzi. Oprzyj odpowiedź na przekazanych materiałach. Zmieść się w 180 słowach. Możesz podać krótkie kroki. Aplikacja sama dołączy użyte materiały; nie generuj identyfikatorów źródeł ani adresów URL.';
}
export class BielikService{
 constructor(env,prompt,fetcher=fetch,logger=null){this.env=env;this.prompt=prompt;this.fetcher=fetcher.bind(globalThis);this.logger=logger;}
 configured(){return Boolean(clean(this.env.BIELIK_BASE_URL)&&clean(this.env.BIELIK_MODEL)&&(clean(this.env.BIELIK_API_KEY)||this.env.ALLOW_LOCAL_BIELIK==='true'));}
 configuration(){
  let endpoint;try{endpoint=modelEndpoint(this.env.BIELIK_BASE_URL,this.env.ALLOW_LOCAL_BIELIK==='true');}catch{}
  const ark=Boolean(endpoint&&new URL(endpoint).hostname==='api.ark-labs.cloud');
  const responseMode=clean(this.env.BIELIK_RESPONSE_MODE)||(ark?'text':'json');
  return {version:BIELIK_RELEASE,configured:this.configured(),endpointReady:Boolean(endpoint),provider:ark?'ark-cloud':'configured-provider',targetModel:clean(this.env.BIELIK_MODEL)===TARGET_BIELIK_MODEL,responseMode:responseMode==='text'?'text':'json',maxTokens:Math.max(64,Math.min(1200,Math.trunc(Number(this.env.BIELIK_MAX_TOKENS)||600)))};
 }
 emit(entry){this.logger?.[entry.result==='rejected'?'warn':'info']?.({event:'assistant_bielik',version:BIELIK_RELEASE,...entry});}
 async answer(decision,{requestId=crypto.randomUUID()}={}){
  const started=Date.now(),configuration=this.configuration();let stage='configuration';
  const emit=entry=>this.emit({requestId,durationMs:Date.now()-started,...entry});
  try{
   const endpoint=modelEndpoint(this.env.BIELIK_BASE_URL,this.env.ALLOW_LOCAL_BIELIK==='true');
   const context=decision.sources.map(({id,title,procedure,requirements,documents,deadlines,legalBasis})=>({id,title,procedure,requirements,documents,deadlines,legalBasis}));
   const content=JSON.stringify({question:decision.canonical,sources:context});
   if(content.length>14000)fail('context_too_large','request');
   // Match the independently verified ARK request. No temperature, reasoning or response_format overrides.
   const body=JSON.stringify({model:clean(this.env.BIELIK_MODEL),messages:[{role:'system',content:modelPrompt(this.prompt,configuration.responseMode)},{role:'user',content}],max_tokens:configuration.maxTokens});
   const secret=clean(this.env.BIELIK_API_KEY);
   for(let attempt=1;attempt<=2;attempt++){
    stage='transport';const remaining=42000-(Date.now()-started);if(remaining<=0)fail('provider_timeout',stage);
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.min(32000,remaining));
    emit({stage:'request',result:'started',attempt,provider:configuration.provider,targetModel:configuration.targetModel,responseMode:configuration.responseMode,maxTokens:configuration.maxTokens,sourceCount:decision.sources.length});
    try{
     // Workerd's global fetch must not receive BielikService as its WebIDL receiver.
     const fetcher=this.fetcher;
     const response=await fetcher(endpoint,{method:'POST',redirect:'manual',signal:controller.signal,headers:{'Content-Type':'application/json',...(secret?{Authorization:`Bearer ${secret}`}:{})},body});
     emit({stage:'http',result:'received',attempt,httpStatus:response.status});
     if(response.status>=300&&response.status<400){await response.body?.cancel();fail('provider_redirect','http');}
     if(!response.ok){
      let details={};try{const error=JSON.parse(await boundedResponse(response))?.error;details={...(providerErrorCodes.has(error?.code)?{providerCode:error.code}:{}),...(errorParameters.has(error?.param)?{parameter:error.param}:{})};}catch{}
      emit({stage:'http',result:'rejected',attempt,httpStatus:response.status,reason:response.status===429?'provider_rate_limit':'provider_http',...details});
      if(response.status>=500&&attempt===1)continue;
      fail(response.status===429?'provider_rate_limit':'provider_http','http',response.status===429?429:undefined);
     }
     stage='decode';let data;try{data=JSON.parse(await boundedResponse(response));}catch(error){if(error instanceof BielikError)throw error;fail('provider_invalid_json',stage);}
     const choice=data?.choices?.[0],message=choice?.message,raw=message?.content;
     const modelMatches=typeof data?.model==='string'?data.model.split('/').at(-1)===clean(this.env.BIELIK_MODEL).split('/').at(-1):null;
     const reasoningPresent=Boolean(message?.reasoning||message?.reasoning_content||typeof raw==='string'&&/^\s*<think>/.test(raw));
     emit({stage:'completion',result:'received',attempt,httpStatus:response.status,finishReason:finishReasons.has(choice?.finish_reason)?choice.finish_reason:'unknown',contentChars:typeof raw==='string'?raw.length:0,reasoningPresent,modelMatches});
     stage='validation';
     if(modelMatches===false)fail('provider_model_mismatch',stage);
     if(choice?.finish_reason==='length')fail('provider_truncated',stage);
     if(choice?.finish_reason==='content_filter'||message?.refusal)fail('provider_refused',stage);
     if(message?.tool_calls?.length||['tool_calls','function_call'].includes(choice?.finish_reason))fail('provider_tool_call',stage);
     if(typeof raw!=='string'||!raw.trim())fail(reasoningPresent?'provider_reasoning_only':'provider_missing_content',stage);
     if([secret,this.env.SESSION_SECRET,this.env.TURNSTILE_SECRET_KEY].filter(Boolean).some(value=>raw.includes(value)))fail('response_secret',stage);
     const final=finalContent(raw);
     const result=configuration.responseMode==='text'?validateTextModelResponse(final,decision.sources):validateModelResponse(final,decision.sources);
     emit({stage:'complete',result:'accepted',attempt,httpStatus:response.status});return {...result,modelVerified:modelMatches===true,...(configuration.targetModel&&modelMatches?{providerModel:TARGET_BIELIK_MODEL}:{})};
    }catch(error){if(controller.signal.aborted)fail('provider_timeout',stage);if(error instanceof BielikError)throw error;fail(stage==='transport'?transportFailure(error):'internal_error',stage);}
    finally{clearTimeout(timer);}
   }
   fail('provider_http','http');
  }catch(error){emit({stage:error instanceof BielikError?error.stage:stage,result:'rejected',reason:bielikFailureCode(error)});throw error;}
 }
}
