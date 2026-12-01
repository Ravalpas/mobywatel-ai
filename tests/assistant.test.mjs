import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assistantCases} from './assistant-cases.mjs';
import {CredentialService} from '../backend/domain.mjs';
import {localDecision,validateModelResponse,knowledgeRepository,BielikService,modelEndpoint,classify} from '../backend/assistant.mjs';
const service=new CredentialService(),anchor='2026-11-30';
test('doradca opisuje procedury, ale nie obiecuje wykonania sprawy za użytkownika',()=>{
 const response=localDecision('Jaki jest ulubiony kolor?',service.list('marta',anchor,anchor)).response;
 assert.match(response.answer,/wymagania dotyczące prawa jazdy/);assert.doesNotMatch(response.answer,/pomóc|zdobyć|zapiszę/);
 const sources=knowledgeRepository.forType('g1');
 for(const answer of ['Złożę wniosek za Ciebie.','Zapiszę Cię na kurs.','Pomogę Ci zdobyć prawo jazdy.','Nadam uprawnienia.'])assert.throws(()=>validateModelResponse(JSON.stringify({answer,steps:[],followUps:[],table:null,sourceIds:['energy']}),sources));
 assert.equal(validateModelResponse(JSON.stringify({answer:'Wniosek składasz samodzielnie we właściwej instytucji.',steps:[],followUps:[],table:null,sourceIds:['energy']}),sources).origin,'bielik');
});
test('polecenie wykonania formalności wyjaśnia rolę doradcy bez wywoływania modelu',()=>{
 const docs=service.list('marta',anchor,anchor);
 for(const question of ['Zapisz mnie na kurs prawa jazdy','Złóż za mnie wniosek','Przedłuż moje G1','Proszę, zarejestruj mój pojazd','Zastrzeż PESEL']){
  const result=localDecision(question,docs);assert.equal(result.response.origin,'local');assert.match(result.response.answer,/wykonujesz samodzielnie/);assert.equal(result.canonical,undefined);
 }
 assert.ok(localDecision('Jak złożyć wniosek o prawo jazdy kategorii B?',docs).sources.length);
});
test('kontekst odpowiedzi odpowiada nowemu tematowi lub pytaniu o cały profil',()=>{
 const docs=service.list('marta',anchor,anchor);
 assert.equal(localDecision('Kiedy moje G2 traci ważność?',docs,'marta-g1').response.contextId,'marta-g2');
 assert.equal(localDecision('Które moje dokumenty niedługo wygasną?',docs,'marta-g1').response.contextId,null);
 assert.equal(localDecision('Jak uzyskać prawo jazdy kategorii B?',docs,'marta-g1').resolvedCredentialId,null);
});
for(const [i,c] of assistantCases.entries())test(`asystent ${i+1}: ${c.context||'ogólne'} – ${c.question}`,()=>{
  const r=localDecision(c.question,service.list(c.owner,anchor,anchor),c.context);
  if(c.expect==='sources'){assert.ok(r.sources?.some(s=>s.id===c.topic),`brak źródła ${c.topic}`);assert.ok(r.canonical);}
  else {assert.ok(r.response);assert.equal(r.response.origin,'local');if(c.includes)assert.ok(JSON.stringify(r.response).includes(c.includes));}
});
test('co najmniej 100 reprezentatywnych przypadków',()=>assert.ok(assistantCases.length>=100));
test('kontekst innej osoby jest odrzucany',()=>assert.throws(()=>localDecision('Jak odnowić?',service.list('marta',anchor,anchor),'jan-g3'),{status:403}));
test('długość i typ pytania są walidowane',()=>{for(const q of ['',null,{},'x'.repeat(1201)])assert.throws(()=>localDecision(q,[]),{status:400});});
test('nieznane ID źródeł, HTML, URL i uszkodzony JSON odrzucone',()=>{
  const s=knowledgeRepository.forType('g1');const valid={answer:'Informacja',steps:[],followUps:[],sourceIds:['energy'],table:null};assert.equal(validateModelResponse(JSON.stringify(valid),s).origin,'bielik');
  for(const v of [{...valid,sourceIds:['invented']},{...valid,answer:'<script>x</script>'},{...valid,answer:'https://evil.invalid'},{...valid,sourceIds:[]},{...valid,table:{headers:['A'],rows:[['1','2']]}}])assert.throws(()=>validateModelResponse(JSON.stringify(v),s));
  assert.throws(()=>validateModelResponse('nie JSON',s));
});
test('Bielik dostaje wyłącznie kanoniczne pytanie i źródła',async()=>{
  let received;
  const b=new BielikService({BIELIK_BASE_URL:'https://model.example/v1',BIELIK_MODEL:'configured-bielik',BIELIK_API_KEY:'SECRET'},'prompt',async(url,req)=>{received=JSON.parse(req.body);assert.equal(url,'https://model.example/v1/chat/completions');return Response.json({choices:[{message:{content:JSON.stringify({answer:'Sprawdź świadectwo.',steps:[],followUps:[],sourceIds:['energy'],table:null})}}]});});
  const docs=service.list('marta',anchor,anchor),d=docs.find(d=>d.type==='g1');
  const response=await b.answer(localDecision('Jak odnowić moje świadectwo G1? Dodatkowa fraza TestUser',docs,d.id));
  const sent=JSON.stringify(received);assert.ok(!sent.includes('TestUser'));assert.ok(!sent.includes(d.number));assert.ok(!sent.includes(d.expiresOn));assert.ok(!sent.includes('marta'));assert.ok(!sent.includes('SECRET'));assert.equal(response.origin,'bielik');assert.equal(received.messages.length,2);
});
test('odmowa dostawcy 429 bez ponowienia',async()=>{let calls=0;const b=new BielikService({BIELIK_BASE_URL:'https://example.com/v1',BIELIK_MODEL:'b',BIELIK_API_KEY:'s'},'p',async()=>{calls++;return new Response('',{status:429});});await assert.rejects(()=>b.answer(localDecision('Jak odnowić G1?',service.list('marta',anchor,anchor))),{status:429});assert.equal(calls,1);});
test('błąd 5xx ponawiany maksymalnie raz',async()=>{let calls=0;const b=new BielikService({BIELIK_BASE_URL:'https://example.com/v1'},'p',async()=>{calls++;return new Response('',{status:503});});await assert.rejects(()=>b.answer(localDecision('Jak odnowić G1?',service.list('marta',anchor,anchor))));assert.equal(calls,2);});
test('brak dowolnego URL i przekierowań',()=>{for(const base of ['http://example.com/v1','https://127.0.0.1/v1','https://169.254.169.254/','https://user:pass@example.com/v1','https://[::1]/v1','file:///etc/passwd'])assert.throws(()=>modelEndpoint(base));assert.equal(modelEndpoint('http://localhost:8000/v1',true),'http://localhost:8000/v1/chat/completions');});
test('baza wszystkich typów ma źródła i jawne granice',async()=>{const entries=JSON.parse(await readFile(new URL('../data/knowledge.json',import.meta.url)));const types=JSON.parse(await readFile(new URL('../data/credential-types.json',import.meta.url)));for(const t of types){const s=entries.find(s=>s.id===t.knowledge);assert.ok(s?.verified);assert.ok(s.url.startsWith('https://'));assert.ok(s.verifiedOn);assert.ok(s.excerpt.length);}});
test('ogólne przedłużanie nie dobiera przypadkowo procedury UDT',()=>{const r=localDecision('Jak przedłużyć paszport?',service.list('marta',anchor,anchor));assert.ok(r.response.answer.includes('nie zawiera'));});
test('odpowiedź dostawcy zawierająca sekret nie trafia do interfejsu',async()=>{const b=new BielikService({BIELIK_BASE_URL:'https://example.com/v1',BIELIK_API_KEY:'PRIVATE-API-KEY'},'p',async()=>Response.json({choices:[{message:{content:JSON.stringify({answer:'PRIVATE-API-KEY',steps:[],followUps:[],sourceIds:['energy'],table:null})}}]}));await assert.rejects(()=>b.answer(localDecision('Jak odnowić G1?',service.list('marta',anchor,anchor))));});

