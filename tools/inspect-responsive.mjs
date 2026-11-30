import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:8790';
const directory='.runtime/responsive';await mkdir(directory,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
const results=[];
try{
 await page.goto(base+'/aplikacja');await page.locator('#profile-picker').waitFor();await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:directory+'/profiles.png'});
 await page.locator('[data-profile="ewa"]').click();await page.locator('#credentials-launch .count').filter({hasText:'5'}).waitFor();
 for(const [width,height] of [[320,568],[360,640],[430,932],[568,320],[844,390],[1280,720],[1920,1080],[2560,1440]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(600);
  await page.locator('#home-content').evaluate(el=>el.scrollTop=0);
  await page.screenshot({path:`${directory}/documents-${width}x${height}.png`});
  await page.locator('#credentials-launch').scrollIntoViewIfNeeded();
  results.push(await page.evaluate(()=>{
   const app=document.querySelector('#app').getBoundingClientRect(),launch=document.querySelector('#credentials-launch').getBoundingClientRect(),header=document.querySelector('#top').getBoundingClientRect(),composer=document.querySelector('#composer').getBoundingClientRect();
   const home=document.querySelector('#home-content');
   return {width:innerWidth,height:innerHeight,center:app.x+app.width/2,homeScrollable:home.scrollHeight>home.clientHeight+1,horizontalOverflow:document.documentElement.scrollWidth>innerWidth+1,headerControlsSeparated:document.querySelector('#title').getBoundingClientRect().right<=document.querySelector('#qrBtn').getBoundingClientRect().left-2,launchBelowHeader:launch.top>=header.bottom+4,launchAboveComposer:launch.bottom<=composer.top};
  }));
  await page.screenshot({path:`${directory}/home-${width}x${height}.png`});
 }
 await page.setViewportSize({width:390,height:844});await page.locator('#credentials-launch').click();await page.locator('[data-id="ewa-gun"]').click();await page.locator('#c-knowledge .c-sources').waitFor();await page.waitForTimeout(600);
 await page.screenshot({path:directory+'/ewa-gun.png'});
 await page.goto(base+'/aplikacja?osoba=kacper');await page.locator('#credentials-launch .count').filter({hasText:'5'}).waitFor();await page.locator('#credentials-launch').click();await page.locator('[data-id="kacper-drone"]').click();await page.locator('#c-knowledge .c-sources').waitFor();await page.waitForTimeout(600);
 await page.screenshot({path:directory+'/kacper-drone.png'});
 await writeFile(directory+'/measurements.json',JSON.stringify({results,errors},null,2));
 console.log(JSON.stringify({results,errors},null,2));
}finally{await browser.close();}
