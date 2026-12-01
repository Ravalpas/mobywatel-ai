import {PROFILE_IDS,CredentialRepository,CredentialService,NotificationService,warsawDay,filterCredentials} from './domain.mjs';
import {BielikService,localDecision,fallback,knowledgeRepository} from './assistant.mjs';
import {json,boundedJson,signSession,readSession,actorHash} from './security.mjs';
import {verifyTurnstile,widgetDiagnostic} from './turnstile.mjs';
import {WalletDocumentService} from './domain.mjs';
import {BIELIK_RELEASE,bielikFailureCode} from './bielik-client.mjs';

export function createApi({env,prompt,limiter,legacy,fetcher=fetch,legacyVoiceAvailable=false,logger=console}) {
  const credentials=new CredentialService(new CredentialRepository(env.DATA_MODE||'demo'));
  const wallet=new WalletDocumentService(env.DATA_MODE||'demo');
  const bielik=new BielikService(env,prompt,fetcher,logger);
  return async function handle(request,ip='local') {
    const u=new URL(request.url),p=u.pathname;
    if(!p.startsWith('/api/'))return null;
    const diagnostic=details=>{
      const requestId=crypto.randomUUID();
      logger.warn({event:'assistant_turnstile',requestId,...details});
      return requestId;
    };
    try {
      if(request.method==='POST'&&request.headers.get('origin')!==u.origin){
        const requestId=p.startsWith('/api/assistant')?diagnostic({reason:'origin_mismatch'}):undefined;
        return json({error:'Niedozwolone pochodzenie żądania.',requestId},403);
      }
      if(!['GET','POST'].includes(request.method))return json({error:'Niedozwolona metoda.'},405,{'Allow':'GET, POST'});
      const voice=Boolean(typeof legacyVoiceAvailable==='function'?legacyVoiceAvailable():legacyVoiceAvailable)&&env.ENABLE_LEGACY_VOICE==='true'&&env.REQUIRE_TURNSTILE!=='true'&&Boolean(env.OPENAI_API_KEY||env.ELEVENLABS_API_KEY);
      if(p==='/api/health')return json({agent:false,provider:'bielik',bielik:bielik.configured(),bielikConfiguration:bielik.configuration(),dataMode:env.DATA_MODE||'demo',stt:voice,tts:voice,turnstileSiteKey:env.TURNSTILE_SITE_KEY?.trim()||null});
      if(!env.SESSION_SECRET||env.SESSION_SECRET.length<32)return json({error:'Nie można teraz rozpocząć bezpiecznej sesji. Spróbuj ponownie później.'},503);
      const day=warsawDay(),actor=await actorHash(ip,env.SESSION_SECRET,day);
      const rate=async (name,max,period=60000)=>{
        const window=Math.floor(Date.now()/period);
        if(!await limiter.reserve(`${name}:${actor}:${window}`,max,Date.now()+period*2))throw Object.assign(new Error('Zbyt wiele zapytań. Spróbuj ponownie za minutę.'),{status:429});
      };
      if(p==='/api/session'&&request.method==='POST') {
        await rate('sessions',20);
        const body=await boundedJson(request);
        if(!PROFILE_IDS.includes(body.owner))return json({error:'Nieznany profil demonstracyjny.'},400);
        const token=await signSession({id:crypto.randomUUID(),owner:body.owner,anchor:day,exp:Date.now()+86400000},env.SESSION_SECRET);
        return json({token,owner:body.owner,anchor:day});
      }
      if(['/api/credentials','/api/assistant','/api/assistant/prepare','/api/assistant/verification','/api/knowledge'].includes(p)) {
        const session=await readSession(request.headers.get('X-Demo-Session'),env.SESSION_SECRET);
        if(!PROFILE_IDS.includes(session.owner))return json({error:'Nieznany profil.'},403);
        if(p==='/api/credentials'&&request.method==='GET') {
          const all=credentials.list(session.owner,session.anchor,day);
          return json({owner:session.owner,anchor:session.anchor,today:day,documents:filterCredentials(all,{query:u.searchParams.get('q')||'',category:u.searchParams.get('category')||'',sort:u.searchParams.get('sort')||'name'}),walletDocuments:wallet.list(session.owner,day),notifications:new NotificationService().list(all)});
        }
        if(p==='/api/knowledge'&&request.method==='GET') {
          const doc=credentials.find(session.owner,session.anchor,u.searchParams.get('id'),day);
          if(!doc)return json({error:'Nie znaleziono dokumentu aktywnego profilu.'},404);
          return json({sources:knowledgeRepository.forType(doc.type)});
        }
        if(p==='/api/assistant/verification'&&request.method==='POST'){
          await rate('verification-log',10);
          const body=await boundedJson(request,512);
          if(Object.keys(body).some(k=>k!=='code'))return json({error:'Niedozwolone pola żądania.'},400);
          const requestId=diagnostic({stage:'widget',...widgetDiagnostic(body.code)});
          return json({ok:true,requestId});
        }
        if(['/api/assistant','/api/assistant/prepare'].includes(p)&&request.method==='POST') {
          // Pytania lokalne i inicjalizacja Turnstile nie zużywają limitu modelu.
          await rate('assistant',30);
          const body=await boundedJson(request);
          // Wszystkie indywidualne dane odtwarzane na serwerze. Nie ufamy danym dokumentu z żądania.
          if(Object.keys(body).some(k=>!['question','credentialId','turnstileToken'].includes(k)))return json({error:'Niedozwolone pola żądania.'},400);
          const decision=localDecision(body.question,[...credentials.list(session.owner,session.anchor,day),...wallet.list(session.owner,day)],body.credentialId);
          const answer=(data,status=200,headers={})=>json({...data,contextId:decision.resolvedCredentialId},status,headers);
          if(decision.response)return json(decision.response);
          if(!bielik.configured())return answer(fallback(decision.sources,'Doradca Bielik nie jest teraz dostępny.'));
          const siteKey=env.TURNSTILE_SITE_KEY?.trim();
          if(siteKey) {
            if(!env.TURNSTILE_SECRET_KEY){diagnostic({stage:'configuration',reason:'secret_missing'});return answer(fallback(decision.sources,'Doradca Bielik nie jest teraz dostępny.'));}
            // Preflight never redeems a token, calls the model or reserves its daily quota.
            if(p.endsWith('/prepare'))return answer({verificationRequired:true,turnstileSiteKey:siteKey});
            const {ok,unavailable,...details}=await verifyTurnstile({token:body.turnstileToken,secret:env.TURNSTILE_SECRET_KEY,hostname:u.hostname,ip,fetcher});
            if(!ok){
              const requestId=diagnostic({stage:'siteverify',...details});
              if(unavailable)return answer({...fallback(decision.sources,'Weryfikacja bezpieczeństwa jest chwilowo niedostępna. Nadal możesz skorzystać z informacji poniżej.'),requestId});
              return json({error:details.reason==='token_missing'?'Potwierdź, że nie jesteś robotem, aby skorzystać z Doradcy Bielika.':'Weryfikacja wygasła lub nie powiodła się. Spróbuj ponownie.',code:details.reason==='token_missing'?'turnstile_required':'turnstile_invalid',requestId},403);
            }
          }else if(env.REQUIRE_TURNSTILE==='true'){diagnostic({stage:'configuration',reason:'site_key_missing'});return answer(fallback(decision.sources,'Doradca Bielik nie jest teraz dostępny.'));}
          if(p.endsWith('/prepare'))return answer({verificationRequired:false});
          try{await rate('model',6);}catch(e){if(e.status===429)return answer(fallback(decision.sources,'Doradca Bielik otrzymał zbyt wiele pytań. Spróbuj ponownie za minutę.'),429,{'Retry-After':'60'});throw e;}
          // Rezerwacja pokrywa maksymalnie dwie próby HTTP na pytanie. Aktualizacja atomowa w SQLite/D1.
          const daily=Math.max(1,Math.min(200,Math.trunc(Number(env.BIELIK_DAILY_LIMIT)||200)));
          if(!await limiter.reserve(`model:${day}`,daily,Date.now()+172800000))return answer(fallback(decision.sources,'Wykorzystano dzienny limit pytań do Doradcy Bielika.'),429,{'Retry-After':'3600'});
          const requestId=crypto.randomUUID();
          try{return answer({...await bielik.answer(decision,{requestId}),requestId,modelStatus:'accepted',assistantVersion:BIELIK_RELEASE});}
          catch(e){return answer({...fallback(decision.sources,e.status===429?'Doradca Bielik otrzymał zbyt wiele pytań. Spróbuj ponownie później.':'Doradca Bielik jest chwilowo niedostępny lub odpowiedź wymaga weryfikacji.'),requestId,modelStatus:'failed',failureCode:bielikFailureCode(e),assistantVersion:BIELIK_RELEASE});}
        }
        return json({error:'Niedozwolona metoda.'},405);
      }
      // Historyczny agent wysyłał cały profil do modelu. Zastępuje go powyższy endpoint.
      if(p==='/api/agent')return json({error:'Otwórz Doradcę Bielika w aktualnym interfejsie aplikacji.'},410);
      if(p==='/api/stt'||p==='/api/tts'){
        if(request.method!=='POST')return json({error:'Niedozwolona metoda.'},405,{'Allow':'POST'});
        if(!voice)return json({error:'Głos nie jest skonfigurowany. Możesz napisać pytanie.'},503);
        await readSession(request.headers.get('X-Demo-Session'),env.SESSION_SECRET);
        await rate('voice',6);
        const voiceDaily=Math.max(1,Math.min(100000,Math.trunc(Number(env.VOICE_DAILY_LIMIT)||100)));
        if(!await limiter.reserve(`voice:${day}`,voiceDaily,Date.now()+172800000))return json({error:'Dzienny limit usług głosowych został wykorzystany.'},429);
      }
      await rate('legacy',120);
      return legacy?await legacy(request):json({error:'Ta usługa prototypu jest niedostępna.'},503);
    } catch(e) {
      const status=e.status||503;
      return json({error:e.status?e.message:'Usługa jest chwilowo niedostępna. Spróbuj ponownie.'},status,status===429?{'Retry-After':'60'}:{});
    }
  };
}

