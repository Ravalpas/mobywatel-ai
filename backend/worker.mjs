import prompt from './bielik-prompt.txt';
import {createApi} from './api.mjs';
import {json,securityHeaders,boundedJson} from './security.mjs';

async function legacy(request,env) {
  const u=new URL(request.url),p=u.pathname;
  if(p==='/api/i18n'||p==='/api/i18n.js') {
    const lang=u.searchParams.get('lang')||'pl';
    let t={};
    if(/^(uk|sv|sl|sk|ro|pt|nl|it|hu|fr|es|en|el|de|cs)$/.test(lang)){
      const r=await env.ASSETS.fetch(new Request(new URL(`/i18n/${lang}.json`,u)));if(r.ok)t=await r.json();
    }
    return p.endsWith('.js')?new Response(`window.I18N=${JSON.stringify(t).replace(/</g,'\\u003c')};window.__i18nStart&&window.__i18nStart();`,{headers:{'Content-Type':'text/javascript; charset=utf-8'}}):json({lang,t});
  }
  if(p==='/api/i18n/brak'||p==='/api/glos')return json({t:{},ok:true});
  if(!p.startsWith('/api/znak/'))return json({error:'Głos dostawców z oryginalnego prototypu jest dostępny przy uruchomieniu lokalnym. Funkcje skryptowe działają bez niego.'},503);
  if(!env.DB)return json({error:'Brak bazy technicznej znaków demonstracyjnych.'},503);
  const now=Date.now();await env.DB.prepare('DELETE FROM demo_signals WHERE expires < ?').bind(now).run();
  if(p==='/api/znak/beat'&&request.method==='POST') {
    const r=await boundedJson(request),dev=String(r.dev||'').slice(0,40),token=Number(r.token)&65535;
    if(!/^[a-zA-Z0-9_-]{1,40}$/.test(dev)||!Number.isInteger(r.token))return json({error:'Nieprawidłowy znak.'},400);
    const collision=await env.DB.prepare("SELECT id FROM demo_signals WHERE id LIKE 'dev:%' AND id != ? AND json_extract(value,'$.t') > ? AND (json_extract(value,'$.token') = ? OR json_extract(value,'$.prev') = ?) LIMIT 1").bind('dev:'+dev,now-15000,token,token).first();
    const previous=await env.DB.prepare('SELECT value FROM demo_signals WHERE id = ?').bind('dev:'+dev).first();
    const old=previous?JSON.parse(previous.value):null;
    const value={dev,token,prev:old?.token!==token?old?.token:old?.prev,tt:old?.token!==token?now:old?.tt,t:now,kind:r.kind==='web'?'web':'telefon',kto:String(r.kto||'').slice(0,80),cel:r.cel,zakres:r.zakres};
    await env.DB.prepare('INSERT INTO demo_signals(id,value,expires) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value,expires=excluded.expires').bind('dev:'+dev,JSON.stringify(value),now+120000).run();
    const prefix='mail:'+dev+':';
    const mailbox=await env.DB.prepare('DELETE FROM demo_signals WHERE id >= ? AND id < ? RETURNING value').bind(prefix,prefix+'\uffff').all();
    const scan=await env.DB.prepare('SELECT id FROM demo_signals WHERE id = ?').bind('scan:'+dev).first();
    if(mailbox.results.length)await env.DB.prepare('DELETE FROM demo_signals WHERE id = ?').bind('scan:'+dev).run();
    return json({otrzymane:mailbox.results.map(x=>JSON.parse(x.value)).sort((a,b)=>a.t-b.t),skanuje:!!scan&&!mailbox.results.length,zmien:!!collision});
  }
  if(p==='/api/znak/kto'&&request.method==='GET') {
    const rows=await env.DB.prepare("SELECT value FROM demo_signals WHERE id LIKE 'dev:%'").all();
    const token=Number(u.searchParams.get('t')),dev=u.searchParams.get('dev');
    const v=rows.results.map(x=>JSON.parse(x.value)).find(x=>x.dev!==dev&&now-x.t<15000&&(x.token===token||(x.prev===token&&now-x.tt<60000)));
    if(!v)return json({dev:null});
    await env.DB.prepare('INSERT OR REPLACE INTO demo_signals VALUES (?,?,?)').bind('scan:'+v.dev,'{}',now+45000).run();return json({dev:v.dev,kind:v.kind,kto:v.kto,cel:v.cel,zakres:v.zakres});
  }
  if(p==='/api/znak/przekaz'&&request.method==='POST') {
    const r=await boundedJson(request,20000),target=await env.DB.prepare('SELECT id FROM demo_signals WHERE id = ?').bind('dev:'+String(r.to).slice(0,40)).first();
    if(!target)return json({ok:false,error:'Odbiorca niedostępny'},404);
    await env.DB.prepare('INSERT INTO demo_signals VALUES (?,?,?)').bind('mail:'+r.to+':'+crypto.randomUUID(),JSON.stringify({ok:!!r.ok,dane:r.ok?r.dane:null,t:now/1000}),now+120000).run();return json({ok:true});
  }
  return json({error:'Nieznana usługa'},404);
}
export default {
  async fetch(request,env) {
    const limiter={async reserve(key,max,expires){
      if(!env.DB)throw new Error('Brak licznika D1');
      await env.DB.prepare('DELETE FROM counters WHERE expires < ?').bind(Date.now()).run();
      return Boolean(await env.DB.prepare('INSERT INTO counters(key,used,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET used=used+1 WHERE used < ? RETURNING used').bind(key,expires,max).first());
    }};
    const api=createApi({env,prompt,limiter,legacy:r=>legacy(r,env)});
    let response=await api(request,request.headers.get('CF-Connecting-IP')||'unknown');
    if(!response){
      const u=new URL(request.url);u.pathname=u.pathname.replace(/^\/(uk|sv|sl|sk|ro|pt|nl|it|hu|fr|es|en|el|de|cs)\//,'/');if(['/','/aplikacja','/aplikacja/'].includes(u.pathname))u.pathname='/index.html';if(u.pathname==='/komputer')u.pathname='/komputer.html';
      response=await env.ASSETS.fetch(new Request(u,request));
    }
    const output=new Response(response.body,response);for(const[k,v]of Object.entries(securityHeaders))output.headers.set(k,v);return output;
  }
};
