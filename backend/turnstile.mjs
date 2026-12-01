const siteverifyErrors=new Set(['missing-input-secret','invalid-input-secret','missing-input-response','invalid-input-response','bad-request','timeout-or-duplicate','internal-error']);
const widgetReasons={
 '110100':'widget_invalid_sitekey','110110':'widget_sitekey_not_found','400020':'widget_invalid_sitekey',
 '110200':'widget_hostname_not_allowed','400021':'widget_region_mismatch','400070':'widget_disabled',
 '110600':'widget_timeout','110620':'widget_timeout','200100':'widget_clock_or_cache','200500':'widget_iframe_unavailable',
 script_load_failed:'widget_script_unavailable',widget_timeout:'widget_timeout',widget_expired:'widget_expired',widget_render_failed:'widget_render_failed'
};
// Only known codes are accepted; never log arbitrary client/provider strings.
export function widgetDiagnostic(code){
 if(typeof code==='string'&&Object.hasOwn(widgetReasons,code))return {reason:widgetReasons[code],widgetCode:code};
 if(typeof code==='string'&&/^(300|600)\d{3}$/.test(code))return {reason:'widget_challenge_failed',widgetCode:code.slice(0,3)+'xxx'};
 return {reason:'widget_unknown_error',widgetCode:'unknown'};
}

export async function verifyTurnstile({token,secret,hostname,ip,fetcher=fetch,timeoutMs=7000}){
 if(typeof token!=='string'||!token.trim())return {ok:false,reason:'token_missing'};
 if(token.length>2048)return {ok:false,reason:'token_invalid'};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const body=new URLSearchParams({secret,response:token});
  if(typeof ip==='string'&&/^[\da-f:.]+$/i.test(ip))body.set('remoteip',ip);
  const response=await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',signal:controller.signal,body});
  if(!response.ok)return {ok:false,reason:'siteverify_http_error',upstreamStatus:response.status,unavailable:true};
  let check;try{check=await response.json();}catch{return {ok:false,reason:'siteverify_invalid_response',unavailable:true};}
  if(!check||Array.isArray(check)||typeof check!=='object'||typeof check.success!=='boolean')return {ok:false,reason:'siteverify_invalid_response',unavailable:true};
  if(!check.success){
   const errorCodes=Array.isArray(check['error-codes'])?[...new Set(check['error-codes'].filter(code=>siteverifyErrors.has(code)))]:[];
   return {ok:false,reason:'siteverify_rejected',errorCodes};
  }
  if(typeof check.hostname!=='string'||check.hostname.toLowerCase()!==hostname.toLowerCase())return {ok:false,reason:'hostname_mismatch'};
  if(check.action!=='assistant')return {ok:false,reason:'action_mismatch'};
  return {ok:true};
 }catch{return {ok:false,reason:controller.signal.aborted?'siteverify_timeout':'siteverify_network_error',unavailable:true};}
 finally{clearTimeout(timer);}
}
