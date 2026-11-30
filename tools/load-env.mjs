import {readFile} from 'node:fs/promises';
export async function loadEnvironment(){
 const env={...process.env};
 for(const name of ['.dev.vars','.env']){
  try{const data=await readFile(new URL('../'+name,import.meta.url),'utf8');for(const line of data.split(/\r?\n/)){const m=line.match(/^([A-Z_][A-Z_0-9]*)=(.*)$/);if(m&&env[m[1]]===undefined)env[m[1]]=m[2].trim().replace(/^(['"])(.*)\1$/,'$2');}}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 return env;
}
