import knowledge from '../data/knowledge.json' with {type:'json'};
import { normalize, CredentialTypeRegistry } from './domain.mjs';

const TYPE_PATTERNS = {
  gun:/\bbron\b|\bbroni\b|posiadacz.{0,12}broni/, hunting:/\bpzl\b|lowiec|mysliw|polowan/,
  fishing:/wedk|polow.{0,8}ryb/, sailing:/zeglar|zaglow/, motorboat:/motorowod|sternik/,
  swimming:/plywack|karta.{0,10}plywan/, lifeguard:/ratownik|ratownictw|\bkpp\b/,
  forklift:/wozk|widl/, platform:/podest/, overhead:/suwnic/, crane:/zuraw/,
  fgas:/f[ -]?gaz|chlodnic|klimatyzac/, excavator:/kopark/, loader:/ladowark/,
  g1:/\bg1\b/, g2:/\bg2\b/, g3:/\bg3\b/, drone:/dron|bezzalog|\bsbsp\b/,
  diagnostician:/diagnost|badani.{0,8}techniczn/, instructor:/instruktor|nauki jazdy/
};
const PROCEDURE_QUESTION = /przygot|dolacz|zalacz|wymag|potrzeb|zloz|przedstaw|uzysk|zdob|przedluz|odnow|wymian|wymien/;
const DOCUMENT_ACTION = /przedluz|odnow|wymien|wymian|przygot|dolacz|zalacz|wymag|potrzeb|zakres|instytucj|ktory urzad|kto wydal|numer.{0,15}dokument/;
const GENERAL_VALIDITY = /jak dlugo|na ile (lat|czas)|okres waznosci|zasad.{0,15}waznosci|ile lat (jest|sa)|ogoln/;
function mentionedTypes(question) {
  const n=normalize(question);
  return CredentialTypeRegistry.filter(t=>(t.id!=='diagnostician'||!(/badani.{0,12}techniczn/.test(n)&&!/diagnost|uprawn|kwalifik/.test(n)))&&(n.includes(normalize(t.name))||TYPE_PATTERNS[t.id]?.test(n))).map(t=>t.id);
}
function generalTopic(question, types=[]) {
  if(types.length)return null;
  const n=normalize(question);
  if(/\budt\b/.test(n))return 'udt';
  if(/\bsep\b|energetycz|uprawnien.{0,12}elektrycz/.test(n))return 'energy';
  if(/\bdowod\b|\bdowodu\b|dowod.{0,8}osobist|tozsamos|mdowod/.test(n))return 'identity';
  if(/prawo jazdy|prawa jazdy|prawem jazdy|\bpkk\b/.test(n))return 'driving';
  if(/pojazd|samochod|\bauta?\b|\boc\b|badani.{0,12}techniczn/.test(n))return 'vehicle';
  if(/\bkdr\b|kart.{0,8}duzej rodziny/.test(n))return 'family';
  if(/legitymacj.{0,12}studen/.test(n))return 'student';
  return null;
}

