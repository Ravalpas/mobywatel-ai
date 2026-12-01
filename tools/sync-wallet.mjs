import {readFile,writeFile} from 'node:fs/promises';
import vm from 'node:vm';
export async function walletFixtures(){
 const source=await readFile(new URL('../mockup/osoby.js',import.meta.url),'utf8');
 const adapter=await readFile(new URL('../mockup/wallet-dates.js',import.meta.url),'utf8');
 const context=vm.createContext({});
 vm.runInContext(source.slice(source.indexOf('const OSOBY='),source.indexOf('const OSOBA_ID'))+'globalThis.people=OSOBY;',context);
 vm.runInContext(adapter,context);
 return JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(context.people).map(([id,person])=>[id,context.WalletDates.documents(person)]))));
}
export async function syncWalletFixtures(){
 const file=new URL('../data/demo-wallet.json',import.meta.url),content=JSON.stringify(await walletFixtures(),null,2)+'\n';
 if(await readFile(file,'utf8').catch(()=>null)!==content)await writeFile(file,content);
}
