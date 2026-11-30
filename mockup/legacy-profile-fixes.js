/* Zachowane scenariusze: aktywny profil, bezpieczne dane i czynności wyłącznie pokazowe. */
(()=>{
 'use strict';
 const text=value=>String(value??'');
 const html=value=>esc(text(value));
 const demoNote='Tryb demonstracyjny. Potwierdzenie zmienia tylko stan tego pokazu; niczego nie wysyłamy do urzędu ani nie obciążamy rachunku.';
 let profilePromise=null;
 async function profile(){
   if(!profilePromise)profilePromise=fetch('legacy-profiles.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error();return r.json();}).then(all=>{if(!all[OS.id])throw new Error();return all[OS.id];}).catch(()=>{profilePromise=null;return null;});
   const p=await profilePromise;
   if(!p)await say('Nie udało się wczytać danych tego scenariusza. Dokumenty pozostają dostępne. Spróbuj ponownie.');
   return p;
 }
 const ownName=()=>OS.imie+' '+OS.nazwisko;
 const ownVehicle=()=>OS.docs.find(d=>d.id==='auto');
 const replacements=[['Marta Kowalska, WX 4521K',ownName()+', '+(ownVehicle()?.plate||'')],['Toyota Corolla, WX 4521K, OC Warta',OS.moje.pojazd+', '+OS.moje.oc],['Marta Kowalska',ownName()],['ABC 123456',OS.moje.nr_dowodu],['910714•••65',OS.moje.pesel.slice(0,6)+'•••'+OS.moje.pesel.slice(-2)],['ul. Kwiatowa 12, Warszawa',OS.moje.adres]].sort((a,b)=>b[0].length-a[0].length);
 const rewrite=value=>replacements.reduce((s,[from,to])=>s.replaceAll(from,text(to)),text(value));
 const rows=values=>(values||[]).map(([k,v])=>[html(rewrite(k)),html(rewrite(v))]);
 const simulatedTitle=value=>{
   const title=rewrite(value);
   return html(/wysłan|złożon|doręczon|zgłoszon|potwierdzon|zastrzeżon|unieważnion|odblokowan|ustawione|zapłacon/i.test(title)&&! /symulac/i.test(title)?title+' (symulacja)':title);
 };
 const originalInfo=info,originalConfirm=confirmCard;
 info=function(o){return originalInfo({...o,title:simulatedTitle(o.title),rows:rows(o.rows),body:rewrite(o.body),flag:rewrite(o.flag),note:rewrite(o.note),source:'Symulacja prototypu'+(o.source?' · '+html(o.source):'')});};
 confirmCard=function(o){return originalConfirm({...o,title:simulatedTitle(o.title),rows:rows(o.rows),body:rewrite(o.body),note:(o.note?rewrite(o.note)+'<br><br>':'')+demoNote,label:/^Symuluj/i.test(o.label||'')?o.label:'Potwierdź w pokazie',source:'Symulacja prototypu'+(o.source?' · '+html(o.source):'')});};
 const currency=value=>{const amount=typeof value==='number'?value:Number(text(value).replace(/[^\d,.-]/g,'').replace(',','.'));return Number.isFinite(amount)?new Intl.NumberFormat('pl-PL',{style:'currency',currency:'PLN'}).format(amount):text(value);};
 const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(text(value))?value.split('-').reverse().join('.'):text(value||'brak danych');
 const paid=new Set();
 function tileAction(t){
   const n=norm(t.h+' '+t.q);
   if(/punkt/.test(n))return S.punkty();
   if(/dowod.*waz|waznosc dowodu/.test(n))return S.renew();
   if(t.k==='letter')return S.letter();
   if(t.k==='pay')return S.pay();
   if(t.k==='oc')return S.oc();
   return info({icon:t.i||'doc',title:t.h,rows:[['Stan sprawy',t.d],['Informacja',t.s||'Brak dodatkowych danych w scenariuszu.']],note:'Ten pokaz nie składa wniosku. Aktualną procedurę sprawdź u właściwej instytucji.'});
 }
 S.todo=async()=>{
   await say('Twoje sprawy w tym pokazie:');
   for(const t of OS.tiles)await info({icon:t.i,title:t.h,rows:[['Termin / stan',t.d],['Opis',t.s||'']]});
   chips(OS.tiles.map(t=>({label:html(t.h),go:()=>tileAction(t)})));
 };
 const previousOpenTodo=openTodo;
 openTodo=function(){previousOpenTodo();$('#todo').querySelectorAll('[data-i]').forEach(button=>button.onclick=()=>{const t=OS.tiles[Number(button.dataset.i)];if(!t)return;closeTodo();setTimeout(()=>startTopic(t.q||t.h,()=>tileAction(t)),180);});};
 S.dowodWaz=async()=>{const d=OS.docs.find(d=>d.id==='dowod');if(d)await info({icon:'id',title:d.name,rows:d.rows});};
 S.punkty=async()=>{const p=await profile();if(!p)return;await info({icon:'clock',title:'Punkty karne (symulacja)',rows:[['Punkty',p.punkty.punkty],['Limit',p.punkty.limit],...(p.punkty.wykroczenia||[]).map(x=>[x.opis,`${x.punkty} pkt · ${x.data} · wygasają ${x.wygasaja}`])],note:'Dane pochodzą z profilu demonstracyjnego, nie z bieżącego odczytu CEPiK.'});};
 S.oc=async()=>{const d=ownVehicle();if(d)await info({icon:'car',title:d.name,rows:d.rows.filter(([k])=>/pojazd|oc|rejestr|badanie/i.test(k)),note:'To historyczne dane demonstracyjne. Termin potwierdź w swoim rzeczywistym dokumencie lub u ubezpieczyciela.'});};
 S.pay=async()=>{
   const p=await profile();if(!p)return;
   const amounts=[],seen=new Set();
   for(const a of [...(p.naleznosci||[]),...(p.mandaty||[])]){
     const key=currency(a.kwota)+'|'+date(a.termin);
     if(!seen.has(key)){seen.add(key);amounts.push({...a,key});}
   }
   if(!amounts.length){await say('Ten profil nie ma płatności w danych demonstracyjnych.');return;}
   for(const a of amounts){
     if(paid.has(a.key)){await info({icon:'check',title:'Płatność już zasymulowana',rows:[['Tytuł',a.tytul||a.opis],['Kwota',currency(a.kwota)]],note:'Ponowne obciążenie nie jest wykonywane.'});continue;}
     await confirmCard({icon:'coin',title:a.tytul||a.opis||'Płatność demonstracyjna',rows:[['Kwota',currency(a.kwota)],['Termin',date(a.termin)],['Odbiorca',a.wierzyciel||a.odbiorca||a.organ||'dane scenariusza']],label:'Symuluj płatność',then:()=>{if(paid.has(a.key))return;paid.add(a.key);return result({title:'Zasymulowano płatność',rows:[['Kwota',currency(a.kwota)],['Stan','Nie obciążono żadnego rachunku.']]});}});
   }
 };
 S.letter=async()=>{
   const p=await profile();if(!p)return;if(!p.skrzynka?.length)return say('Skrzynka tego profilu jest pusta.');
   for(const letter of p.skrzynka){
     await info({icon:'mail',title:letter.temat,rows:[['Nadawca',letter.od],['Doręczono',date(letter.doreczono)],['Termin',date(letter.termin)]],body:html(letter.tresc),note:'Treść przykładowego pisma. W tym pokazie nie wysyłamy odpowiedzi.'});
     chips([{label:'Przygotuj odpowiedź w pokazie',go:async()=>{
       await say('Wpisz przykładową odpowiedź bez danych osobowych lub wybierz wzór. Tekst pozostaje w tej sesji pokazu.');
       const draft=async body=>{pending=null;await confirmCard({icon:'mail',title:'Przykładowa odpowiedź na pismo',rows:[['Adresat',letter.od],['Sprawa',letter.temat],['Autor',ownName()]],body:html(text(body).slice(0,2000)),then:()=>result({title:'Przygotowano odpowiedź pokazową',rows:[['Stan','Odpowiedź nie została wysłana.'],['Załączniki','W prawdziwej usłudze dodaje je użytkownik.']]})});};
       chips([{label:'Użyj wzoru odpowiedzi',go:()=>draft('W odpowiedzi na otrzymane pismo przekazuję przykładowe wyjaśnienia. Przed rzeczywistym wysłaniem należy uzupełnić treść i wymagane załączniki.')},{label:'Anuluj',go:()=>{pending=null;}}]);pending=draft;
     }}]);
   }
 };
 S.kdr=async()=>{if(!OS.docs.some(d=>d.id==='kdr'))return say('Ten profil nie posiada Karty Dużej Rodziny.');const p=await profile();if(p)await info({icon:'doc',title:'Karta Dużej Rodziny – dane demonstracyjne',rows:p.partnerzy_kdr||[],note:'Zachowane przykłady z pierwotnego pokazu; aktualne zniżki sprawdź u partnera.'});};
 S.renew=async reason=>{
   const p=await profile();if(!p)return;
   await say('Pokażę przygotowanie przykładowego wniosku. Aktualne wymagania sprawdzisz w oficjalnej instrukcji; ten pokaz nie składa wniosku w urzędzie.');
   await confirmCard({icon:'id',title:'Przykładowy wniosek o dowód osobisty',rows:[['Wnioskodawca',ownName()],['Powód',reason==='utrata'?'utrata dowodu':'kończąca się ważność'],['Urząd',p.urzad],['Zdjęcie','wymaga przygotowania zgodnie z bieżącymi wymaganiami']],then:()=>result({title:'Przygotowano wniosek pokazowy',rows:[['Numer','DEMO-WNIOSEK-'+OS.id.toUpperCase()],['Stan','Nie wysłano do urzędu.']],note:'Aby rzeczywiście załatwić sprawę, skorzystaj z oficjalnej usługi lub właściwego urzędu.'})});
 };
 S.portfel=async()=>{await say('Pokażę kolejne kroki w razie utraty portfela. Wybierz dokumenty z tego profilu, które obejmuje przykład.');const options=[];if(OS.docs.some(d=>d.id==='dowod'))options.push('Dowód osobisty');if(OS.docs.some(d=>d.id==='pj'))options.push('Prawo jazdy');if(OS.docs.some(d=>d.id==='kdr'))options.push('Karta Dużej Rodziny');options.push('Karty płatnicze');multi(options,async selected=>{S.reszta={pj:selected.includes('Prawo jazdy'),kdr:selected.includes('Karta Dużej Rodziny'),cards:selected.includes('Karty płatnicze')};if(selected.includes('Dowód osobisty'))return S.zastrzez();await S.reszty();await S.koniec();});};
 S.reszty=async()=>{const r=S.reszta||{};S.reszta=null;if(r.pj)await say('W przypadku utraty prawa jazdy sprawdź aktualną procedurę uzyskania wtórnika we właściwym urzędzie.');if(r.kdr)await say('Warunki uzyskania duplikatu Karty Dużej Rodziny potwierdź w gminie.');if(r.cards)await S.cards();};
 S.koniec=async()=>{await say('Zakończono ten etap pokazu. Żadna czynność nie została przekazana do rejestru.');const next=[{label:'Przykładowy wniosek o nowy dowód',go:()=>S.renew('utrata')}];if(!OFF.uniew)next.push({label:'Pokaż zastrzeżenie PESEL',go:()=>S.pesel()},{label:'Pokaż unieważnienie dowodu',go:S.uniewaznij});if(OFF.zab||OFF.zastrz)next.push({label:'Pokaż odblokowanie dowodu',go:S.znaleziony});next.push({label:'Wróć do rozmowy'});chips(next);};
 S.koniec2=async()=>say('Zmiana została pokazana wyłącznie w tej sesji. Aby podjąć rzeczywistą czynność, skorzystaj z oficjalnej usługi.');
 S.zastrzez=async()=>{await confirmCard({icon:'shield',title:'Zastrzeżenie i blokada dowodu',rows:[['Dowód',OS.moje.nr_dowodu],['Zmiana','przykładowe zastrzeżenie i blokada']],then:async()=>{OFF.zastrz=true;OFF.zab=true;await result({title:'Dowód zastrzeżony i zablokowany',rows:[['Stan pokazu','zastrzeżony i zablokowany']]});await S.reszty();await S.koniec();}});};
 S.uniewaznij=async()=>confirmCard({icon:'shield',title:'Unieważnienie dowodu',rows:[['Dowód',OS.moje.nr_dowodu]],then:async()=>{OFF.uniew=true;OFF.zab=false;await result({title:'Dowód unieważniony',rows:[['Stan pokazu','unieważniony']]});await S.koniec();}});
 S.znaleziony=async()=>{if(OFF.uniew)return say('W pokazie dokument został unieważniony. Pokaż przykładowy wniosek o nowy dowód; ta czynność nie przywraca autentycznego dokumentu.');if(!OFF.zab&&!OFF.zastrz)return say('W tej sesji nie zasymulowano zastrzeżenia ani blokady dowodu.');await confirmCard({icon:'shield',title:'Odblokowanie dowodu',rows:[['Dowód',OS.moje.nr_dowodu]],then:()=>{OFF.zastrz=false;OFF.zab=false;return result({title:'Dowód odblokowany',rows:[['Stan pokazu','odblokowany']]});}});};
 S.pesel=async next=>{await confirmCard({icon:'shield',title:'Zastrzeżenie numeru PESEL',rows:[['PESEL',OS.moje.pesel.slice(0,6)+'•••'+OS.moje.pesel.slice(-2)]],then:async()=>{OFF.pesel=true;await result({title:'PESEL zastrzeżony',rows:[['Stan pokazu','zastrzeżony']]});if(typeof next==='function')await next();}});};
 S.odblokujPesel=async()=>confirmCard({icon:'shield',title:'Przykładowe cofnięcie zastrzeżenia PESEL',rows:[['PESEL',OS.moje.pesel.slice(0,6)+'•••'+OS.moje.pesel.slice(-2)],['Status rzeczywistego rejestru','nie jest sprawdzany']],then:()=>{OFF.pesel=false;return result({title:'Pokazano cofnięcie zastrzeżenia PESEL',rows:[['Stan pokazu','zastrzeżenie cofnięte']]});}});
 S.stl2=async()=>{
   await say('W tym pokazie możesz przyjąć dane z drugiego urządzenia. Zamknięcie znaku anuluje dalsze przygotowanie oświadczenia.');
   const transfer=await przyjmijFlow({cel:'mstluczka'});
   if(!transfer?.ok||!transfer.wynik)return say('Anulowano przyjmowanie danych. Nie przygotowano oświadczenia.');
   const partner=transfer.wynik,other=partner.imie_nazwisko||'drugi uczestnik pokazu';
   await info({icon:'car',title:'Uczestnicy przykładowego zdarzenia',rows:[['Ty',ownName()+', '+OS.moje.pojazd],['Drugi kierowca',other],['Pojazd drugiej strony',partner.dane?.Pojazd||'nie przekazano']],note:'Przekazane dane demonstracyjne, bez odczytu rejestrów państwowych.'});
   chips([{label:'Drugi kierowca',go:()=>S.stl3(other,true)},{label:'Ja',go:()=>S.stl3(ownName()+', '+ownVehicle()?.plate,false)},{label:'Brak zgodności',go:()=>say('Ten pokaz nie rozstrzyga odpowiedzialności. Nie przygotowano wspólnego oświadczenia.')}]);
 };
 S.stl3=async(sprawca,poszkodowany)=>{
   await say('Wybierz przykładowy opis lub wpisz go własnymi słowami, bez danych osobowych.');
   const finish=async description=>{
     pending=null;
     await confirmCard({icon:'doc',title:'Przykładowe oświadczenie o zdarzeniu',rows:[['Data',today()+', '+now()],['Wskazany sprawca',sprawca],['Okoliczności',text(description).slice(0,600)]],then:()=>result({title:'Przygotowano oświadczenie pokazowe',rows:[['Numer','DEMO-STLUCZKA'],['Stan','Nie wysłano do żadnego ubezpieczyciela.']],note:poszkodowany?'Rzeczywiste zgłoszenie szkody wymaga kontaktu z właściwym ubezpieczycielem.':'Wynik tego pokazu nie określa odpowiedzialności prawnej.'})});
   };
   chips(['Cofanie z miejsca parkingowego','Niezachowanie odstępu','Wymuszenie pierwszeństwa'].map(label=>({label,go:()=>finish(label)})));pending=finish;
 };
 S.auto=async()=>{await say('Pokażę przykładową historię pojazdu przed zakupem. W tym pokazie nie odczytujemy rzeczywistego dokumentu i nie sprawdzamy CEPiK ani UFG.');chips([{label:'Pokaż przykładowy odczyt dokumentu',go:S.auto2}]);};
 S.autoNr=async()=>S.auto();
 S.auto2=async()=>{
   pending=null;
   if(typeof WR!=='undefined'&&WR)WR.credentialId=null;
   window.syncAdvisorContext?.();
   await info({icon:'car',title:'Volkswagen Golf – przykład przed zakupem',rows:[['Identyfikator przykładu','DEMO-AUTO'],['Historia','3 właścicieli – dane przykładowe'],['Wskazania licznika','112 300 km, następnie 87 400 km – scenariusz rozbieżności'],['OC i badanie','nie sprawdzono w rzeczywistych rejestrach']],flag:'W przykładzie występuje spadek przebiegu. Taka rozbieżność wymaga wyjaśnienia przed zakupem.',note:'Ten ekran prezentuje sposób analizy. Nie jest raportem historii konkretnego pojazdu.'});
   chips([{label:'Pokaż przykładową umowę',go:()=>confirmCard({icon:'doc',title:'Przykładowa umowa kupna pojazdu',rows:[['Pojazd','DEMO-AUTO'],['Kupujący',ownName()],['Sprzedający','przykładowy sprzedający'],['Cena','62 000 zł – wartość przykładowa']],then:()=>result({title:'Przygotowano umowę pokazową',rows:[['Stan','Umowa nie została podpisana ani wysłana.']]})})}]);
 };
 S.sms2=async()=>{await info({icon:'alert',tone:'warn',title:'Przykład podejrzanej wiadomości',rows:[['Wzorzec','żądanie dopłaty i link podszywający się pod przewoźnika']],note:'Analiza pokazowa. Nie sprawdzono domeny na żywo ani w aktualnej liście ostrzeżeń CERT.'});chips([{label:'Pokaż zgłoszenie w tym pokazie',go:S.cert},{label:'Wróć do rozmowy'}]);};
 S.cert=async()=>confirmCard({icon:'shield',title:'Przykładowe zgłoszenie podejrzanej wiadomości',rows:[['Kategoria','podejrzana wiadomość'],['Adresat','CERT Polska – wyłącznie przykład']],then:()=>result({title:'Przygotowano zgłoszenie pokazowe',rows:[['Stan','Nic nie wysłano do CERT Polska.']],note:'Rzeczywiste sposoby zgłaszania sprawdź w oficjalnym serwisie CERT Polska.'})});
 S.dz2=async name=>{
   const raw=text(name).trim();if(!/^[\p{L}][\p{L} '-]{0,59}$/u.test(raw))return say('Wpisz przykładowe imię, bez znaczników, cyfr ani innych danych.');
   const p=await profile();if(!p)return;
   if(!p.drugi_rodzic)return say('Ten profil nie zawiera danych rodziny potrzebnych do scenariusza zgłoszenia dziecka. Wybierz inny profil pokazowy.');
   const fullName=raw.charAt(0).toUpperCase()+raw.slice(1)+' '+p.nazwisko_dziecka[/a$/i.test(raw)?0:1];
   await confirmCard({icon:'baby',title:'Przykładowe zgłoszenie urodzenia',rows:[['Dziecko',fullName],['Wnioskodawca',ownName()],['Miejsce',p.szpital],['Drugi rodzic',p.drugi_rodzic],['Urząd',p.usc]],then:async()=>{
     await result({title:'Przygotowano zgłoszenie pokazowe',rows:[['Stan','Nie wysłano zgłoszenia do USC.']],note:'Nie nadano numeru PESEL i nie utworzono aktu urodzenia.'});
     chips([{label:'Pokaż wniosek o świadczenie 800+',go:()=>confirmCard({icon:'coin',title:'Przykładowy wniosek o świadczenie rodzinne',rows:[['Dziecko',fullName],['Program','800+ – dane pokazowe'],['Rachunek z profilu',p.konto]],note:'Uprawnienie do świadczenia i komplet załączników wymagają rzeczywistej weryfikacji.',then:()=>result({title:'Przygotowano wniosek pokazowy',rows:[['Stan','Nie wysłano wniosku do ZUS.']]})})},{label:'Pokaż wniosek o Kartę Dużej Rodziny',go:()=>confirmCard({icon:'doc',title:'Przykładowy wniosek o Kartę Dużej Rodziny',rows:[['Dla',fullName],['Wnioskodawca',ownName()],['Urząd',p.urzad]],note:'Warunki przyznania karty ustala właściwy organ, a nie ten pokaz.',then:()=>result({title:'Przygotowano wniosek pokazowy',rows:[['Stan','Nie wysłano wniosku do gminy.']]})})}]);
   }});
 };
 S.dziecko=async()=>{await say('Pokażę przygotowanie przykładowego zgłoszenia urodzenia. Wybierz fikcyjne imię lub wpisz je poniżej.');chips([{label:'Helena',go:()=>S.dz2('Helena')},{label:'Ignacy',go:()=>S.dz2('Ignacy')},{label:'Wpiszę imię',go:()=>{pending=S.dz2;input.focus();}}]);pending=S.dz2;};
 const bielikRoute=route;
 route=async question=>{
   if(pending){const next=pending;pending=null;return next(text(question));}
   // Wpisanie pytania do doradcy nie uruchamia formularza ani zmiany dokumentu.
   return bielikRoute(question);
 };
 $('#mailBtn').onclick=()=>startTopic('Co mam w skrzynce?',()=>S.letter());
 $('#cam').onclick=()=>startTopic('Przykładowy odczyt dokumentu pojazdu',()=>S.auto2());
})();
