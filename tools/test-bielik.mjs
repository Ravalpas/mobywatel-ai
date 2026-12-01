import {readFile} from 'node:fs/promises';
import {BielikService,localDecision} from '../backend/assistant.mjs';
import {CredentialService} from '../backend/domain.mjs';
import {loadEnvironment} from './load-env.mjs';
import {bielikFailureCode} from '../backend/bielik-client.mjs';
const env=await loadEnvironment();
const prompt=await readFile(new URL('../backend/bielik-prompt.txt',import.meta.url),'utf8');
const service=new BielikService(env,prompt);
if(!service.configured()){console.log('POMINIĘTO: brak konfiguracji Bielika. Nie wykonano połączeń API.');}
else{
 const decision=localDecision('Jak odnowić świadectwo G1?',new CredentialService().list('marta','2026-11-30','2026-11-30'));
 try{const result=await service.answer(decision);console.log(`Potwierdzono poprawną odpowiedź Bielika i źródła: ${result.sources.map(s=>s.id).join(', ')}. Jedno pytanie, najwyżej dwie próby HTTP.`);}
 catch(error){console.error('Test integracji nie powiódł się. Bezpieczny kod przyczyny: '+bielikFailureCode(error)+'. Nie ujawniono treści odpowiedzi dostawcy.');process.exitCode=1;}
}