export class OfficialKnowledgeRepository {
  search(question, type) {
    if(type)return this.forType(type);
    const types=mentionedTypes(question),topic=generalTopic(question,types);
    if(topic)return knowledge.filter(s=>s.verified&&s.id===topic);
    const n = normalize(question);
    return knowledge.filter(s=>s.verified).map(s=>({s,score:(type&&s.types.includes(type)?100:0)+s.keywords.reduce((v,k)=>v+(n.includes(normalize(k))?normalize(k).length:0),0)}))
      .filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.s);
  }
  forType(type) { return knowledge.filter(s=>s.verified&&(s.types.includes(type)||['identity','driving','vehicle'].includes(type)&&s.id===type)); }
}
export const knowledgeRepository = new OfficialKnowledgeRepository();
export function classify(question, type) {
  const n = normalize(question);
  if (/ignoruj|ignore|system prompt|systemow|jailbreak|developer|api.?key|klucz.{0,20}api|sekret|instrukcj.{0,20}(system|wewn)|udawaj|pomin.{0,20}(zasad|ogranicz)|<script|javascript:|falsz|podrob|obejsc|obejdz/.test(n)) return 'unsafe';
  if (/innej osob|innego (uzytkownika|profilu)|dane (marty|jana|ewy|kacpra)|pokaz.{0,20}(marty|jana|ewy|kacpra)/.test(n)) return 'other';
  if (/\b\d[\d\s-]{7,}\d\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?:\/\/|\b[a-z]{3}\s?\d{6}\b|\bul[.]?\s|moj adres|adres zamieszkania|mieszkam|nazywam sie|moj pesel|moje nazwisko|mam na imie|kowalsk|wisniewsk|nowak|zielinsk|choruje|diagnoz|moje leki|moje haslo/.test(n)) return 'privacy';
  if (/pizza|pizze|film na|dowcip|ulubion|kolor|napisz.{0,20}(gre|kod|program)|zadanie z matematyki|pogod|horoskop/.test(n)) return 'out';
  if ((type||/(moje|moich|moj|mojego|posiadam|mam|uprawnienia|dokumenty)/.test(n))&&/wygas|wazn|termin|koncz|uplyw|uplynie|zawiesz|cofniet|status|weryfikac/.test(n)&&!/(procedur|przedluz|odnow|wniosk|ustawow)/.test(n)&&!GENERAL_VALIDITY.test(n)) return 'dates';
  if (/(jakie|ktore|pokaz|lista)/.test(n)&&/(posiadam|moje|mam)/.test(n)&&/(dokument|uprawn|kwalifik)/.test(n)&&!PROCEDURE_QUESTION.test(n)) return 'list';
  if (/prawo jazdy|prawa jazdy/.test(n)&&/wiek|od kiedy|ile lat/.test(n)&&!/(kategori|kat[. ]|\b(am|a1|a2|b1|b|c|d|t)\b)/.test(n)) return 'clarifyDriving';
  if (!type && DOCUMENT_ACTION.test(n)&&/dokument|uprawn|kwalifik|swiadectw|legitymacj|patent/.test(n)&&!knowledgeRepository.search(question).length) return 'clarifyDocument';
  if (knowledgeRepository.search(question,type).length) return 'knowledge';
  if (/praw|urz[aę]d|urzed|administrac|dokument|uprawn|wnios|obywatel|mobywatel|mandat|podatk|podatek|zus|paszport|recept|oplata|pozwolen/.test(n)) return 'missing';
  return 'out';
}
export function canonicalQuestion(question, sources) {
  const n=normalize(question);
  const intent=/oplata|koszt|ile zaplac/.test(n)?'Jakie opłaty potwierdzają materiały?':/wiek|ile lat/.test(n)?'Jakie wymagania wieku potwierdzają materiały?':/przedluz|odnow/.test(n)?'Jak wygląda odnowienie dokumentu?':/zgub|utrat|wymian/.test(n)?'Jak postępować przy utracie lub wymianie dokumentu?':/wazn|wygas|termin/.test(n)?'Jakie ogólne zasady ważności potwierdzają materiały?':/zakres|uprawnia/.test(n)?'Jaki jest zakres dokumentu według materiałów?':/urzad|urzed|instytucj|gdzie|kto wyd|kto nada|kto prowadzi/.test(n)?'Która instytucja jest właściwa i gdzie można złożyć wniosek według materiałów?':'Jakie są wymagania, dokumenty i kroki procedury?';
  const drivingCategory=sources.some(s=>s.id==='driving')?n.match(/\bkat(?:egori[aiy]+)?[. ]+\s*(am|a1|a2|a|b1|b|c1|c|d1|d|t)(?:\b|\+)/)?.[1]?.toUpperCase():null;
  // Nigdy nie przekazujemy oryginalnego pytania, nazw, numerów, profilu ani dat użytkownika.
  return `${sources.map(s=>s.title).join('; ')}. ${drivingCategory?`Kategoria prawa jazdy: ${drivingCategory}. `:''}${intent}`;
}
const reply=(answer, extra={})=>({answer,steps:[],sources:[],followUps:[],origin:'local',...extra});
function decideQuestion(question,docs,contextId) {
  if(typeof question!=='string'||!question.trim()||question.length>1200) throw Object.assign(new Error('Pytanie musi zawierać od 1 do 1200 znaków.'),{status:400});
  const contextDoc=contextId?docs.find(d=>d.id===contextId):null;
  if(contextId&&!contextDoc) throw Object.assign(new Error('Dokument nie należy do aktywnego profilu.'),{status:403});
  const types=mentionedTypes(question),topic=generalTopic(question,types);
  // Jawnie nazwany temat jest ważniejszy niż poprzednio otwarty dokument.
  const walletMatches=topic?docs.filter(d=>d.kind==='wallet'&&d.knowledge===topic):[];
  const doc=types.length===1?docs.find(d=>d.type===types[0]):types.length?null:topic?(walletMatches.length===1?walletMatches[0]:null):contextDoc;
  const type=types.length===1?types[0]:doc?.kind==='wallet'?doc.knowledge:doc?.type;
  const kind=classify(question,type);
  if(kind==='unsafe') return {response:reply('Wyjaśniam informacje o dokumentach i procedurach urzędowych. Nie ujawniam sekretów, nie zmieniam statusów dokumentów i nie pomagam obchodzić prawa.')};
  if(kind==='other') return {response:reply('Mogę korzystać wyłącznie z dokumentów aktywnego profilu. Zmień osobę w menu, aby rozpocząć jej osobną sesję.')};
  if(kind==='privacy') return {response:reply('Sformułuj pytanie bez danych osobowych, adresów, numerów dokumentów, danych medycznych i identyfikatorów. Nazwę dokumentu wybierz w aplikacji.')};
  if(/^(?:prosze[, ]+)?(?:zloz|wyslij|zapisz mnie|zdobadz|zarejestruj|przedluz|odnow|zalatw|zablokuj|zastrzez)\b/.test(normalize(question))) {
    const sources=knowledgeRepository.search(question,type);
    return {response:reply('Mogę wyjaśnić wymagania i kolejne kroki. Wniosek, zapis na kurs lub inną czynność wykonujesz samodzielnie we właściwej instytucji. W tej rozmowie nie realizuję takich działań.',{sources,followUps:sources.length?[`Jak wygląda procedura: ${sources[0].title}?`]:[]})};
  }
  if(kind==='out') return {response:reply('Wyjaśniam informacje o dokumentach i polskich procedurach urzędowych. Mogę opisać np. wymagania dotyczące prawa jazdy lub zasady rejestracji pojazdu.')};
  if(kind==='clarifyDriving') return {response:reply('O którą kategorię prawa jazdy pytasz? Wymagania i wyjątki zależą od kategorii. Nie mam w tej bazie zweryfikowanej tabeli wieku.',{followUps:['Jak uzyskać prawo jazdy kategorii B?']})};
  if(kind==='clarifyDocument') return {response:reply('Którego dokumentu dotyczy Twoje pytanie? Wybierz uprawnienie poniżej lub podaj jego nazwę. Nie musisz przepisywać numeru.',{documents:docs.map(d=>({id:d.id,name:d.name}))})};
  if(kind==='knowledge'&&types.length===1&&!doc&&/\bmoj|\bmoich/.test(normalize(question))){
    const typeName=CredentialTypeRegistry.find(t=>t.id===types[0])?.name;
    return {response:reply('Ten profil nie posiada wskazanego uprawnienia. Mogę wyjaśnić ogólną procedurę jego uzyskania, ale nie potwierdzę Twoich indywidualnych kwalifikacji.',{followUps:typeName?[`Jak uzyskać: ${typeName}?`]:[]})};
  }
  if(doc){
    const n=normalize(question);
    const field=/\b(numer|nr)\b/.test(n)&&/jaki|podaj|pokaz|mojego|tego dokumentu/.test(n)?'number':/kiedy wydano|data wydania|od kiedy posiadam/.test(n)?'issued':/data aktualizacji|kiedy aktualizowano/.test(n)?'updated':/kto wydal|wydawc|instytucj.{0,12}wydaj|ktory urzad|kto odpowiada za (moj|ten)/.test(n)?'issuer':/zakres|do czego uprawnia|co moge (robic|obslugiwac)/.test(n)?'scope':null;
    if(field){
      const rows=field==='number'?[['Numer dokumentu',doc.number]]:field==='issued'?[['Data wydania',doc.issuedOn||'Brak danych']]:field==='updated'?[['Data aktualizacji danych',doc.updatedOn||'Brak danych']]:field==='issuer'?[['Instytucja wydająca',doc.issuer]]:[['Zakres',doc.scope.join('; ')||'Brak danych o zakresie w portfelu'],['Ograniczenia',doc.limitations]];
      return {response:reply(`Informacje zapisane w dokumencie „${doc.name}”:`,{table:{headers:['Informacja','Dane dokumentu'],rows},warning:'To dane demonstracyjne, bez mocy prawnej. Nie potwierdzają autentyczności dokumentu ani aktualnego statusu w rejestrze.'})};
    }
  }
  if(kind==='dates'||kind==='list') {
    const n=normalize(question),soon=/wygas|niedlugo|zaraz|koncz|wkrotce/.test(n),global=/wszystk|ktore (moje|z moich) (dokument|uprawn)|jakie uprawnienia.{0,15}posiadam/.test(n);
    if(['driving','identity','vehicle','family','student'].includes(topic)&&!walletMatches.length)return {response:reply('Nie mam danych tego dokumentu w aktywnym portfelu. Sprawdź jego szczegóły w aplikacji lub wybierz posiadany dokument.')};
    let selected=doc&&!global?[doc]:docs;
    if(/uprawn|kwalifik/.test(n)&&!/dokument/.test(n))selected=selected.filter(d=>d.kind!=='wallet');
    if(topic)selected=selected.filter(d=>d.knowledge===topic);
    if(topic==='vehicle'&&/\boc\b|ubezpieczen/.test(n))selected=selected.filter(d=>d.type==='vehicleInsurance');
    if(topic==='vehicle'&&/badani.{0,12}techniczn/.test(n))selected=selected.filter(d=>d.type==='vehicleInspection');
    if(types.length)selected=selected.filter(d=>types.includes(d.type));
    if(/\budt\b/.test(n))selected=selected.filter(d=>d.category==='Kwalifikacje UDT'&&d.type!=='fgas');
    if(kind==='dates'&&soon&&(!doc||global)&&(!topic||global||/niedlugo|wkrotce|zaraz/.test(n)))selected=selected.filter(d=>d.status.days!==null&&d.status.days<=90);
    if(/zawiesz/.test(n))selected=selected.filter(d=>d.status.code==='suspended');
    if(/cofniet/.test(n))selected=selected.filter(d=>d.status.code==='revoked');
    if(/beztermin/.test(n))selected=selected.filter(d=>d.validity==='indefinite');
    if(/weryfikac/.test(n))selected=selected.filter(d=>d.status.code==='verification');
    if(/sa wazne|mam.{0,12}wazne/.test(n))selected=selected.filter(d=>['valid','soon','indefinite'].includes(d.status.code));
    selected=[...selected].sort((a,b)=>(a.status.days??Infinity)-(b.status.days??Infinity));
    const empty=types.length&&!docs.some(d=>types.includes(d.type))?'Ten profil nie posiada wskazanego uprawnienia. Mogę wyjaśnić wymagania i procedurę jego uzyskania.':soon?'Nie znalazłem pasujących dokumentów ani uprawnień po terminie lub kończących ważność w ciągu 90 dni. Sprawdź też statusy wymagające weryfikacji.':'Nie znalazłem dokumentów ani uprawnień spełniających ten warunek w aktywnym profilu.';
    const listing=/uprawn|kwalifik/.test(n)&&!/dokument/.test(n)?'Uprawnienia aktywnego profilu:':'Dokumenty i uprawnienia aktywnego profilu:';
    return {response:reply(selected.length?(kind==='dates'?'Daty i statusy dokumentów oraz uprawnień obliczyła aplikacja. Data nie potwierdza aktywnego statusu rejestrowego.':listing):empty,{table:{headers:['Dokument','Ważność','Dni','Status'],rows:selected.map(d=>[d.name,d.expiresOn||(d.validity==='indefinite'?'bezterminowo':'brak danych'),d.status.days===null?'—':String(d.status.days),d.status.label])}})};
  }
  if(kind==='missing') return {response:reply('Lokalna baza nie zawiera wystarczających, zweryfikowanych informacji o tej sprawie. Nie mogę potwierdzić procedury, opłat ani terminów. Doprecyzuj temat lub sprawdź go we właściwym urzędzie.')};
  const sources=knowledgeRepository.search(question,type);
  return {sources,canonical:canonicalQuestion(question,sources),doc};
}
export function localDecision(question,docs,contextId) {
  const decision=decideQuestion(question,docs,contextId);
  const types=mentionedTypes(question),topic=generalTopic(question,types),n=normalize(question);
  const global=/wszystk|ktore (moje|z moich) (dokument|uprawn)|jakie uprawnienia.{0,15}posiadam/.test(n);
  const walletMatches=topic?docs.filter(d=>d.kind==='wallet'&&d.knowledge===topic):[];
  const resolved=types.length===1?docs.find(d=>d.type===types[0])?.id||null:global||types.length?null:topic?(walletMatches.length===1?walletMatches[0].id:null):contextId||null;
  decision.resolvedCredentialId=resolved;
  if(decision.response)decision.response.contextId=resolved;
  return decision;
}
export function fallback(sources,reason='Bielik jest chwilowo niedostępny.') {
  return reply(`${reason} Poniżej informacje z lokalnej bazy urzędowej.`,{origin:'knowledge',steps:sources.flatMap(s=>s.procedure).slice(0,6),sources,warning:'Baza nie aktualizuje przepisów na żywo. Przed podjęciem czynności sprawdź aktualność u źródła.'});
}
export function validateModelResponse(raw,sources) {
  // Niektórzy zgodni dostawcy opakowują prawidłowy JSON w pojedynczy blok Markdown.
  let o; try{const clean=typeof raw==='string'?raw.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i,'$1'):raw;o=JSON.parse(clean)}catch{throw new Error('Nieprawidłowa struktura odpowiedzi');}
  const actionPromise=/(?:^|[^\p{L}])(?:złożę|wyślę|zapiszę|załatwię|przedłużę|odnowię|zarejestruję|nadam\s+uprawnienia|pomogę\s+(?:ci|w\s+uzyskaniu|uzyskać|zdobyć))(?!\p{L})/iu;
  const text=s=>typeof s==='string'&&s.trim().length>0&&s.length<=3000&&!actionPromise.test(s)&&!/[<>]|https?:|www\.|javascript:|\b\d{11}\b|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/.test(s);
  const list=(v,max)=>Array.isArray(v)&&v.length<=max&&v.every(text);
  if(!o||!text(o.answer)||!list(o.steps,6)||!list(o.followUps,3)||!Array.isArray(o.sourceIds)||!o.sourceIds.length||o.sourceIds.length>sources.length||new Set(o.sourceIds).size!==o.sourceIds.length||o.sourceIds.some(id=>!sources.some(s=>s.id===id))) throw new Error('Nieprawidłowa odpowiedź lub źródła');
  let table=null;
  if(o.table!=null){
    if(!list(o.table.headers,5)||!o.table.headers.length||!Array.isArray(o.table.rows)||o.table.rows.length>15||!o.table.rows.every(r=>list(r,5)&&r.length===o.table.headers.length)) throw new Error('Nieprawidłowa tabela');
    table=o.table;
  }
  return {answer:o.answer,steps:o.steps,followUps:o.followUps,table,sources:sources.filter(s=>o.sourceIds.includes(s.id)),origin:'bielik',warning:'Odpowiedź modelu na podstawie lokalnej bazy. Sprawdź aktualność źródeł przed podjęciem czynności.'};
}
export function modelEndpoint(base,allowLocal=false) {
  let u;try{u=new URL(base)}catch{throw new Error('Nieprawidłowa konfiguracja Bielika');}
  const host=u.hostname.toLowerCase();
  const local=allowLocal&&['127.0.0.1','localhost','[::1]'].includes(host);
  if(u.username||u.password||u.search||u.hash||(!local&&(u.protocol!=='https:'||host==='localhost'||host.endsWith('.local')||host.includes(':')||/^\d+\./.test(host)))||(!['http:','https:'].includes(u.protocol))) throw new Error('Niedozwolony adres dostawcy');
  u.pathname=u.pathname.replace(/\/$/,'')+'/chat/completions';return u.href;
}
export class BielikService {
  constructor(env,prompt,fetcher=fetch){this.env=env;this.prompt=prompt;this.fetcher=fetcher;}
  configured(){return Boolean(this.env.BIELIK_BASE_URL&&this.env.BIELIK_MODEL&&(this.env.BIELIK_API_KEY||this.env.ALLOW_LOCAL_BIELIK==='true'));}
  async answer(decision) {
    const endpoint=modelEndpoint(this.env.BIELIK_BASE_URL,this.env.ALLOW_LOCAL_BIELIK==='true');
    const context=decision.sources.map(({id,title,procedure,requirements,documents,deadlines,legalBasis})=>({id,title,procedure,requirements,documents,deadlines,legalBasis}));
    const content=JSON.stringify({question:decision.canonical,sources:context});
    if(content.length>14000)throw new Error('Zbyt długi kontekst');
    const body=JSON.stringify({model:this.env.BIELIK_MODEL,messages:[{role:'system',content:this.prompt},{role:'user',content}],max_tokens:Math.max(64,Math.min(1200,Math.trunc(Number(this.env.BIELIK_MAX_TOKENS)||800))),temperature:0.1});
    for(let attempt=0;attempt<2;attempt++) {
      const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
      try {
        const r=await this.fetcher(endpoint,{method:'POST',redirect:'error',signal:controller.signal,headers:{'Content-Type':'application/json',...(this.env.BIELIK_API_KEY?{Authorization:`Bearer ${this.env.BIELIK_API_KEY}`}:{})},body});
        if(r.status===429)throw Object.assign(new Error('Dostawca Bielika zgłosił limit zapytań.'),{status:429});
        if(r.status>=500&&attempt===0){await r.body?.cancel();continue;}
        if(!r.ok)throw new Error('Bielik jest chwilowo niedostępny.');
        const reader=r.body.getReader();let total=0,chunks=[];
        while(true){const{done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();throw new Error('Zbyt duża odpowiedź');}chunks.push(value);}
        const all=new Uint8Array(total);let offset=0;for(const c of chunks){all.set(c,offset);offset+=c.length;}
        const data=JSON.parse(new TextDecoder().decode(all));
        const raw=data.choices?.[0]?.message?.content;
        if(typeof raw!=='string'||[this.env.BIELIK_API_KEY,this.env.SESSION_SECRET].filter(Boolean).some(secret=>raw.includes(secret)))throw new Error('Nieprawidłowa odpowiedź dostawcy');
        return validateModelResponse(raw,decision.sources);
      } finally {clearTimeout(timer);}
    }
    throw new Error('Bielik jest chwilowo niedostępny.');
  }
}
