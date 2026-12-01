import {chromium} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:8790';
const output=resolve(process.env.VIDEO_SCREENSHOTS_DIR||'materialy-do-filmu');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const context=await browser.newContext({viewport:{width:510,height:1000},deviceScaleFactor:3,reducedMotion:'reduce'});
const page=await context.newPage(),errors=[],shots=[];
page.on('pageerror',error=>errors.push(error.message));
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function settle(){await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(120);}
async function profile(owner,height=1000){
 await page.setViewportSize({width:510,height});await page.goto(base+'/aplikacja?osoba='+owner);
 await page.locator('#credentials-launch .count').filter({hasText:owner==='jan'?'7':'5'}).waitFor();await settle();
}
async function align(selector,padding=12){
 await page.locator(selector).first().evaluate((element,padding)=>{
  const body=element.closest('.body'),target=element.getBoundingClientRect(),area=body.getBoundingClientRect();
  body.scrollTop+=target.top-area.top-padding;
 },padding);await settle();
}
async function shot(file,title,narration,selectors,padding=12){
 await page.evaluate(()=>document.activeElement?.blur());await settle();
 const rectangles=await Promise.all(selectors.map(selector=>page.locator(selector).first().boundingBox()));
 if(rectangles.some(rect=>!rect))throw new Error('Brak elementu kadru: '+file);
 const viewport=page.viewportSize(),left=Math.min(...rectangles.map(r=>r.x)),top=Math.min(...rectangles.map(r=>r.y)),right=Math.max(...rectangles.map(r=>r.x+r.width)),bottom=Math.max(...rectangles.map(r=>r.y+r.height));
 if(left<-.5||top<-.5||right>viewport.width+.5||bottom>viewport.height+.5)throw new Error(`Kadr poza ekranem: ${file} (${top}–${bottom}, wysokość ${viewport.height})`);
 const x=Math.max(0,Math.floor(left-padding)),y=Math.max(0,Math.floor(top-padding));
 const clip={x,y,width:Math.min(viewport.width,Math.ceil(right+padding))-x,height:Math.min(viewport.height,Math.ceil(bottom+padding))-y};
 await page.screenshot({path:join(output,file),clip,animations:'disabled',caret:'hide',scale:'device'});
 const data=await readFile(join(output,file));
 const dimensions={width:data.readUInt32BE(16),height:data.readUInt32BE(20)};
 shots.push({file,title,narration,...dimensions});console.log(`${file}: ${dimensions.width} × ${dimensions.height}`);
}

