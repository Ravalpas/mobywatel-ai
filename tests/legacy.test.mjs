import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=(await readFile(new URL('../mockup/osoby.js',import.meta.url),'utf8')).replace(/\r/g,'');
const people=vm.runInNewContext(source.slice(source.indexOf('const OSOBY='),source.indexOf('const OSOBA_ID'))+'OSOBY');
const profiles=JSON.parse(await readFile(new URL('../mockup/legacy-profiles.json',import.meta.url),'utf8'));
const adapter=await readFile(new URL('../mockup/legacy-profile-fixes.js',import.meta.url),'utf8');

function harness(owner,transfer={ok:false}){
 const calls={infos:[],prompts:[],said:[],chips:[],multi:[],contextSync:0};
 const buttons=people[owner].tiles.map((_,i)=>({dataset:{i:String(i)}}));
 const globals={
  OS:people[owner],S:{},OFF:{},WR:{credentialId:'marta-g1'},
  info:async o=>calls.infos.push(o),confirmCard:async o=>calls.prompts.push(o),say:async s=>calls.said.push(s),
  esc:s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])),
  norm:s=>s.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,''),
  fetch:async()=>({ok:true,json:async()=>profiles}),openTodo:()=>{},closeTodo:()=>{},
  chips:opts=>calls.chips.push(opts),multi:(options,next)=>calls.multi.push({options,next}),
  $:selector=>selector==='#todo'?{querySelectorAll:()=>buttons}:{},
  startTopic:(q,fn)=>fn?.(),setTimeout:fn=>{fn();},przyjmijFlow:async()=>transfer,
  today:()=> '30.11.2026',now:()=> '19:00',pending:null,route:()=>{},scriptRoute:()=>{},NEXT_VOICE:false,input:{focus:()=>{}},Intl,
  window:{syncAdvisorContext:()=>calls.contextSync++}
 };
 const ctx=vm.createContext(globals);vm.runInContext('const result=o=>info(o);',ctx);vm.runInContext(adapter,ctx);
 return {ctx,calls,buttons};
}

for(const owner of Object.keys(people))test(`stary scenariusz: wniosek i dane aktywnego profilu ${owner}`,async()=>{
 const {ctx,calls}=harness(owner);await ctx.S.renew();assert.equal(calls.prompts.length,1);
 const form=calls.prompts[0];assert.ok(form.rows.some(r=>r[1]===profiles[owner].urzad));
 assert.ok(form.rows.some(r=>r[1]===people[owner].imie+' '+people[owner].nazwisko));assert.ok(form.note.includes('niczego nie wysyłamy'));
 await ctx.S.dz2('<img src=x onerror=alert(1)>');assert.equal(calls.prompts.length,1);
});

test('płatności Kacpra: jeden mandat, właściwy format i brak ponownego potwierdzenia',async()=>{
 const {ctx,calls}=harness('kacper');await ctx.S.pay();assert.equal(calls.prompts.length,1);
 assert.ok(calls.prompts[0].rows.some(r=>r[1].includes('200,00')));assert.ok(!calls.prompts[0].rows.some(r=>r[1].includes('zł zł')));
 await calls.prompts[0].then();await ctx.S.pay();assert.equal(calls.prompts.length,1);
});

test('anulowanie znaku nie tworzy uczestników ani oświadczenia',async()=>{
 const {ctx,calls}=harness('jan',{ok:false});await ctx.S.stl2();assert.equal(calls.infos.length,0);assert.equal(calls.chips.length,0);assert.ok(calls.said.some(s=>s.includes('Anulowano')));
});

test('uczestnicy pochodzą z przekazanych danych, a HTML jest escapowany',async()=>{
 const {ctx,calls}=harness('jan',{ok:true,wynik:{imie_nazwisko:'<img src=x onerror=alert(1)>',dane:{Pojazd:'DEMO-SAMOCHÓD'}}});
 await ctx.S.stl2();assert.ok(calls.infos[0].rows[1][1].includes('&lt;img'));assert.ok(calls.infos[0].rows[0][1].includes('Jan'));assert.ok(!calls.infos[0].rows[0][1].includes('Marta'));
});

test('sprawy Kacpra: punkty otwierają punkty, głosowanie nie zapętla listy',async()=>{
 const {ctx,calls}=harness('kacper');await ctx.S.todo();await calls.chips.at(-1)[1].go();assert.ok(calls.infos.at(-1).title.includes('Punkty'));
 await calls.chips.at(-1)[3].go();assert.ok(calls.infos.at(-1).title.includes('Głosowanie'));
});

test('portfel Kacpra nie proponuje nieposiadanej Karty Dużej Rodziny',async()=>{
 const {ctx,calls}=harness('kacper');await ctx.S.portfel();assert.ok(!calls.multi[0].options.includes('Karta Dużej Rodziny'));
 assert.ok(calls.multi[0].options.includes('Dowód osobisty'));
});

test('pokaz narodzin i dodatkowych wniosków używa rodziny i rachunku Jana',async()=>{
 const {ctx,calls}=harness('jan');await ctx.S.dz2('Test');
 assert.ok(calls.prompts[0].rows.some(r=>r[1].includes('Wiśniewski')));assert.ok(calls.prompts[0].rows.some(r=>r[1]===profiles.jan.drugi_rodzic));
 await calls.prompts[0].then();assert.equal(calls.chips.at(-1).length,2);
 await calls.chips.at(-1)[0].go();assert.ok(calls.prompts.at(-1).rows.some(r=>r[1]===profiles.jan.konto));
});

test('treść odpowiedzi na pismo jest zwykłym tekstem, nie wykonywanym HTML',async()=>{
 const {ctx,calls}=harness('ewa');await ctx.S.letter();await calls.chips[0][0].go();
 await ctx.pending('<img src=x onerror=alert(1)>');const form=calls.prompts.at(-1);
 assert.ok(form.body.includes('&lt;img'));assert.ok(!form.body.includes('<img'));
 await form.then();assert.ok(calls.infos.at(-1).rows.some(r=>r[1].includes('nie została wysłana')));
});

test('stary scenariusz nie dziedziczy kontekstu uprawnienia',async()=>{
 const {ctx,calls}=harness('marta');await ctx.S.auto2();assert.equal(ctx.WR.credentialId,null);assert.equal(calls.contextSync,1);
});
