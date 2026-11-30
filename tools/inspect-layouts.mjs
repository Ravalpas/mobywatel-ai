import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:8790',directory='.runtime/layouts';
await mkdir(directory,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:1000},reducedMotion:'reduce'}),errors=[],measurements=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(base+'/aplikacja?osoba=jan');await page.locator('#credentials-launch .count').filter({hasText:'7'}).waitFor();await page.evaluate(()=>document.fonts.ready);
 for(const pinned of [false,true]){
  if(pinned){await page.locator('#credentials-launch').click();await page.locator('[data-id="jan-diagnostician"]').click();await page.locator('#c-pin').click();await page.locator('#credentials-close').click();}
  for(const view of ['stos','karuzela','pion','lista','siatka']){
   await page.evaluate(view=>setVariant(view),view);await page.waitForTimeout(100);
   measurements.push(await page.evaluate(({view,pinned})=>{
    const docs=view==='stos'?[...document.querySelectorAll('#stack .card')]:view==='lista'?[...document.querySelectorAll('#alt .strip')]:[document.querySelector(view==='siatka'?'#alt .grid':'#cstat')];
    const bottom=Math.max(...docs.map(d=>d.getBoundingClientRect().bottom)),launch=document.querySelector('#credentials-launch').getBoundingClientRect(),reminders=document.querySelector('#reminders').getBoundingClientRect(),composer=document.querySelector('#composer').getBoundingClientRect();
    return {view,pinned,documentsBottom:bottom,launchTop:launch.top,gap:launch.top-bottom,panelBottom:reminders.bottom,composerTop:composer.top};
   },{view,pinned}));
   await page.locator('#home-content').evaluate(el=>el.scrollTop=0);
   await page.locator('#app').screenshot({path:`${directory}/${view}${pinned?'-pinned':''}.png`});
  }
 }
 await writeFile(directory+'/measurements.json',JSON.stringify({measurements,errors},null,2));
 console.log(JSON.stringify({measurements,errors},null,2));
}finally{await browser.close();}
