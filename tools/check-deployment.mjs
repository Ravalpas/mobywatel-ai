import {readFile} from 'node:fs/promises';
const config=JSON.parse(await readFile(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
const database=config.d1_databases?.find(db=>db.binding==='DB');
if(!database||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(database.database_id||'')||/^0{8}-/.test(database.database_id))throw new Error('Najpierw skonfiguruj istniejącą bazę D1 z bindingiem DB zgodnie z DEPLOYMENT.md.');
if(['BIELIK_API_KEY','SESSION_SECRET','TURNSTILE_SECRET_KEY','CLOUDFLARE_API_TOKEN'].some(key=>Object.hasOwn(config.vars||{},key)))throw new Error('Sekrety nie mogą znajdować się w vars. Dodaj je ręcznie jako Cloudflare Secrets.');
if(config.vars?.REQUIRE_TURNSTILE!=='true'||config.vars?.ALLOW_LOCAL_BIELIK==='true')throw new Error('Wdrożenie publiczne wymaga REQUIRE_TURNSTILE=true i wyłączenia lokalnego adresu modelu.');
console.log(`Konfiguracja gotowa: Worker ${config.name}, baza ${database.database_name}, binding DB. Sekrety i publiczne ustawienia modelu skonfiguruj w Cloudflare.`);
