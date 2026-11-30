import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests',testMatch:'browser.spec.mjs',timeout:45000,workers:1,
  reporter:[['list'],['json',{outputFile:process.env.BROWSER_REPORT_PATH||'.runtime/browser-report.json'}]],
  use:{baseURL:process.env.TEST_BASE_URL||'http://127.0.0.1:8790',viewport:{width:1280,height:1000},launchOptions:{...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:process.platform==='win32'?{executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'}:{})}}
});
