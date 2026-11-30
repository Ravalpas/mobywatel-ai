import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CredentialService,CredentialRepository,CredentialTypeRegistry,NotificationService,PROFILE_IDS,warsawDay,addDays,statusOf,filterCredentials,yearsBefore} from '../backend/domain.mjs';
const anchor='2026-11-30',service=new CredentialService();
test('20 typów, 22 dokumenty i rozdzielone cztery profile',()=>{
  const all=PROFILE_IDS.flatMap(owner=>service.list(owner,anchor,anchor));
  assert.equal(CredentialTypeRegistry.length,20);assert.equal(new Set(all.map(x=>x.type)).size,20);assert.equal(all.length,22);
  assert.equal(new Set(all.map(x=>x.id)).size,all.length);
  for(const owner of PROFILE_IDS)assert.ok(service.list(owner,anchor,anchor).every(d=>d.ownerId===owner&&d.id.startsWith(owner+'-')&&d.number.startsWith('DEMO-')&&d.isDemo));
});
test('każdy profil ma 5–8 zróżnicowanych uprawnień, broń należy do Ewy, a dron do Kacpra',()=>{
 const expected={marta:['g1','g2','forklift','overhead','fgas'],jan:['excavator','loader','crane','platform','g3','diagnostician','instructor'],ewa:['gun','hunting','lifeguard','swimming','motorboat'],kacper:['fishing','sailing','motorboat','swimming','drone']};
 for(const [owner,types] of Object.entries(expected)){
  const documents=service.list(owner,anchor,anchor);assert.ok(documents.length>=5&&documents.length<=8);assert.equal(new Set(documents.map(d=>d.type)).size,documents.length);assert.deepEqual(documents.map(d=>d.type).sort(),[...types].sort());
 }
 for(const owner of PROFILE_IDS)for(const other of PROFILE_IDS.filter(id=>id!==owner)){
  const theirs=new Set(service.list(other,anchor,anchor).map(d=>d.type));assert.ok(service.list(owner,anchor,anchor).filter(d=>theirs.has(d.type)).length<=2);
 }
 assert.equal(service.find('ewa',anchor,'ewa-gun',anchor).fields['Cel pozwolenia'],'łowiecki');
 assert.equal(service.find('kacper',anchor,'kacper-drone',anchor).fields.Podkategorie,'A1/A3');
});
test('brak wymuszania dat dla bezterminowych i nieznanych',()=>{for(const owner of PROFILE_IDS)for(const d of service.list(owner,anchor,anchor)){assert.ok(d.issuedOn<=anchor);if(d.validity!=='fixed')assert.equal(d.expiresOn,null);}});
test('scenariusze uwzględniają wszystkie statusy',()=>{const codes=new Set(PROFILE_IDS.flatMap(o=>service.list(o,anchor,anchor)).map(d=>d.status.code));for(const code of ['soon','expired','indefinite','suspended','revoked','verification','unknown','valid'])assert.ok(codes.has(code),code);});
test('daty stabilne w tej samej sesji i przenośne w czasie',()=>{assert.deepEqual(service.list('marta',anchor,anchor),service.list('marta',anchor,anchor));const d=service.list('marta','2030-04-01','2030-04-01').find(d=>d.type==='forklift');assert.equal(d.status.days,1);assert.equal(d.expiresOn,'2030-04-02');});
test('Europe/Warsaw: północ oraz zmiana czasu',()=>{assert.equal(warsawDay(new Date('2026-11-29T23:30:00Z')),'2026-11-30');assert.equal(warsawDay(new Date('2026-06-01T22:30:00Z')),'2026-06-02');assert.equal(addDays('2026-03-28',1),'2026-03-29');assert.equal(addDays('2026-10-24',1),'2026-10-25');});
for(const days of [-1,0,1,7,14,30,60,90,91])test(`granica ważności ${days} dni`,()=>{const s=statusOf({validity:'fixed',expiresOn:addDays(anchor,days),registryStatus:'active'},anchor);assert.equal(s.days,days);assert.equal(s.dateCode,days<0?'expired':days<=90?'soon':'valid');});
test('status rejestrowy ma pierwszeństwo przed datą',()=>{for(const registryStatus of ['suspended','revoked','verification','unknown'])assert.equal(statusOf({validity:'fixed',expiresOn:'2030-01-01',registryStatus},anchor).code,registryStatus);});
test('przypomnienia bez duplikatów i we właściwej kolejności',()=>{const n=new NotificationService().list(service.list('marta',anchor,anchor));assert.equal(n.length,3);assert.equal(new Set(n.map(x=>x.id)).size,3);assert.deepEqual(n.map(x=>x.days),[-5,1,30]);});
for(const threshold of [0,7,14,30,60,90])test(`próg przypomnienia ${threshold}`,()=>{const d={id:'a',name:'a',expiresOn:addDays(anchor,threshold),status:{days:threshold,code:'soon'}};assert.equal(new NotificationService().list([d])[0].threshold,threshold);});
test('wyszukiwanie, sortowanie, kategorie i puste wyniki',()=>{const d=service.list('marta',anchor,anchor);assert.equal(filterCredentials(d,{query:'SWIADECTWO'}).length,2);assert.equal(filterCredentials(d,{category:'Energetyka'}).length,2);assert.equal(filterCredentials(d,{query:'nieistnieje'}).length,0);assert.equal(filterCredentials(d,{sort:'expiry'})[0].type,'g2');});
test('tryb produkcyjny nie zwraca fikcyjnych danych',()=>assert.throws(()=>new CredentialRepository('production').list('marta',anchor),/niedostępne/));
test('29 lutego przy cofnięciu o pięć lat',()=>assert.equal(yearsBefore('2028-02-29',5),'2023-02-28'));
test('dzień upływa, ale data sesji pozostaje stała',()=>{const d=service.list('marta',anchor,'2026-12-01').find(d=>d.type==='forklift');assert.equal(d.expiresOn,'2026-12-01');assert.equal(d.status.days,0);});
