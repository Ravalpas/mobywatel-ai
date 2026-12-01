import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {walletFixtures} from '../tools/sync-wallet.mjs';
import {CredentialService,WalletDocumentService,PROFILE_IDS} from '../backend/domain.mjs';
import {localDecision} from '../backend/assistant.mjs';
import {createApi} from '../backend/api.mjs';
const qualifications=new CredentialService(),wallet=new WalletDocumentService(),today='2026-12-01';
const all=(owner,day=today)=>[...qualifications.list(owner,day,day),...wallet.list(owner,day)];
const source=await readFile(new URL('../mockup/osoby.js',import.meta.url),'utf8');
const adapter=await readFile(new URL('../mockup/wallet-dates.js',import.meta.url),'utf8');
function client(){
 const context=vm.createContext({});vm.runInContext(source.slice(source.indexOf('const OSOBY='),source.indexOf('const OSOBA_ID'))+'globalThis.people=OSOBY;',context);vm.runInContext(adapter,context);return context;
}
test('dane portfela dla Workera powstają z tych samych pól dokumentów co interfejs',async()=>{
 const saved=JSON.parse(await readFile(new URL('../data/demo-wallet.json',import.meta.url),'utf8'));
 assert.deepEqual(saved,await walletFixtures());assert.equal(PROFILE_IDS.flatMap(id=>saved[id]).length,21);
 for(const owner of PROFILE_IDS)assert.ok(wallet.list(owner,today).every(d=>d.ownerId===owner&&d.id.startsWith(owner+'-wallet-')));
});
test('48 dni dotyczyło 18.10; 01.12 do 05.12 pozostają 4 dni w obu częściach aplikacji',()=>{
 const context=client(),profile=context.people.ewa;
 for(const [date,expected] of [['2026-10-18',48],['2026-12-01',4],['2026-12-05',0],['2026-12-06',-1]]){
  context.WalletDates.apply(profile,undefined,date);
  const doc=wallet.list('ewa',date).find(d=>d.type==='identity');assert.equal(doc.status.days,expected);
  assert.equal(profile.tiles.find(t=>t.k==='renew').d,`05.12.2026, ${context.WalletDates.relative(expected)}`);
  assert.ok(profile.docs.find(d=>d.id==='dowod').alert.includes(context.WalletDates.relative(expected)));
 }
});
test('globalne pytanie Ewy uwzględnia dowód i miniony termin badania pojazdu',()=>{
 const {response}=localDecision('Które moje dokumenty niedługo wygasną?',all('ewa'));
 assert.ok(response.table.rows.some(row=>row[0]==='Dowód osobisty'&&row[1]==='2026-12-05'&&row[2]==='4'));
 assert.ok(response.table.rows.some(row=>row[0].includes('Badanie techniczne')&&Number(row[2])<0));
 assert.doesNotMatch(response.answer,/Nie znalazłem/);
});
test('pytanie o własny dowód korzysta z jego daty także po rozmowie o innym uprawnieniu',()=>{
 const result=localDecision('Kiedy mój dowód traci ważność?',all('ewa'),'ewa-gun');
 assert.deepEqual(result.response.table.rows,[['Dowód osobisty','2026-12-05','4','Wkrótce wygasa']]);assert.equal(result.resolvedCredentialId,'ewa-wallet-dowod');
});
test('pytanie o same uprawnienia zachowuje ich zakres i liczby 5–8',()=>{
 for(const owner of PROFILE_IDS){
  const result=localDecision('Jakie uprawnienia obecnie posiadam?',all(owner));
  assert.equal(result.response.table.rows.length,qualifications.list(owner,today,today).length);
  assert.ok(result.response.table.rows.every(row=>!['Dowód osobisty','Prawo jazdy','Karta Dużej Rodziny','Legitymacja studencka'].includes(row[0])));
 }
 const result=localDecision('Które moje uprawnienia niedługo wygasną?',all('ewa'));assert.equal(result.response.table.rows.length,0);
});
test('pytanie uzupełniające o odnowienie dowodu zachowuje właściwą procedurę i nie wysyła danych profilu',()=>{
 const decision=localDecision('Jak odnowić?',all('ewa'),'ewa-wallet-dowod');
 assert.deepEqual(decision.sources.map(s=>s.id),['identity']);assert.equal(decision.resolvedCredentialId,'ewa-wallet-dowod');
 assert.ok(!decision.canonical.includes('2026-12-05'));assert.ok(!decision.canonical.includes('AXK'));assert.ok(!decision.canonical.includes('Ewa'));
 const general=localDecision('Jak uzyskać prawo jazdy kategorii B?',all('ewa'),'ewa-gun');
 assert.equal(general.resolvedCredentialId,null);assert.deepEqual(general.sources.map(s=>s.id),['driving']);
});
test('OC i badanie techniczne są odrębnymi terminami i nie oznaczają kwalifikacji diagnosty',()=>{
 const oc=localDecision('Kiedy kończy się OC mojego auta?',all('ewa')).response;
 assert.equal(oc.table.rows.length,1);assert.equal(oc.table.rows[0][1],'2027-06-14');
 const inspection=localDecision('Kiedy kończy się ważność badania technicznego mojego auta?',all('ewa')).response;
 assert.equal(inspection.table.rows.length,1);assert.equal(inspection.table.rows[0][1],'2026-11-08');
});
test('brak daty prawa jazdy nie jest zastępowany końcem okresu próbnego',()=>{
 const result=localDecision('Kiedy moje prawo jazdy traci ważność?',all('kacper')).response;
 assert.deepEqual(result.table.rows,[['Prawo jazdy','brak danych','—','Brak danych']]);
});
test('bezterminowe dokumenty i dane innych osób zachowują poprawny status i izolację',()=>{
 assert.equal(wallet.list('ewa',today).find(d=>d.type==='driving').status.days,null);
 assert.throws(()=>localDecision('Kiedy wygasa mój dowód?',all('marta'),'ewa-wallet-dowod'),{status:403});
 assert.throws(()=>new WalletDocumentService('production').list('ewa',today),{status:503});
});
test('API bierze datę dowodu z zaufanego portfela, bez widgetu i modelu',async()=>{
 let calls=0;
 const origin='https://demo.example',api=createApi({env:{SESSION_SECRET:'test-wallet-session-secret-more-than-32-characters',REQUIRE_TURNSTILE:'true'},prompt:'test',fetcher:async()=>{calls++;throw new Error();},logger:{warn(){}},limiter:{async reserve(){return true;}}});
 const request=(path,body,token)=>new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,...(body?{'Content-Type':'application/json'}:{}),...(token?{'X-Demo-Session':token}:{})},body:body?JSON.stringify(body):undefined});
 const session=await(await api(request('/api/session',{owner:'ewa'}))).json();
 const data=await(await api(request('/api/credentials',null,session.token))).json();assert.equal(data.documents.length,5);
 const identity=data.walletDocuments.find(d=>d.type==='identity');
 const response=await api(request('/api/assistant/prepare',{question:'Które moje dokumenty niedługo wygasną?'},session.token));assert.equal(response.status,200);
 const answer=await response.json();assert.equal(answer.origin,'local');assert.ok(answer.table.rows.some(row=>row[0]===identity.name&&row[1]===identity.expiresOn&&row[2]===String(identity.status.days)));assert.equal(calls,0);
});
