/* Real Workerd runtime, controlled outbound provider, no keys or external model calls. */
import assert from 'node:assert/strict';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(new URL('../node_modules/wrangler/package.json',import.meta.url));
const {Miniflare,convertV4MiniflareOptions}=require('miniflare');
const entry=new URL('../.runtime/workerd-bielik-entry.mjs',import.meta.url);
await mkdir(new URL('../.runtime/',import.meta.url),{recursive:true});
await writeFile(entry,`import {BielikService,TARGET_BIELIK_MODEL} from '../backend/bielik-client.mjs';
export default {async fetch(){
 let oldReceiverRejected=false;
 try{await ({fetcher:fetch}).fetcher('https://api.ark-labs.cloud/api/v1/chat/completions');}
 catch(error){oldReceiverRejected=/illegal invocation|incorrect.*this/i.test(error.message);}
 let unsupportedRedirectRejected=false;
 try{await fetch('https://api.ark-labs.cloud/api/v1/chat/completions',{redirect:'error'});}
 catch(error){unsupportedRedirectRejected=/Invalid redirect value/.test(error.message);}
 const client=new BielikService({BIELIK_BASE_URL:'https://api.ark-labs.cloud/api/v1',BIELIK_MODEL:TARGET_BIELIK_MODEL,BIELIK_API_KEY:'workerd-test-only-key'},'Wyjaśnij procedurę na podstawie źródeł.',fetch);
 try{
  const answer=await client.answer({canonical:'Jak odnowić świadectwo?',sources:[{id:'energy',title:'Kwalifikacje',procedure:['Sprawdź zakres świadectwa.']}]});
  return Response.json({oldReceiverRejected,unsupportedRedirectRejected,origin:answer.origin,modelVerified:answer.modelVerified});
 }catch(error){return Response.json({oldReceiverRejected,unsupportedRedirectRejected,code:error.code,stage:error.stage},{status:500});}
}};`);
let calls=0;
const mf=new Miniflare(convertV4MiniflareOptions({modulesRoot:fileURLToPath(new URL('../',import.meta.url)),modules:[{type:'ESModule',path:fileURLToPath(entry)},{type:'ESModule',path:fileURLToPath(new URL('../backend/bielik-client.mjs',import.meta.url))}],compatibilityDate:'2026-11-30',outboundService:async request=>{
 calls++;assert.equal(request.url,'https://api.ark-labs.cloud/api/v1/chat/completions');assert.equal(request.headers.get('authorization'),'Bearer workerd-test-only-key');
 const body=await request.json();assert.deepEqual(Object.keys(body),['model','messages','max_tokens']);
 return Response.json({model:'arklabsai/Bielik-11B-v3.1-Instruct',choices:[{message:{content:'Sprawdź zakres świadectwa i wymagania komisji.'},finish_reason:'stop'}]});
}}));
try{
 const response=await mf.dispatchFetch('http://workerd-test/');const result=await response.json();
 assert.equal(response.status,200,JSON.stringify({result,calls}));assert.equal(result.oldReceiverRejected,true);assert.equal(result.unsupportedRedirectRejected,true);assert.equal(result.origin,'bielik');assert.equal(result.modelVerified,true);assert.equal(calls,1);
 console.log('Workerd OK: odtworzono Illegal invocation oraz błąd redirect:error; poprawiony klient wykonał jedno prawidłowe żądanie.');
}finally{await mf.dispose();await unlink(entry);}
