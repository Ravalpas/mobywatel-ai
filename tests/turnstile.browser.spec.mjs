import {test,expect} from '@playwright/test';

const scriptUrl='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const successScript=`window.widgetCreated=0;window.widgetRemoved=[];window.turnstile={render:function(el,o){var id=++window.widgetCreated;window.widgetOptions=o;o.callback('one-use-token-'+id);return id;},remove:function(id){window.widgetRemoved.push(id);}};`;
async function fixture(page,script=successScript,reply){
 const requests=[],diagnostics=[];
 await page.route('**/api/assistant/prepare',r=>r.fulfill({json:{verificationRequired:true,turnstileSiteKey:'public-test-key'}}));
 await page.route('**/api/assistant/verification',r=>{diagnostics.push(r.request().postDataJSON());return r.fulfill({json:{ok:true}});});
 await page.route(scriptUrl,r=>r.fulfill({contentType:'text/javascript',body:script}));
 await page.route('**/api/assistant',r=>{
  requests.push(r.request().postDataJSON());
  return reply?reply(r,requests.length):r.fulfill({json:{answer:'Odpowiedź po weryfikacji',origin:'bielik',sources:[],contextId:null}});
 });
 await page.goto('/aplikacja?osoba=marta');await expect(page.locator('#credentials-launch .count')).toHaveText('5');
 return {requests,diagnostics};
}
async function ask(page,text='Jak odnowić G1?'){await page.locator('#prompt').fill(text);await page.locator('#composer').press('Enter');}