test('pytanie o załączniki nie jest listą posiadanych uprawnień',()=>{
  assert.equal(classify('Jakie dokumenty mam przygotować?'),'clarifyDocument');
  const withContext=localDecision('Jakie dokumenty mam przygotować?',service.list('marta',anchor,anchor),'marta-g1');
  assert.equal(withContext.sources[0].id,'energy');
});
test('adres urzędu i opis numeru dokumentu nie są danymi osobowymi',()=>{
  assert.equal(classify('Jaki jest adres urzędu UDT?'),'knowledge');
  const d=localDecision('Jaki jest numer tego dokumentu?',service.list('marta',anchor,anchor),'marta-g1');
  assert.ok(d.response.table.rows.some(row=>row[1].startsWith('DEMO-')));
});
test('jawny nowy temat wygrywa z wcześniejszym kontekstem',()=>{
  const d=localDecision('Jak uzyskać kompetencje pilota drona?',service.list('marta',anchor,anchor),'marta-g1');
  assert.equal(d.sources[0].id,'drone');assert.ok(!d.canonical.includes('energetyczne'));
});
test('prawo jazdy kategorii A1 nie jest mylone z dronem A1/A3',()=>{
  const sources=knowledgeRepository.search('Jak uzyskać prawo jazdy kategorii A1?');
  assert.deepEqual(sources.map(s=>s.id),['driving']);
});
test('jawne UDT nie zostaje zastąpione kontekstem G1',()=>{
  const d=localDecision('Jak odnowić uprawnienia UDT?',service.list('marta',anchor,anchor),'marta-g1');
  assert.deepEqual(d.sources.map(s=>s.id),['udt']);
});
test('jawna data G2 korzysta z rekordu G2 także przy kontekście G1',()=>{
  const d=localDecision('Kiedy wygasa moje G2?',service.list('marta',anchor,anchor),'marta-g1');
  assert.equal(d.response.table.rows.length,1);assert.ok(d.response.table.rows[0][0].includes('G2'));assert.equal(d.response.table.rows[0][2],'-5');
});
test('pytanie globalne pokazuje wszystkie pilne uprawnienia mimo otwartej karty',()=>{
  const d=localDecision('Które moje dokumenty niedługo wygasną?',service.list('marta',anchor,anchor),'marta-g1');
  assert.equal(d.response.table.rows.length,3);
});
test('ogólna długość ważności nie jest indywidualną datą',()=>{
  const d=localDecision('Jak długo są ważne uprawnienia G1?',service.list('marta',anchor,anchor),'marta-g1');
  assert.ok(d.sources);assert.equal(d.sources[0].id,'energy');
});
test('naturalne pytanie o termin działa bez modelu',()=>{
  const d=localDecision('Jaka jest data ważności mojego G1?',service.list('marta',anchor,anchor));
  assert.equal(d.response.origin,'local');assert.equal(d.response.table.rows[0][1],'2026-12-30');
});
test('pytanie o nieposiadany typ nie pokazuje cudzych ani innych uprawnień',()=>{
  const d=localDecision('Czy mam ważne G3?',service.list('marta',anchor,anchor),'marta-g1');
  assert.equal(d.response.table.rows.length,0);assert.ok(d.response.answer.includes('nie posiada'));
});
test('dane prawa jazdy nie są zastępowane datami nowych uprawnień',()=>{
  const d=localDecision('Kiedy moje prawo jazdy traci ważność?',service.list('marta',anchor,anchor),'marta-g1');
  assert.ok(d.response.answer.includes('Nie mam danych tego dokumentu'));assert.equal(d.response.table,undefined);
});
test('własny zakres i instytucja odpowiadają bez zewnętrznego modelu',()=>{
  const docs=service.list('marta',anchor,anchor);
  const scope=localDecision('Jaki jest zakres mojego G1?',docs).response;
  assert.equal(scope.origin,'local');assert.ok(scope.table.rows[0][1].includes('1 kV'));assert.ok(scope.warning.includes('demonstracyjne'));
  const issuer=localDecision('Kto wydał ten dokument?',docs,'marta-g1').response;
  assert.equal(issuer.origin,'local');assert.ok(issuer.table.rows[0][1].includes('Komisja'));
});
test('status zawieszenia i bezterminowość filtrują właściwe rekordy',()=>{
  const docs=service.list('marta',anchor,anchor);
  const suspended=localDecision('Które moje dokumenty są zawieszone?',docs).response;
  assert.equal(suspended.table.rows.length,1);assert.ok(suspended.table.rows[0][0].includes('suwnic'));
  const indefinite=localDecision('Które moje dokumenty są bezterminowe?',docs).response;
  assert.equal(indefinite.table.rows.length,1);assert.ok(indefinite.table.rows[0][0].includes('F-gaz'));
});
test('poprawny JSON wewnątrz jednego bloku jest akceptowany',()=>{
  const payload={answer:'Informacja ze źródła.',steps:[],followUps:[],sourceIds:['energy'],table:null};
  const d=validateModelResponse('```json\n'+JSON.stringify(payload)+'\n```',knowledgeRepository.forType('g1'));
  assert.equal(d.origin,'bielik');
});
test('duplikaty źródeł i niewidoczne znaki sterujące są odrzucane',()=>{
  const sources=[...knowledgeRepository.forType('g1'),...knowledgeRepository.forType('drone')];
  const payload={answer:'Informacja.',steps:[],followUps:[],sourceIds:['energy','energy'],table:null};
  assert.throws(()=>validateModelResponse(JSON.stringify(payload),sources));
  assert.throws(()=>validateModelResponse(JSON.stringify({...payload,answer:'Informacja\u202e',sourceIds:['energy']}),sources));
});
test('data wydania i aktualizacji pochodzą z rekordu, nie modelu',()=>{
  const docs=service.list('marta',anchor,anchor),doc=docs.find(d=>d.type==='g1');
  const issued=localDecision('Kiedy wydano ten dokument?',docs,doc.id).response;
  assert.equal(issued.origin,'local');assert.equal(issued.table.rows[0][1],doc.issuedOn);
  const updated=localDecision('Jaka jest data aktualizacji tego dokumentu?',docs,doc.id).response;
  assert.equal(updated.table.rows[0][1],doc.updatedOn);
});
test('publiczna kategoria prawa jazdy przetrwa kanonizację, reszta pytania nie',()=>{
  const decision=localDecision('Jak uzyskać prawo jazdy kategorii B? DodatkowyTekst',service.list('marta',anchor,anchor));
  assert.ok(decision.canonical.includes('Kategoria prawa jazdy: B.'));
  assert.ok(!decision.canonical.includes('DodatkowyTekst'));
});
test('pytanie o zakres nieposiadanej kwalifikacji nie sugeruje jej posiadania',()=>{
  const d=localDecision('Jaki jest zakres mojego G3?',service.list('marta',anchor,anchor),'marta-g1');
  assert.ok(d.response.answer.includes('nie posiada'));
  assert.ok(d.response.followUps[0].includes('G3'));
});
