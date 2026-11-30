import {readFile,writeFile} from 'node:fs/promises';
const id=process.argv[2];
if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')||/^0{8}-/.test(id))throw new Error('Podaj rzeczywisty identyfikator istniejącej bazy D1: npm run configure:cloudflare -- UUID');
const path=new URL('../wrangler.jsonc',import.meta.url),config=JSON.parse(await readFile(path,'utf8'));
const database=config.d1_databases?.find(db=>db.binding==='DB');
if(!database)throw new Error('Brak istniejącego bindingu DB. Nie zmieniono konfiguracji.');
database.database_id=id;await writeFile(path,JSON.stringify(config,null,2)+'\n');console.log('Zapisano identyfikator D1 w bindingu DB. Nie tworzono zasobów ani wdrożenia.');
