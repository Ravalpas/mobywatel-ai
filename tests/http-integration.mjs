import assert from 'node:assert/strict';
const bases=process.argv.slice(2);if(!bases.length)bases.push('http://127.0.0.1:8790');
for(const base of bases){
 let checks=0;
 async function req(path,body,token){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Origin:base,...(body?{'Content-Type':'application/json'}:{}),...(token?{'X-Demo-Session':token}:{})},body:body?JSON.stringify(body):undefined});return r;}
 assert.equal((await req('/aplikacja')).status,200);checks++;
 assert.equal((await req('/api/health')).status,200);checks++;
 assert.equal((await req('/api/credentials')).status,401);checks++;
 let martaToken;
 for(const owner of ['marta','jan','ewa','kacper']){
  const session=await(await req('/api/session',{owner})).json();assert.ok(session.token);if(owner==='marta')martaToken=session.token;
  const r=await req('/api/credentials',null,session.token);assert.equal(r.status,200);const data=await r.json();assert.ok(data.documents.length);assert.ok(data.documents.every(d=>d.ownerId===owner));checks++;
 }
 const legal=await(await req('/api/assistant',{question:'Jak odnowić moje uprawnienia G1?'},martaToken)).json();assert.equal(legal.origin,'knowledge');assert.equal(legal.sources[0].id,'energy');checks++;
 const dates=await(await req('/api/assistant',{question:'Które moje dokumenty niedługo wygasną?'},martaToken)).json();assert.equal(dates.origin,'local');assert.equal(dates.table.rows.length,4);checks++;
 const prepared=await req('/api/assistant/prepare',{question:'Które moje dokumenty niedługo wygasną?'},martaToken);assert.equal(prepared.status,200);assert.equal((await prepared.json()).origin,'local');checks++;
 assert.equal((await req('/api/assistant/prepare',{question:'Jak odnowić?',credentialId:'jan-g3'},martaToken)).status,403);checks++;
 assert.equal((await req('/api/assistant/prepare',{question:'Jak odnowić G1?'})).status,401);checks++;
 const diagnostic=await req('/api/assistant/verification',{code:'400020'},martaToken);assert.equal(diagnostic.status,200);assert.match((await diagnostic.json()).requestId,/^[a-f0-9-]{36}$/);checks++;
 assert.equal((await req('/api/assistant',{question:'Jak odnowić?',credentialId:'jan-g3'},martaToken)).status,403);checks++;
 const js=await req('/api/i18n.js?lang=en');assert.equal(js.status,200);assert.ok((await js.text()).includes('window.I18N'));checks++;
 assert.equal((await req('/api/agent',{messages:[]})).status,410);checks++;
 // Oryginalny znak demonstracyjny na dwóch urządzeniach, z powrotną skrzynką.
 const suffix=crypto.randomUUID().slice(0,8),a='a-'+suffix,b='b-'+suffix,token=crypto.getRandomValues(new Uint16Array(1))[0];
 assert.equal((await req('/api/znak/beat',{dev:a,token,kind:'telefon',kto:'DEMO-TEST'})).status,200);checks++;
 assert.equal((await req('/api/znak/beat',{dev:b,token:(token+1)&65535,kind:'telefon',kto:'DEMO-TEST-2'})).status,200);checks++;
 const who=await(await req('/api/znak/kto?t='+token+'&dev='+b)).json();assert.equal(who.dev,a);checks++;
 assert.equal((await req('/api/znak/przekaz',{to:a,ok:true,dane:{test:'DEMO'}})).status,200);checks++;
 const inbox=await(await req('/api/znak/beat',{dev:a,token,kind:'telefon'})).json();assert.equal(inbox.otrzymane[0].dane.test,'DEMO');checks++;
 console.log(`${base}: ${checks} kontroli HTTP zakończonych powodzeniem.`);
}
