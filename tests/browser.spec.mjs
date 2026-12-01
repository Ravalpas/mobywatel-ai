import {test,expect} from '@playwright/test';
const open=async(page,owner='marta')=>{await page.goto('/aplikacja?osoba='+owner);await expect(page.locator('#credentials-launch .count')).toHaveText(/^\d+$/);};
// Reuse signed public-demo sessions in browser fixtures. Issuing, expiry and tampering
// are tested separately against the real API; UI tests do not exhaust its session quota.
const sessions=new Map();

test('termin dowodu Ewy jest zgodny w sprawach i odpowiedzi doradcy, a wynik otwiera dowód',async({page})=>{
 let challenges=0;await page.route('https://challenges.cloudflare.com/**',r=>{challenges++;return r.abort();});
 const loaded=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/credentials');await open(page,'ewa');
 const data=await(await loaded).json(),identity=data.walletDocuments.find(d=>d.type==='identity');
 const label=await page.evaluate(n=>WalletDates.relative(n),identity.status.days);
 await page.locator('#tiles .rsum').click();await expect(page.locator('#todo .tl')).toContainText('05.12.2026, '+label);
 await expect(page.locator('#todo .tl')).not.toContainText('za 48 dni');await page.locator('#todoClose').click();
 await page.locator('#prompt').fill('Które moje dokumenty niedługo wygasną?');await page.locator('#composer').press('Enter');
 const row=page.locator('.c-answer tbody tr').filter({hasText:'Dowód osobisty'});await expect(row).toContainText(identity.expiresOn);await expect(row.locator('td').nth(2)).toHaveText(String(identity.status.days));
 await row.getByRole('button',{name:'Dowód osobisty',exact:true}).click();await expect(page.locator('#detail')).toHaveClass(/on/);await expect(page.locator('#detail .nav')).toContainText('mDowód');
 expect(challenges).toBe(0);
});
test('pusta lista wygasających uprawnień nie pokazuje pustej tabeli',async({page})=>{
 await open(page,'ewa');await page.locator('#prompt').fill('Które moje uprawnienia niedługo wygasną?');await page.locator('#composer').press('Enter');
 await expect(page.locator('.c-answer')).toContainText('Nie znalazłem');await expect(page.locator('.c-answer table')).toHaveCount(0);
});
test.beforeEach(async({page},testInfo)=>{
 // These interaction tests return a local answer before any model verification.
 if(['zamknięcie czatu podczas odpowiedzi pozostawia użytkownika na pulpicie','awaria odpowiedzi ma działające ponowienie bez utraty pytania','kolejne pytanie podczas oczekiwania pozostaje w polu wiadomości'].includes(testInfo.title))
  await page.route('**/api/assistant/prepare',route=>route.fulfill({json:{verificationRequired:false}}));
 await page.route('**/api/session',async route=>{
  const owner=route.request().postDataJSON().owner;
  if(sessions.has(owner))return route.fulfill({json:sessions.get(owner)});
  const response=await route.fetch();if(response.ok())sessions.set(owner,await response.json());
  return route.fulfill({response});
 });
});
for(const view of ['stos','karuzela','pion','lista','siatka'])test(`odstęp pod dokumentami: ${view}, przypięcia i zmiana rozmiaru`,async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page,'jan');await page.locator('#title').click();await page.locator(`[data-k="${view}"]`).click();
 const gap=()=>page.evaluate(view=>{
  const docs=view==='stos'?[...document.querySelectorAll('#stack .card')]:view==='lista'?[...document.querySelectorAll('#alt .strip')]:[document.querySelector(view==='siatka'?'#alt .grid':'#cstat')];
  return document.querySelector('#credentials-launch').getBoundingClientRect().top-Math.max(...docs.map(el=>el.getBoundingClientRect().bottom));
 },view);
 await expect.poll(gap).toBeGreaterThanOrEqual(12);await expect.poll(gap).toBeLessThanOrEqual(18);
 await page.locator('#credentials-launch').click();await page.locator('[data-id="jan-diagnostician"]').click();await page.locator('#c-pin').click();await page.locator('#credentials-close').click();
 for(const [width,height] of [[390,844],[320,568],[568,320],[1280,720],[1920,1080]]){
  await page.setViewportSize({width,height});await expect.poll(gap).toBeGreaterThanOrEqual(12);await expect.poll(gap).toBeLessThanOrEqual(18);
  await page.locator('#credentials-launch').scrollIntoViewIfNeeded();await expect(page.locator('#credentials-launch')).toBeInViewport();
  expect(await page.locator('#home-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  if(view==='lista')expect(await page.locator('#alt .strip[data-id="auto"]').evaluate(el=>{
   const title=el.querySelector('.st b'),pill=el.querySelector('.pill');return title.scrollWidth<=title.clientWidth+1&&(!pill||pill.getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom);
  })).toBe(true);
  await page.locator('.c-pinned button').scrollIntoViewIfNeeded();await expect(page.locator('.c-pinned button')).toBeInViewport();
 }
 await page.locator('.c-pinned button').click();await page.locator('#c-pin').click();await page.locator('#credentials-close').click();await expect.poll(gap).toBeGreaterThanOrEqual(12);await expect.poll(gap).toBeLessThanOrEqual(18);
});
for(const [width,height] of [[320,568],[360,640],[430,932],[568,320],[844,390],[1280,720],[1920,1080],[2560,1440]])test(`skalowanie ${width}×${height}: pulpit, dokument i rozmowa`,async({page})=>{
 await page.setViewportSize({width,height});await open(page);
 const accessible=async selector=>{
  await page.locator(selector).scrollIntoViewIfNeeded();
  expect(await page.locator(selector).evaluate(el=>{
   const r=el.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return r.x>=0&&r.right<=innerWidth+1&&r.y>=0&&r.bottom<=innerHeight+1&&(at===el||el.contains(at));
  })).toBe(true);
  if(selector==='#credentials-launch')expect(await page.locator(selector).evaluate(el=>{
   const r=el.getBoundingClientRect();return r.top>=document.querySelector('#top').getBoundingClientRect().bottom+4&&r.bottom<=document.querySelector('#composer').getBoundingClientRect().top;
  })).toBe(true);
 };
 expect(await page.locator('#title').evaluate(el=>el.getBoundingClientRect().right<=document.querySelector('#qrBtn').getBoundingClientRect().left-2)).toBe(true);
 await accessible('#credentials-launch');await page.locator('#credentials-launch').click();await expect(page.locator('.c-card')).toHaveCount(5);
 expect(await page.locator('#credentials-panel .body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await page.locator('[data-id="marta-forklift"]').click();await page.locator('#c-knowledge .c-procedure').waitFor();await page.locator('.c-fields').scrollIntoViewIfNeeded();
 expect(await page.locator('#credentials-panel .body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);await accessible('#credentials-close');await page.locator('#credentials-close').click();
 await page.locator('#prompt').fill('Jakie uprawnienia obecnie posiadam?');await page.locator('#composer').press('Enter');await expect(page.locator('.c-answer')).toBeVisible();await accessible('#advisor-close');await accessible('#prompt');await page.locator('#advisor-close').click();
 await accessible('#credentials-launch');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('wejście do aplikacji wymaga świadomego wyboru jednego z czterech profili',async({page})=>{
 const sessionCalls=[];page.on('request',r=>{if(new URL(r.url()).pathname==='/api/session')sessionCalls.push(r);});
 await page.addInitScript(()=>localStorage.setItem('mobOsoba','ewa'));
 await page.goto('/aplikacja');await expect(page.locator('#profile-heading')).toHaveText('Wybierz osobę');
 await expect(page.locator('[data-profile]')).toHaveCount(4);await expect(page.locator('#credentials-launch')).toBeHidden();
 expect(sessionCalls).toHaveLength(0);
 for(const [owner,count] of [['marta',5],['jan',7],['ewa',5],['kacper',5]]){
  if(owner!=='marta')await page.goto('/aplikacja');
  await page.locator(`[data-profile="${owner}"]`).click();await expect(page).toHaveURL(new RegExp('osoba='+owner));
  await expect(page.locator('#credentials-launch .count')).toHaveText(String(count));await expect(page.locator('#profile-picker')).toHaveCount(0);
  await page.locator('#credentials-launch').click();await expect(page.locator('.c-card')).toHaveCount(count);await page.locator('#credentials-close').click();
 }
 await page.reload();await expect(page.locator('#profile-picker')).toHaveCount(0);await expect(page.locator('#credentials-launch .count')).toHaveText('5');
 for(const owner of ['nieistniejacy','__proto__','constructor']){await page.goto('/aplikacja?osoba='+owner);await expect(page.locator('#profile-heading')).toBeVisible();}
});
test('wybranie domyślnej Marty z ekranu startowego również otwiera jej profil',async({page})=>{
 await page.goto('/aplikacja');await page.locator('[data-profile="marta"]').click();await expect(page).toHaveURL(/osoba=marta/);await expect(page.locator('#credentials-launch .count')).toHaveText('5');
});
test('broń u Ewy i dron u Kacpra są dostępne z wyboru osoby i mają własne szczegóły',async({page})=>{
 await page.setViewportSize({width:320,height:568});
 await page.goto('/aplikacja');await expect(page.locator('[data-profile="ewa"]')).toContainText('broń');await expect(page.locator('[data-profile="kacper"]')).toContainText('drona');
 await page.locator('[data-profile="ewa"]').click();await expect(page.locator('#credentials-launch .count')).toHaveText('5');await page.locator('#credentials-launch').click();await page.locator('#c-search').fill('broń');
 await expect(page.locator('.c-card')).toHaveCount(1);await page.locator('[data-id="ewa-gun"]').click();await expect(page.locator('.c-hero')).toContainText('Legitymacja posiadacza broni');await expect(page.locator('.c-fields')).toContainText('łowiecki');await expect(page.locator('.c-fields')).toContainText('Bezterminowo');
 await page.locator('#c-knowledge .c-sources').waitFor();expect(await page.locator('#credentials-panel .body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await page.setViewportSize({width:568,height:320});await page.goto('/aplikacja');await page.locator('[data-profile="kacper"]').click();await expect(page.locator('#credentials-launch .count')).toHaveText('5');
 await page.locator('#credentials-launch').click();await page.locator('#c-search').fill('dron');await expect(page.locator('.c-card')).toHaveCount(1);await page.locator('[data-id="kacper-drone"]').click();await expect(page.locator('.c-fields')).toContainText('A1/A3');await expect(page.locator('.c-hero')).toContainText('Kacper Zieliński');
});
test('niski ekran pozwala przewinąć dokumenty we wszystkich pięciu układach i obrócić telefon',async({page})=>{
 await page.setViewportSize({width:568,height:320});await open(page);
 for(const layout of ['lista','siatka','karuzela','pion','stos']){
  await page.locator('#title').click();await page.locator(`[data-k="${layout}"]`).click();await expect(page.locator('#app')).toHaveAttribute('data-v',layout);
  const document=layout==='stos'?page.locator('#stack .card').last():layout==='lista'?page.locator('#alt .strip').last():layout==='siatka'?page.locator('#alt .gitem').last():layout==='karuzela'?page.locator('#alt .ccard').first():page.locator('#alt .vcard').first();
  await document.click();await expect(page.locator('#detail')).toHaveClass(/on/);await page.locator('#detail .back').click();
  expect(await page.locator('#home-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 }
 await page.setViewportSize({width:390,height:844});await expect(page.locator('#credentials-launch')).toBeInViewport();await page.locator('#credentials-launch').click();await expect(page.locator('.c-card')).toHaveCount(5);
});
test('doradca ma jedno wejście na pulpicie i nie pojawia się na kartach ani w powiadomieniach',async({page})=>{
 await open(page);await expect(page.locator('#prompt')).toHaveAttribute('placeholder','Zapytaj wirtualnego doradcę');
 await expect(page.locator('#app')).not.toContainText(/prototyp konkursowy/i);await expect(page.locator('#advisor-close')).toBeHidden();
 await page.locator('#credentials-launch').click();await expect(page.locator('#credentials-panel')).not.toContainText(/bielik|do sprawdzenia/i);await expect(page.getByLabel('Ważność i status')).toBeVisible();
 await page.locator('[data-id="marta-g1"]').click();await expect(page.locator('#c-knowledge .c-procedure')).toBeVisible();await expect(page.locator('#credentials-panel')).not.toContainText(/bielik/i);
 await page.locator('#credentials-close').click();await page.locator('#bellBtn').click();await expect(page.locator('.c-notification')).toHaveCount(3);
 await expect(page.locator('#credentials-panel')).not.toContainText(/bielik/i);await expect(page.locator('[data-ask]')).toHaveCount(0);
 expect(await page.locator('#credentials-panel').evaluate(panel=>{const nav=panel.querySelector('.nav').getBoundingClientRect(),body=panel.querySelector('.body').getBoundingClientRect();return body.y>=nav.bottom-1;})).toBe(true);
});
test('rozmowa wyjaśnia rolę doradcy i ma widoczne zamknięcie',async({page})=>{
 await open(page);await page.locator('#prompt').click();await expect(page.locator('.c-advisor-welcome')).toContainText('Wyjaśniam wymagania, terminy i procedury');
 await expect(page.locator('.c-advisor-welcome')).toContainText('realizujesz samodzielnie');await expect(page.getByRole('button',{name:'Zamknij czat'})).toBeVisible();
 await page.getByRole('button',{name:'Zamknij czat'}).click();await expect(page.locator('#app')).not.toHaveClass(/chatting/);await expect(page.locator('#homeBtn')).toBeFocused();
 await expect(page.locator('#chat')).toHaveJSProperty('inert',true);await expect(page.locator('#credentials-launch')).toBeVisible();
});
test('zamknięcie czatu podczas odpowiedzi pozostawia użytkownika na pulpicie',async({page})=>{
 let release;const gate=new Promise(r=>release=r);await page.route('**/api/assistant',async route=>{await gate;await route.fulfill({json:{answer:'Odpowiedź po zamknięciu',origin:'local',sources:[]}});});
 await open(page);await page.locator('#prompt').fill('Jak zarejestrować pojazd?');await page.locator('#composer').press('Enter');await expect(page.locator('.typing')).toBeVisible();
 await page.locator('#advisor-close').click();await expect(page.locator('#app')).not.toHaveClass(/chatting/);release();await expect(page.locator('.c-answer')).toHaveCount(1);
 await expect(page.locator('#app')).not.toHaveClass(/chatting/);await expect(page.locator('#credentials-launch')).toBeVisible();
});
test('wpisane polecenie wykonania formalności nie uruchamia scenariusza za użytkownika',async({page})=>{
 await open(page);await page.locator('#prompt').fill('Zapisz mnie na kurs prawa jazdy');await page.locator('#composer').press('Enter');
 await expect(page.locator('.c-answer')).toContainText('wykonujesz samodzielnie');await expect(page.locator('.ui')).toHaveCount(0);await expect(page.locator('.advisor-title')).toHaveText('Doradca Bielik');
});
test('przykładowy odczyt pojazdu jest osobną czynnością aplikacji i nie przechodzi do nowego pytania',async({page})=>{
 await open(page);await page.locator('#prompt').click();await page.getByRole('button',{name:'Przykładowy odczyt dokumentu pojazdu',exact:true}).click();
 await expect(page.locator('.advisor-title')).toHaveText('Szczegóły sprawy');await expect(page.locator('.ui')).toContainText('Nie jest raportem historii konkretnego pojazdu');await expect(page.locator('.ui')).not.toContainText('Bielik');
 await page.locator('#advisor-close').click();await page.locator('#prompt').fill('Jakie uprawnienia obecnie posiadam?');await page.locator('#composer').press('Enter');
 await expect(page.locator('.advisor-title')).toHaveText('Doradca Bielik');await expect(page.locator('#chat .ui')).toHaveCount(0);await expect(page.locator('.c-answer')).toBeVisible();
});
test('rama telefonu pozostaje wyśrodkowana po fokusie, przewijaniu i zmianie widoku',async({page})=>{
 await open(page);
 const centered=async()=>{const rect=await page.locator('#app').boundingBox();expect(Math.abs(rect.x+rect.width/2-page.viewportSize().width/2)).toBeLessThan(1);expect(await page.evaluate(()=>window.scrollX)).toBe(0);};
 for(const [width,height] of [[1440,1000],[1280,720],[768,1024]]){
  await page.setViewportSize({width,height});await centered();await page.locator('#credentials-launch').click();await page.locator('#c-search').fill('G1');await centered();
  await page.locator('[data-id="marta-g1"]').click();await page.locator('.c-fields').scrollIntoViewIfNeeded();await centered();await page.locator('#credentials-close').click();await centered();
  await page.locator('#prompt').fill('Jakie uprawnienia obecnie posiadam?');await page.locator('#composer').press('Enter');await expect(page.locator('.c-answer').last()).toBeVisible();await page.locator('#histBtn').click();await centered();await page.locator('#advisor-close').click();await centered();
 }
});
for(const[owner,count]of [['marta',5],['jan',7],['ewa',5],['kacper',5]])test(`profil ${owner}: wszystkie karty i szczegóły`,async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page,owner);await page.locator('#credentials-launch').click();await expect(page.locator('.c-card')).toHaveCount(count);
 const ids=await page.locator('.c-card').evaluateAll(cards=>cards.map(c=>c.dataset.id));
 for(const id of ids){await page.locator(`[data-id="${id}"]`).click();await expect(page.locator('.c-hero')).toBeVisible();await expect(page.locator('.c-fields')).toContainText('DEMO-');await expect(page.locator('#c-knowledge .c-sources')).toBeVisible();await expect(page.locator('.c-fields')).toContainText('Status rejestrowy');await page.locator('#credentials-back').click();}
 expect(errors).toEqual([]);
});
test('wyszukiwanie, kategorie, sortowanie i brak wyników',async({page})=>{await open(page);await page.locator('#credentials-launch').click();await page.locator('#c-search').fill('SWIADECTWO');await expect(page.locator('.c-card')).toHaveCount(2);await page.locator('#c-search').fill('xyz nie istnieje');await expect(page.locator('.c-empty')).toContainText('Brak wyników');await page.locator('#c-search').fill('');await page.locator('#c-category').selectOption({label:'Energetyka'});await expect(page.locator('.c-card')).toHaveCount(2);await page.locator('#c-sort').selectOption('expiry');await expect(page.locator('.c-card').first()).toContainText('G2');});
test('przypięcie dokumentu i nowa sesja',async({page})=>{await open(page);await page.locator('#credentials-launch').click();await page.locator('[data-id="marta-g1"]').click();await page.locator('#c-pin').click();await expect(page.locator('#c-pin')).toHaveAttribute('aria-pressed','true');await page.locator('#credentials-close').click();await expect(page.locator('.c-pinned button')).toHaveCount(1);await page.locator('.c-pinned button').click();await expect(page.locator('.c-hero')).toContainText('G1');await page.reload();await expect(page.locator('.c-pinned button')).toHaveCount(0);});
test('powiadomienia są uporządkowane, odczyt działa i prowadzą do szczegółów',async({page})=>{await open(page);await page.locator('#bellBtn').click();await expect(page.locator('.c-notification')).toHaveCount(3);await expect(page.locator('.c-notification').first()).toContainText('G2');await page.locator('[data-read]').first().click();await expect(page.locator('[data-read]').first()).toBeDisabled();await page.locator('[data-detail]').first().click();await expect(page.locator('.c-hero')).toContainText('G2');});
test('pytanie o terminy działa z jednego wejścia na ekranie głównym',async({page})=>{await open(page);await page.locator('#prompt').fill('Które moje dokumenty niedługo wygasną?');await page.locator('#composer').press('Enter');await expect(page.locator('.c-answer')).toContainText('Informacja aplikacji');await expect(page.locator('.c-answer table tbody tr')).toHaveCount(4);await expect(page.locator('.c-answer')).toContainText('G2');});
test('szczegóły zawierają procedurę i źródła bez uruchamiania doradcy',async({page})=>{await open(page,'jan');await page.locator('#credentials-launch').click();await page.locator('[data-id="jan-crane"]').click();await expect(page.locator('#c-knowledge')).toContainText('3 miesiące');await page.locator('#c-knowledge .c-sources summary').click();await expect(page.locator('#c-knowledge .c-source a')).toHaveAttribute('href',/udt.gov.pl/);await expect(page.locator('#c-ask,#c-renew,#c-requirements')).toHaveCount(0);await expect(page.locator('#app')).not.toHaveClass(/chatting/);});
test('zmiana osoby przez oryginalne menu usuwa poprzedni kontekst i historię',async({page})=>{await open(page);await page.locator('#prompt').fill('Które moje dokumenty niedługo wygasną?');await page.locator('#composer').press('Enter');await expect(page.locator('.c-answer')).toBeVisible();await page.locator('#homeBtn').click();await page.locator('#title').click();await page.locator('[data-o="kacper"]').click();await expect(page).toHaveURL(/osoba=kacper/);await expect(page.locator('#credentials-launch .count')).toHaveText('5');await expect(page.locator('.c-answer')).toHaveCount(0);await page.locator('#credentials-launch').click();await expect(page.locator('.c-card')).toHaveCount(5);await expect(page.locator('#c-results')).toContainText('Patent');await expect(page.locator('#c-results')).not.toContainText('G1');});
test('klawiatura: pułapka fokusu i Escape',async({page})=>{await open(page);await page.locator('#credentials-launch').click();await expect(page.locator('#credentials-back')).toBeFocused();await page.keyboard.press('Shift+Tab');await expect(page.locator('.c-card').last()).toBeFocused();await page.keyboard.press('Tab');await expect(page.locator('#credentials-back')).toBeFocused();await page.keyboard.press('Escape');await expect(page.locator('#credentials-panel')).not.toHaveClass(/on/);await expect(page.locator('#credentials-launch')).toBeFocused();});
test('telefony, tablet i komputer: moduł nie wychodzi poza ekran',async({page},testInfo)=>{await open(page);for(const[width,height]of [[320,568],[390,844],[768,1024],[1440,900]]){await page.setViewportSize({width,height});await page.locator('#credentials-launch').click();await expect(page.locator('#c-search')).toBeVisible();expect(await page.locator('#credentials-panel .body').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);await page.locator('[data-id="marta-forklift"]').click();expect(await page.locator('#credentials-panel .body').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);await page.locator('#credentials-close').click();await expect(page.locator('#credentials-launch')).toBeVisible();}await page.screenshot({path:testInfo.outputPath('home-verified.png')});});
test('pierwotne dokumenty i warianty prezentacji pozostają dostępne',async({page})=>{await open(page);for(const layout of ['lista','siatka','karuzela','pion','stos']){await page.locator('#title').click();await page.locator(`[data-k="${layout}"]`).click();await expect(page.locator('#app')).toHaveAttribute('data-v',layout);await page.locator('#credentials-launch').click();await expect(page.locator('.c-card')).toHaveCount(5);await page.locator('#credentials-close').click();}await page.locator('#stack .card').last().click();await expect(page.locator('#detail')).toHaveClass(/on/);});
test('pusty portfel uprawnień ma czytelny ekran',async({page})=>{await page.route('**/api/credentials',route=>route.fulfill({json:{owner:'marta',today:'2026-11-30',documents:[],notifications:[]}}));await open(page);await page.locator('#credentials-launch').click();await expect(page.locator('.c-empty')).toContainText('Nie masz jeszcze uprawnień');});
test('błąd API ma czytelny komunikat i ponowienie',async({page})=>{await page.route('**/api/session',route=>route.fulfill({status:503,json:{error:'Przykładowa niedostępność integracji'}}));await page.goto('/aplikacja?osoba=marta');await expect(page.locator('#credentials-launch .count')).toHaveText('!');await page.locator('#credentials-launch').click();await expect(page.locator('.c-empty')).toContainText('Przykładowa niedostępność');await expect(page.locator('#c-reload')).toBeVisible();});
test('sprawy profilu otwierają własny widok zamiast działań doradcy',async({page})=>{await open(page,'kacper');await page.locator('.rsum').click();await page.locator('#todo [data-i="1"]').click();await expect(page.locator('.ui .rows')).toContainText('3');await expect(page.locator('.ui .rows')).toContainText('20');await expect(page.locator('.advisor-title')).toHaveText('Szczegóły sprawy');await expect(page.locator('.ui .src')).toContainText('Symulacja');});
test('powrót ze szczegółów otwartych z powiadomienia wraca do powiadomień',async({page})=>{await open(page);await page.locator('#bellBtn').click();await page.locator('[data-detail]').first().click();await expect(page.locator('.c-hero')).toBeVisible();await page.locator('#credentials-back').click();await expect(page.locator('#credentials-heading')).toHaveText('Powiadomienia');await expect(page.locator('.c-notification')).toHaveCount(3);});
test('przypięcie zachowuje fokus i miejsce w szczegółach',async({page})=>{await open(page);await page.locator('#credentials-launch').click();await page.locator('[data-id="marta-g1"]').click();await page.locator('#c-pin').scrollIntoViewIfNeeded();const top=await page.locator('#credentials-panel .body').evaluate(e=>e.scrollTop);await page.locator('#c-pin').click();await expect(page.locator('#c-pin')).toBeFocused();await expect(page.locator('#c-pin')).toHaveAttribute('aria-pressed','true');expect(await page.locator('#credentials-panel .body').evaluate(e=>e.scrollTop)).toBeCloseTo(top,0);});
test('filtr nazywa konkretne statusy i pozwala je wyczyścić',async({page})=>{await open(page);await page.locator('#credentials-launch').click();await page.locator('#c-status').selectOption('expired');await expect(page.locator('.c-card')).toHaveCount(1);await expect(page.locator('.c-card')).toContainText('G2');await page.locator('#c-status').selectOption('soon');await expect(page.locator('.c-card')).toHaveCount(2);await page.locator('#c-search').fill('brak-dokumentu');await expect(page.locator('.c-empty')).toBeVisible();await page.locator('#c-clear').click();await expect(page.locator('.c-card')).toHaveCount(5);await expect(page.locator('#c-search')).toBeFocused();});
test('zamknięty ekran nie otwiera się ponownie po opóźnionym wczytaniu',async({page})=>{let release;const gate=new Promise(r=>release=r);await page.route('**/api/credentials',async route=>{await gate;await route.continue();});await page.goto('/aplikacja?osoba=marta');await page.locator('#credentials-launch').click();await expect(page.locator('#credentials-panel')).toHaveClass(/on/);await page.locator('#credentials-close').click();release();await expect(page.locator('#credentials-launch .count')).toHaveText('5');await expect(page.locator('#credentials-panel')).not.toHaveClass(/on/);});
test('rozmowa pokazuje kontekst i pozwala go zakończyć',async({page})=>{await open(page);await page.locator('#prompt').fill('Jaki jest zakres moich G1?');await page.locator('#composer').press('Enter');await expect(page.locator('#advisor-context')).toContainText('G1');await expect(page.locator('.c-answer')).toBeVisible();await page.locator('.c-context-clear').click();await expect(page.locator('#advisor-context')).toBeHidden();await page.locator('#prompt').fill('Jakie dokumenty muszę przygotować?');await page.locator('#composer').press('Enter');await expect(page.locator('.c-answer').last()).toContainText('Którego dokumentu');await page.locator('[data-select-doc="marta-g1"]').click();await expect(page.locator('#advisor-context')).toContainText('G1');await expect(page.locator('.c-answer').last()).not.toContainText('Którego dokumentu');});
test('jawna zmiana tematu usuwa kontekst poprzedniej karty',async({page})=>{await open(page);await page.locator('#prompt').fill('Jaki jest zakres moich G1?');await page.locator('#composer').press('Enter');await expect(page.locator('.c-answer')).toBeVisible();await page.locator('#prompt').fill('Jak uzyskać prawo jazdy kategorii B?');await page.locator('#composer').press('Enter');await expect(page.locator('.c-answer').last()).toContainText('prawo jazdy');await expect(page.locator('#advisor-context')).toBeHidden();});
test('awaria odpowiedzi ma działające ponowienie bez utraty pytania',async({page})=>{let calls=0;const payloads=[];await page.route('**/api/assistant',route=>{payloads.push(route.request().postDataJSON());if(calls++===0)return route.abort('failed');return route.fulfill({json:{answer:'Ponowiona odpowiedź',origin:'local',sources:[]}});});await open(page);await page.locator('#prompt').fill('Jak zarejestrować pojazd?');await page.locator('#composer').press('Enter');await page.getByRole('button',{name:'Spróbuj ponownie',exact:true}).click();await expect(page.locator('.c-answer').last()).toContainText('Ponowiona odpowiedź');expect(payloads.map(p=>p.question)).toEqual(['Jak zarejestrować pojazd?','Jak zarejestrować pojazd?']);await expect(page.locator('.msg.user')).toHaveCount(1);});
test('kolejne pytanie podczas oczekiwania pozostaje w polu wiadomości',async({page})=>{let release,calls=0;const gate=new Promise(r=>release=r);await page.route('**/api/assistant',async route=>{if(calls++===0)await gate;await route.fulfill({json:{answer:'Odpowiedź testowa',origin:'local',sources:[]}});});await open(page);await page.locator('#prompt').fill('Jak zarejestrować pojazd?');await page.locator('#composer').press('Enter');await expect(page.locator('#composer .send')).toBeDisabled();await page.evaluate(()=>{const input=document.querySelector('#prompt');input.value='Jak uzyskać dowód osobisty?';document.querySelector('#composer').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});await expect(page.locator('#prompt')).toHaveValue('Jak uzyskać dowód osobisty?');release();await expect(page.locator('#composer .send')).toBeEnabled();await page.locator('#composer').press('Enter');await expect(page.locator('.msg.user')).toHaveCount(2);});
test('chronione pytanie otrzymuje token przed pierwszym żądaniem do modelu',async({page})=>{
 const requests=[];await page.route('**/api/assistant/prepare',r=>r.fulfill({json:{verificationRequired:true,turnstileSiteKey:'test-only-key'}}));
 await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',r=>r.fulfill({contentType:'text/javascript',body:'window.turnstile={render:function(el,o){setTimeout(function(){o.callback("test-only-token")},10);return 1},remove:function(){}};'}));
 await page.route('**/api/assistant',r=>{requests.push(r.request().postDataJSON());return r.fulfill({json:{answer:'Odpowiedź kontrolowanego dostawcy',origin:'bielik',steps:[],sources:[],contextId:null}});});
 await open(page);await page.locator('#prompt').fill('Jak zarejestrować pojazd?');await page.locator('#composer').press('Enter');
 await expect(page.locator('.c-answer')).toContainText('Odpowiedź kontrolowanego dostawcy');expect(requests).toHaveLength(1);expect(requests[0].turnstileToken).toBe('test-only-token');expect(requests[0]).not.toHaveProperty('profile');
});
test('pierwotny dokument nie przedstawia minionej daty jako ważnej',async({page})=>{await open(page);const status=await page.evaluate(()=>originalDocumentStatus({f:[['Ważne do','01.01.2000']]}));expect(status.tone).toBe('expired');expect(status.label).toContain('Upłynął');});