try{
 if(!process.argv.includes('--preview-only')){
 // 1. Cztery rzeczywiste profile z ekranu wyboru.
 await page.goto(base+'/aplikacja');await page.locator('#profile-picker').waitFor();await settle();
 await shot('01_Wybor_profilu_rozne_potrzeby_uzytkownikow.png','Różne osoby, różne potrzeby','Każda osoba ma własny zestaw dokumentów i uprawnień, dopasowany do jej pracy i zainteresowań.',['#profile-heading','#profile-picker>p:first-of-type','.profile-choices']);

 // 2. Zbliżenie listy, bez formularza zajmującego większą część ekranu.
 await profile('marta',700);await page.locator('#credentials-launch').click();await page.locator('.c-card').first().waitFor();await align('#c-results-count',8);
 await shot('02_Moje_uprawnienia_w_jednym_miejscu.png','Uprawnienia w jednym miejscu','W jednym portfelu można przejrzeć posiadane kwalifikacje, ich ważność i status, bez szukania każdego dokumentu osobno.',['#credentials-panel .nav','#c-results-count','#c-results .c-card:nth-child(1)','#c-results .c-card:nth-child(2)','#c-results .c-card:nth-child(3)']);

 // 3. Wyszukanie pojedynczego dokumentu.
 await page.setViewportSize({width:510,height:1000});await page.locator('#c-search').fill('G1');await page.locator('#credentials-panel .body').evaluate(el=>el.scrollTop=0);
 await shot('03_Wyszukiwanie_konkretnego_uprawnienia.png','Dokument znaleziony po nazwie','Wpisujesz nazwę lub oznaczenie uprawnienia i od razu znajdujesz właściwą kartę.',['.c-tools','#c-results-count','#c-results']);

 // 4. Konkretne statusy, zamiast niejasnego zbiorczego komunikatu.
 await page.locator('#c-search').fill('');await page.locator('#c-status').selectOption('soon');
 await shot('04_Filtr_dokumentow_wkrotce_wygasajacych.png','Najpierw sprawy, które wymagają uwagi','Jednym filtrem wybierasz uprawnienia, które niedługo wygasną. Łatwiej ustalić, czym zająć się w pierwszej kolejności.',['.c-tools label:nth-child(2)','.c-tools label:nth-child(3)','.c-tools label:nth-child(4)','#c-results-count','#c-results']);

 // 5. Jeden czytelny komunikat o jutrzejszym terminie.
 await page.locator('#credentials-close').click();await page.setViewportSize({width:510,height:600});await page.locator('#bellBtn').click();await page.locator('.c-notification').nth(1).waitFor();await align('.c-notification:nth-of-type(2)',12);
 await shot('05_Powiadomienie_o_terminie_waznosci.png','Przypomnienie o zbliżającym się terminie','W powiadomieniach widać, że dokument wygasa jutro. Z komunikatu można od razu przejść do szczegółów i zasad odnowienia.',['#credentials-panel .nav','.c-notification:nth-of-type(2)']);

 // 6. Prawdziwe informacje i oficjalny odnośnik z karty pilota drona.
 await profile('kacper',850);await page.locator('#credentials-launch').click();await page.locator('[data-id="kacper-drone"]').click();await page.locator('#c-knowledge .c-sources').waitFor();await align('#c-knowledge',12);
 await shot('06_Dron_jak_odnowic_uprawnienia.png','Dron: jak odnowić uprawnienia','Przy dokumencie są kolejne kroki odnowienia oraz odnośnik do oficjalnej instrukcji. Użytkownik wie, gdzie szukać dalszych informacji.',['#c-knowledge .c-procedure','#c-knowledge .c-sources']);

 // 7. Drugi profil i inny rodzaj uprawnienia.
 await profile('ewa',900);await page.locator('#credentials-launch').click();await page.locator('[data-id="ewa-gun"]').click();await page.locator('#c-knowledge .c-sources').waitFor();
 await shot('07_Bron_dokument_i_warunki_korzystania.png','Także mniej codzienne dokumenty','Portfel obejmuje różne obszary życia, także legitymację posiadacza broni. Widać właściciela, ważność oraz wskazówkę dotyczącą korzystania z uprawnienia.',['.c-hero','.c-guidance']);

 // 8. Skrót przypięty przez rzeczywistą akcję interfejsu.
 await profile('marta');await page.locator('#credentials-launch').click();await page.locator('[data-id="marta-forklift"]').click();await page.locator('#c-pin').click();await page.locator('#credentials-close').click();await page.locator('.c-pinned button').waitFor();await page.locator('#reminders').scrollIntoViewIfNeeded();
 await shot('08_Przypiete_uprawnienie_na_pulpicie.png','Ważne uprawnienie pod ręką','Często używany dokument można przypiąć do pulpitu i wracać do niego jednym dotknięciem.',['#reminders']);

 // 9. Rola wirtualnego doradcy, bez udawania wykonania formalności.
 await page.locator('#prompt').click();await page.locator('.c-advisor-welcome').waitFor();
 await shot('09_Wirtualny_doradca_wyjasnia_formalnosci.png','Wirtualny doradca wyjaśnia formalności','Doradca wyjaśnia wymagania, terminy i procedury. Użytkownik samodzielnie wykonuje formalności i nie musi wpisywać danych osobowych.',['.c-advisor-welcome'],8);

 // 10. Rzeczywista odpowiedź lokalnej aplikacji; nie jest atrapą odpowiedzi modelu.
 await page.locator('#prompt').fill('Które moje dokumenty niedługo wygasną?');await page.locator('#composer').press('Enter');
 await page.locator('.c-answer table tbody tr').first().waitFor();await page.locator('.typing').waitFor({state:'detached'});await page.locator('#chat .msgs').evaluate(el=>el.scrollTop=0);
 await shot('10_Zestawienie_terminow_w_rozmowie.png','Zwykłe pytanie, czytelne zestawienie','Pytasz własnymi słowami o zbliżające się terminy. Aplikacja pokazuje zestawienie dokumentów, dat i statusów, aby łatwiej zaplanować następne kroki.',['#top','#chat .msg.user','#chat .c-answer']);

 if(errors.length)throw new Error('Błędy JavaScript: '+errors.join('; '));
 await writeFile(join(output,'OPISY_DO_FILMU.txt'),'ZRZUTY DO FILMU — MOJE UPRAWNIENIA\n\n10 rzeczywistych zrzutów z aplikacji, w sugerowanej kolejności opowiadania.\nPNG w skali 3×, bez ramek przeglądarki. Kadry pokazują wybrane fragmenty interfejsu.\nNie zmieniano danych ani tekstów interfejsu na potrzeby zrzutów. Profile są przykładowe.\n\n'+shots.map(s=>`${s.file}\n${s.title}\nPropozycja narracji: ${s.narration}\nRozmiar: ${s.width} × ${s.height} px\n`).join('\n'),'utf8');
 await writeFile(join(output,'manifest.json'),JSON.stringify({shots,errors},null,2));
 }else{
  shots.push(...JSON.parse(await readFile(join(output,'manifest.json'),'utf8')).shots);
 }

 const contact=await context.newPage();await contact.setViewportSize({width:2000,height:1040});
 const tiles=await Promise.all(shots.map(async(s,index)=>`<article><div class="caption"><b>${String(index+1).padStart(2,'0')}</b><span>${esc(s.title)}</span></div><div class="frame"><img src="data:image/png;base64,${(await readFile(join(output,s.file))).toString('base64')}" alt="${esc(s.title)}"></div></article>`));
 await contact.setContent(`<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#e8ebf1;color:#17191e;font-family:Arial,sans-serif}h1{font-size:30px;margin:0 0 18px}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:18px}article{border-radius:16px;background:white;padding:12px;height:466px}.caption{display:flex;gap:12px;align-items:center;font-size:18px;line-height:24px;height:56px}.caption b{background:#dc143c;color:white;border-radius:10px;padding:8px}.frame{width:100%;height:382px;overflow:hidden}.frame img{display:block;width:100%;height:100%;object-fit:contain}</style><h1>10 zrzutów do filmu — podgląd zawartości</h1><div class="grid">${tiles.join('')}</div>`);
 await contact.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
 await contact.screenshot({path:join(output,'PODGLAD_10_ZRZUTOW.jpg'),type:'jpeg',quality:88,scale:'css'});
 console.log(`Gotowe: ${shots.length} zrzutów, opisy i podgląd w ${output}`);
}finally{await browser.close();}
