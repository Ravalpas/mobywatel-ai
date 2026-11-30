import {readFile} from 'node:fs/promises';
const config=JSON.parse(await readFile(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
if(!config.d1_databases?.[0]?.database_id||config.d1_databases[0].database_id==='00000000-0000-0000-0000-000000000000')throw new Error('Najpierw skonfiguruj własną bazę D1 zgodnie z DEPLOYMENT.md.');
console.log('Konfiguracja D1 gotowa; sekrety sesji i Turnstile muszą istnieć w Cloudflare.');