test('każde pytanie ma nowy token, widget jest sprzątany także po synchronicznym callbacku',async({page})=>{
 const {requests}=await fixture(page);await ask(page);await expect(page.locator('.c-answer')).toHaveCount(1);
 await expect(page.locator('#composer .send')).toBeEnabled();await ask(page,'Jak zarejestrować pojazd?');await expect(page.locator('.c-answer')).toHaveCount(2);
 expect(requests.map(r=>r.turnstileToken)).toEqual(['one-use-token-1','one-use-token-2']);
 expect(await page.evaluate(()=>window.widgetRemoved)).toEqual([1,2]);expect(await page.evaluate(()=>window.widgetOptions.action)).toBe('assistant');
 await expect(page.locator('.turnstile-box')).toHaveCount(0);
});
test('odrzucony token jest wymieniany na świeży i ponawiany tylko raz',async({page})=>{
 const {requests}=await fixture(page,successScript,(route,n)=>n===1?route.fulfill({status:403,json:{error:'Weryfikacja wygasła.',code:'turnstile_invalid'}}):route.fulfill({json:{answer:'Po odświeżeniu tokenu',origin:'bielik',sources:[]}}));
 await ask(page);await expect(page.locator('.c-answer')).toContainText('Po odświeżeniu tokenu');
 expect(requests.map(r=>r.turnstileToken)).toEqual(['one-use-token-1','one-use-token-2']);await expect(page.locator('.msg.user')).toHaveCount(1);
});
test('powtarzające się odrzucenie nie tworzy pętli weryfikacji',async({page})=>{
 const {requests}=await fixture(page,successScript,route=>route.fulfill({status:403,json:{error:'Weryfikacja wygasła.',code:'turnstile_invalid'}}));
 await ask(page);await expect(page.getByRole('button',{name:'Spróbuj ponownie',exact:true})).toBeVisible();expect(requests).toHaveLength(2);
 await expect(page.locator('#composer .send')).toBeEnabled();await expect(page.locator('.turnstile-box')).toHaveCount(0);
});
test('błędny Site Key 400020 jest raportowany, a pytanie nie trafia do modelu',async({page})=>{
 const {requests,diagnostics}=await fixture(page,`window.turnstile={render:function(el,o){setTimeout(()=>o['error-callback']('400020'),10);return 1},remove:function(){}};`);
 await ask(page);await expect(page.locator('.c-answer')).toContainText('Nie można teraz uruchomić weryfikacji bezpieczeństwa');
 await expect.poll(()=>diagnostics.length).toBe(1);expect(diagnostics).toEqual([{code:'400020'}]);expect(requests).toEqual([]);
 await expect(page.locator('.turnstile-box')).toHaveCount(0);await expect(page.locator('#composer .send')).toBeEnabled();
});
test('nieznany błąd widgetu nie ujawnia danych diagnostyce',async({page})=>{
 const {requests,diagnostics}=await fixture(page,`window.turnstile={render:function(el,o){o['error-callback']('private-token-or-personal-data');return 1},remove:function(){}};`);
 await ask(page);await expect(page.locator('.c-answer')).toContainText('Weryfikacja nie powiodła się');
 await expect.poll(()=>diagnostics.length).toBe(1);expect(diagnostics).toEqual([{code:'unknown'}]);expect(requests).toHaveLength(0);
});
for(const [callback,code] of [['expired-callback','widget_expired'],['timeout-callback','widget_timeout']])test('widget obsługuje '+callback+' bez wysyłania starego tokenu',async({page})=>{
 const {requests,diagnostics}=await fixture(page,`window.turnstile={render:function(el,o){setTimeout(()=>o['${callback}'](),10);return 1},remove:function(){}};`);
 await ask(page);await expect(page.getByRole('button',{name:'Spróbuj ponownie',exact:true})).toBeVisible();
 await expect.poll(()=>diagnostics.length).toBe(1);expect(diagnostics).toEqual([{code}]);expect(requests).toHaveLength(0);
});
test('po błędzie ładowania skryptu ponowienie wczytuje go od nowa i działa',async({page})=>{
 const {requests}=await fixture(page);let loads=0;await page.route(scriptUrl,r=>++loads===1?r.abort('failed'):r.fulfill({contentType:'text/javascript',body:successScript}));
 await ask(page);await expect(page.locator('.c-answer')).toContainText('Nie udało się wczytać weryfikacji');expect(requests).toHaveLength(0);
 await page.getByRole('button',{name:'Spróbuj ponownie',exact:true}).click();await expect(page.locator('.c-answer').last()).toContainText('Odpowiedź po weryfikacji');
 expect(loads).toBe(2);expect(requests).toHaveLength(1);
});
test('frontend czeka na zakończenie wyzwania przed wysłaniem pytania do modelu',async({page})=>{
 const {requests}=await fixture(page,`window.turnstile={render:function(el,o){window.completeVerification=()=>o.callback('fresh-token');return 1},remove:function(){}};`);
 await page.setViewportSize({width:320,height:568});await ask(page);await expect(page.locator('.turnstile-box')).toBeVisible();expect(requests).toEqual([]);
 expect(await page.evaluate(()=>typeof window.completeVerification)).toBe('function');await page.evaluate(()=>window.completeVerification());
 await expect(page.locator('.c-answer')).toContainText('Odpowiedź po weryfikacji');expect(requests[0].turnstileToken).toBe('fresh-token');
 await expect(page.locator('#advisor-close')).toBeVisible();
});
test('inicjalizacja czeka na gotowość SDK Turnstile',async({page})=>{
 const {requests}=await fixture(page,`var loadedAsync=document.currentScript.async||document.currentScript.defer;window.turnstile={ready:function(callback){if(loadedAsync)throw new Error('SDK ready() rejects async/defer');window.sdkReady=callback;},render:function(el,o){window.widgetRendered=true;o.callback('fresh-token');return 1},remove:function(){}};`);
 await ask(page);await expect.poll(()=>page.evaluate(()=>typeof window.sdkReady)).toBe('function');
 expect(await page.evaluate(()=>Boolean(window.widgetRendered))).toBe(false);expect(requests).toHaveLength(0);
 await page.evaluate(()=>window.sdkReady());await expect(page.locator('.c-answer')).toContainText('Odpowiedź po weryfikacji');expect(requests).toHaveLength(1);
});
