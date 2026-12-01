/* Real production request, real Turnstile, real provider. No route mocks or bypasses. */
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {BIELIK_RELEASE,TARGET_BIELIK_MODEL} from '../backend/bielik-client.mjs';
const base='https://mobywatel-uprawnienia-asystent-bielik.rafgra123.workers.dev';
await mkdir('.runtime',{recursive:true});
const proof={testedAt:new Date().toISOString(),application:base,expectedVersion:BIELIK_RELEASE,verified:false};
let browser;
try{
 const health=await(await fetch(base+'/api/health',{signal:AbortSignal.timeout(15000),cache:'no-store'})).json();
 if(health.bielikConfiguration?.version!==BIELIK_RELEASE)throw new Error('version_not_deployed');
 if(!health.bielikConfiguration?.targetModel||health.bielikConfiguration.responseMode!=='text')throw new Error('configuration_not_ready');
 browser=await chromium.launch({headless:false,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'}:{})});
 const page=await browser.newPage({viewport:{width:1280,height:1000}});
 await page.goto(base+'/aplikacja?osoba=marta');await page.locator('#credentials-launch .count').filter({hasText:'5'}).waitFor();
 console.log('Otworzono aplikację produkcyjną. Jeśli Turnstile poprosi o interakcję, ukończ ją ręcznie w tej karcie. Nie kopiuj tokenów.');
 const received=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/assistant'&&response.request().method()==='POST',{timeout:240000});
 await page.locator('#prompt').fill('Jak odnowić świadectwo G1?');await page.locator('#composer').press('Enter');
 const response=await received,data=await response.json();
 proof.httpStatus=response.status();proof.origin=['bielik','local','knowledge'].includes(data.origin)?data.origin:'unknown';
 proof.modelStatus=['accepted','failed'].includes(data.modelStatus)?data.modelStatus:'unknown';
 proof.requestId=/^[a-f0-9-]{36}$/.test(data.requestId||'')?data.requestId:null;
 proof.version=data.assistantVersion===BIELIK_RELEASE?data.assistantVersion:'unknown';
 if(typeof data.failureCode==='string'&&/^[a-z_]{1,60}$/.test(data.failureCode))proof.failureCode=data.failureCode;
 proof.answerChars=typeof data.answer==='string'?data.answer.length:0;
 proof.modelVerified=data.modelVerified===true;proof.targetModel=data.providerModel===TARGET_BIELIK_MODEL;
 if(response.status()!==200||data.origin!=='bielik'||data.modelStatus!=='accepted'||data.assistantVersion!==BIELIK_RELEASE||!proof.answerChars||!proof.modelVerified||!proof.targetModel)throw new Error('production_response_not_accepted');
 const answer=page.locator('.c-answer').last();await answer.waitFor();
 proof.rendered=await answer.locator('.c-origin').textContent()==='Odpowiedź na podstawie źródeł';
 if(!proof.rendered)throw new Error('response_not_rendered');
 proof.verified=true;await page.screenshot({path:'.runtime/bielik-production-confirmed.png'});
 await writeFile('.runtime/bielik-production-proof.json',JSON.stringify(proof,null,2));
 console.log('PRODUCTION_VERIFIED '+JSON.stringify(proof));
 await page.waitForTimeout(8000);
}catch(error){
 const codes=new Set(['version_not_deployed','configuration_not_ready','production_response_not_accepted','response_not_rendered']);
 proof.testFailure=codes.has(error.message)?error.message:'production_test_incomplete';
 await writeFile('.runtime/bielik-production-proof.json',JSON.stringify(proof,null,2));
 console.error('PRODUCTION_NOT_VERIFIED '+JSON.stringify(proof));process.exitCode=1;
}finally{await browser?.close();}
