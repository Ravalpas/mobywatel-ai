import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyFile,mkdir,mkdtemp,readFile,rm,rmdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const selected='1b027e1a-b445-4376-b093-3428c97e373d';
const fixture=()=>({name:'test-worker',keep_vars:true,vars:{DATA_MODE:'demo',REQUIRE_TURNSTILE:'true'},d1_databases:[
 {binding:'ANOTHER_DB',database_name:'another',database_id:'af6dd334-34f0-477f-8281-77e2c636ac31'},
 {binding:'DB',database_name:'mobywatel-technical',database_id:selected,migrations_dir:'migrations'}
]});

async function workspace(config,action){
 const runtime=join(root,'.runtime');await mkdir(runtime,{recursive:true});
 const directory=await mkdtemp(join(runtime,'cf-config-')),scripts=join(directory,'tools'),path=join(directory,'wrangler.jsonc');
 await mkdir(scripts);await writeFile(path,JSON.stringify(config));
 const files=['check-deployment.mjs','configure-cloudflare.mjs'];
 for(const name of files)await copyFile(join(root,'tools',name),join(scripts,name));
 const run=(name,args=[])=>{
  const result=spawnSync(process.execPath,[join(scripts,name),...args],{encoding:'utf8',windowsHide:true});
  assert.ifError(result.error);return result;
 };
 try{return await action({run,path});}
 finally{
  for(const name of files)await rm(join(scripts,name));
  await rm(path);await rmdir(scripts);await rmdir(directory);
 }
}

test('konfigurator D1 aktualizuje tylko binding DB niezależnie od kolejności',async()=>{
 const original=fixture(),replacement='c98a63f3-c2d8-4ed1-b203-3650c0a61db8';
 await workspace(original,async({run,path})=>{
  assert.equal(run('configure-cloudflare.mjs',[replacement]).status,0);
  const actual=JSON.parse(await readFile(path,'utf8')),expected=structuredClone(original);
  expected.d1_databases[1].database_id=replacement;assert.deepEqual(actual,expected);
 });
});
test('brak bindingu DB nie nadpisuje innej bazy',async()=>{
 const original=fixture();original.d1_databases=original.d1_databases.slice(0,1);
 await workspace(original,async({run,path})=>{
  const before=await readFile(path,'utf8');assert.notEqual(run('configure-cloudflare.mjs',[selected]).status,0);assert.equal(await readFile(path,'utf8'),before);
 });
});
test('kontrola wdrożenia wymaga rzeczywistego identyfikatora właściwego bindingu',async()=>{
 await workspace(fixture(),async({run})=>assert.equal(run('check-deployment.mjs').status,0));
 const config=fixture();config.d1_databases[1].database_id='00000000-0000-0000-0000-000000000000';
 await workspace(config,async({run})=>assert.notEqual(run('check-deployment.mjs').status,0));
});
test('kontrola wdrożenia odrzuca sekrety w vars i lokalne ustawienia ochrony',async()=>{
 for(const field of ['BIELIK_API_KEY','SESSION_SECRET','TURNSTILE_SECRET_KEY','CLOUDFLARE_API_TOKEN','REQUIRE_TURNSTILE','ALLOW_LOCAL_BIELIK']){
  const config=fixture(),value=field==='REQUIRE_TURNSTILE'?'false':field==='ALLOW_LOCAL_BIELIK'?'true':'test-only-value';config.vars[field]=value;
  await workspace(config,async({run})=>{
   const result=run('check-deployment.mjs');assert.notEqual(result.status,0);
   if(value==='test-only-value')assert.ok(!(result.stdout+result.stderr).includes(value));
  });
 }
});
