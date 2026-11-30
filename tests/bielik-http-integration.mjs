/* Real HTTP transport to a local, controlled OpenAI-compatible test server.
   No external model, keys or paid calls. */
import http from 'node:http';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createApi} from '../backend/api.mjs';

let mode='ok',calls=0;const upstream=[];
const fakeKey='test-only-upstream-key-123456';
const model=http.createServer(async(req,res)=>{
 let raw='';for await(const chunk of req)raw+=chunk;
 const body=JSON.parse(raw);upstream.push(body);calls++;
 assert.equal(req.url,'/v1/chat/completions');assert.equal(req.headers.authorization,'Bearer '+fakeKey);
 if(mode==='429'){res.writeHead(429);res.end('{}');return;}
 if(mode==='503'){res.writeHead(503);res.end('{}');return;}
 const content=mode==='broken'?'not JSON':JSON.stringify({answer:mode==='secret'?fakeKey:'Sprawdź zakres świadectwa i skontaktuj się z komisją kwalifikacyjną.',steps:[],followUps:[],table:null,sourceIds:[mode==='invented'?'not-a-source':'energy']});
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content}}]}));
});
await new Promise(r=>model.listen(0,'127.0.0.1',r));
const counts=new Map();
const api=createApi({env:{SESSION_SECRET:'test-only-session-secret-longer-than-32',BIELIK_BASE_URL:`http://127.0.0.1:${model.address().port}/v1`,BIELIK_MODEL:'controlled-test-bielik',BIELIK_API_KEY:fakeKey,ALLOW_LOCAL_BIELIK:'true'},prompt:await readFile(new URL('../backend/bielik-prompt.txt',import.meta.url),'utf8'),limiter:{async reserve(key,max){const count=counts.get(key)||0;if(count>=max)return false;counts.set(key,count+1);return true;}}});
const server=http.createServer(async(req,res)=>{
 let raw='';for await(const chunk of req)raw+=chunk;
 const request=new Request(`http://${req.headers.host}${req.url}`,{method:req.method,headers:req.headers,...(raw?{body:raw}:{})});
 const result=await api(request,'test-client');res.writeHead(result.status,Object.fromEntries(result.headers));res.end(await result.text());
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
try{
 const post=(path,body,token)=>fetch(base+path,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...(token?{'X-Demo-Session':token}:{})},body:JSON.stringify(body)});
 const {token}=await(await post('/api/session',{owner:'marta'})).json();assert.ok(token);
 for(const scenario of ['ok','invented','429','broken','secret','503']){
  mode=scenario;const before=calls;
  const response=await post('/api/assistant',{question:'Jak odnowić moje uprawnienia G1?',credentialId:'marta-g1'},token),data=await response.json();
  assert.equal(response.status,200);assert.equal(data.origin,scenario==='ok'?'bielik':'knowledge');assert.equal(data.contextId,'marta-g1');
  assert.equal(data.sources[0].id,'energy');assert.equal(calls-before,scenario==='503'?2:1);assert.ok(!JSON.stringify(data).includes(fakeKey));
  console.log(`HTTP ${scenario}: poprawna odpowiedź i źródła, ${calls-before} połączeń z kontrolowanym API.`);
 }
 const before=calls;const data=await(await post('/api/assistant',{question:'Które moje dokumenty niedługo wygasną?'},token)).json();
 assert.equal(data.origin,'local');assert.equal(calls,before);
 const sent=JSON.stringify(upstream);for(const privateText of ['Kowalska','marta-g1','DEMO-G1','Marta','PESEL'])assert.ok(!sent.includes(privateText));
 assert.ok(upstream.every(b=>b.model==='controlled-test-bielik'&&b.messages.length===2));
 console.log('HTTP daty i prywatność: brak wywołania modelu do obliczeń; profil nie trafia do API. Łącznie 7 scenariuszy OK.');
}finally{
 await new Promise(r=>server.close(r));await new Promise(r=>model.close(r));
}
