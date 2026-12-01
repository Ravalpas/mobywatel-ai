import http from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {syncWalletFixtures} from './sync-wallet.mjs';
import {securityHeaders} from '../backend/security.mjs';
import {loadEnvironment} from './load-env.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
await syncWalletFixtures();
const {createApi}=await import('../backend/api.mjs');
const env=await loadEnvironment();env.SESSION_SECRET ||= randomBytes(32).toString('hex');
await mkdir(resolve(root,'.runtime'),{recursive:true});
const db=new DatabaseSync(resolve(root,'.runtime/usage.sqlite'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS counters (key TEXT PRIMARY KEY, used INTEGER NOT NULL, expires INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS counters_expires_idx ON counters(expires)');
const reserve=db.prepare('INSERT INTO counters(key,used,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET used=used+1 WHERE used < ? RETURNING used');
const limiter={async reserve(key,max,expires){db.prepare('DELETE FROM counters WHERE expires < ?').run(Date.now());return Boolean(reserve.get(key,expires,max));}};
const legacyServer=http.createServer();
await new Promise(r=>legacyServer.listen(0,'127.0.0.1',r));const legacyPort=legacyServer.address().port;await new Promise(r=>legacyServer.close(r));
let legacy;
let legacyRunning=false;
try {
  legacy=spawn(env.PYTHON||'python',['serwer/server.py',String(legacyPort)],{cwd:root,env:{...env,HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  legacy.on('spawn',()=>{legacyRunning=true;});legacy.on('exit',()=>{legacyRunning=false;});
  legacy.on('error',()=>console.warn('Nie uruchomiono Pythona. Dokumenty i Bielik działają; historyczne usługi mogą być niedostępne.'));
  legacy.stderr.on('data',()=>{}); // Nie kopiujemy treści zapytań ani błędów dostawców do konsoli.
}catch{console.warn('Nie uruchomiono Pythona. Dokumenty i Bielik działają.');}
const prompt=await readFile(resolve(root,'backend/bielik-prompt.txt'),'utf8');
const handle=createApi({env,prompt,limiter,legacyVoiceAvailable:()=>legacyRunning,legacy:async request=>{
  if(request.method==='POST'&&Number(request.headers.get('content-length'))>8*1024*1024)return new Response('Za duże żądanie',{status:413});
  const u=new URL(request.url);u.hostname='127.0.0.1';u.port=String(legacyPort);
  return fetch(u,{method:request.method,headers:{'Content-Type':request.headers.get('content-type')||'application/json'},body:request.method==='POST'?await request.arrayBuffer():undefined,signal:AbortSignal.timeout(['/api/stt','/api/tts'].includes(u.pathname)?65000:30000)});
}});
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'};
const server=http.createServer(async(req,res)=>{
  try {
    const base=`http://${req.headers.host||'127.0.0.1'}`,url=new URL(req.url,base);
    if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&env.HOST!=='0.0.0.0'){res.writeHead(403);res.end();return;}
    const bodyLimit=url.pathname==='/api/stt'?8*1024*1024:['/api/session','/api/assistant'].includes(url.pathname)?8192:65536;
    let bytes=0,parts=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>bodyLimit){res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Żądanie jest za duże.'}));return;}parts.push(chunk);}
    const request=new Request(url,{method:req.method,headers:req.headers,...(parts.length?{body:Buffer.concat(parts)}:{})});
    let response=await handle(request,req.socket.remoteAddress);
    if(!response){
      let path=decodeURIComponent(url.pathname).replace(/^\/(uk|sv|sl|sk|ro|pt|nl|it|hu|fr|es|en|el|de|cs)\//,'/');if(['/','/aplikacja','/aplikacja/'].includes(path))path='/index.html';if(path==='/komputer')path='/komputer.html';
      const folder=resolve(root,'mockup'),file=resolve(folder,'.'+path);
      if(!file.startsWith(folder+sep)||!await stat(file).then(s=>s.isFile()).catch(()=>false)){res.writeHead(404,securityHeaders);res.end('Nie znaleziono strony');return;}
      response=new Response(await readFile(file),{headers:{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'}});
    }
    res.writeHead(response.status,{...securityHeaders,...Object.fromEntries(response.headers)});res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500,securityHeaders);res.end('Błąd serwera');}
});
const port=Number(env.PORT)||8790;
server.on('error',error=>{
  legacy?.kill();db.close();
  console.error(error.code==='EADDRINUSE'?`Port ${port} jest zajęty. Zatrzymaj poprzedni serwer lub ustaw inny PORT.`:'Nie udało się uruchomić serwera.');
  process.exitCode=1;
});
server.listen(port,env.HOST||'127.0.0.1',()=>console.log(`mObywatel – Moje uprawnienia: http://127.0.0.1:${port}/aplikacja`));
function stop(){legacy?.kill();server.close(()=>{db.close();process.exit(0);});setTimeout(()=>process.exit(0),1500).unref();}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
